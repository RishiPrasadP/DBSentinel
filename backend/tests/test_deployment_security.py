"""
Security and configuration tests for DBSentinel Organization Private Deployment (Mode 2).
"""
import datetime as dt
import os
import shutil
import ssl
import subprocess
import uuid
import pytest
from cryptography import x509
from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
from httpx import AsyncClient
from starlette.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from backend.app.cli import _bootstrap_admin
from backend.app.core.config import Settings, settings
from backend.app.core.security import create_access_token, create_jwt_token, create_refresh_token
from backend.app.db.mongo import _mask_mongo_uri, mongo_manager
from backend.app.main import app
from backend.app.adapters.mongodb import MongoTargetAdapter
from backend.app.adapters.mysql import MySQLAdapter
from backend.app.adapters.postgresql import PostgreSQLAdapter
from backend.app.services.connection_resolver import classify_connection_error, parse_connection_uri
from backend.app.services.database_service import database_service
from backend.app.schemas.databases import DatabaseCreateRequest, DatabaseUpdateRequest


def test_settings_secure_defaults():
    s = Settings(_env_file=None)
    assert s.DBSENTINEL_HOST == "127.0.0.1"
    assert s.DBSENTINEL_PORT == 8443
    assert s.ALLOWED_NETWORKS == "127.0.0.1/32"
    assert s.HTTPS_ENABLED is True
    assert s.ALLOW_PUBLIC_REGISTRATION is False


def test_settings_production_validation_rejects_insecure_secrets():
    with pytest.raises(ValueError, match="JWT_SECRET_KEY"):
        Settings(
            _env_file=None,
            APP_ENV="production",
            ENV="production",
            CREDENTIAL_ENCRYPTION_KEY=Fernet.generate_key().decode(),
        )

    with pytest.raises(ValueError, match="CREDENTIAL_ENCRYPTION_KEY"):
        Settings(
            _env_file=None,
            APP_ENV="production",
            ENV="production",
            JWT_SECRET_KEY="a" * 64,
        )

    with pytest.raises(ValueError, match="ALLOWED_NETWORKS"):
        Settings(
            _env_file=None,
            APP_ENV="production",
            ENV="production",
            JWT_SECRET_KEY="a" * 64,
            CREDENTIAL_ENCRYPTION_KEY=Fernet.generate_key().decode(),
            ALLOWED_NETWORKS="not-a-cidr",
        )

    valid = Settings(
        _env_file=None,
        APP_ENV="production",
        ENV="production",
        JWT_SECRET_KEY="b" * 64,
        CREDENTIAL_ENCRYPTION_KEY=Fernet.generate_key().decode(),
        ALLOWED_NETWORKS="10.20.0.0/16,192.168.50.0/24",
    )
    assert valid.is_production is True
    assert valid.api_docs_enabled is False
    assert valid.allowed_network_cidrs == ["10.20.0.0/16", "192.168.50.0/24"]


@pytest.mark.asyncio
async def test_public_registration_disabled_by_config(async_client: AsyncClient, monkeypatch):
    monkeypatch.setattr(settings, "ALLOW_PUBLIC_REGISTRATION", False)

    cfg_res = await async_client.get("/api/v1/auth/config")
    assert cfg_res.status_code == 200
    assert cfg_res.json()["allow_public_registration"] is False

    reg_res = await async_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Blocked User",
            "email": f"blocked_{uuid.uuid4().hex[:8]}@example.com",
            "password": "StrongPassword#2026!",
            "confirm_password": "StrongPassword#2026!",
            "terms_accepted": True,
        },
    )
    assert reg_res.status_code == 403
    assert "disabled" in reg_res.json()["detail"].lower()


@pytest.mark.asyncio
async def test_health_endpoints_do_not_expose_secrets(async_client: AsyncClient):
    for path in ("/health", "/api/v1/health"):
        res = await async_client.get(path)
        assert res.status_code == 200
        body = res.json()
        assert body["service"] == "DBSentinel"
        assert "url" not in body
        assert "mongodb://" not in res.text
        assert settings.JWT_SECRET_KEY not in res.text
        assert settings.CREDENTIAL_ENCRYPTION_KEY not in res.text

    health_info = await mongo_manager.check_health()
    assert "url" not in health_info


def test_credential_redaction_helpers():
    masked = _mask_mongo_uri("mongodb://dbsentinel_admin:SuperSecretPass!@mongodb:27017/dbsentinel?authSource=admin")
    assert "SuperSecretPass!" not in masked
    assert "dbsentinel_admin:***@" in masked

    _, err_msg = classify_connection_error(
        Exception("connection failed for postgresql://mon_ro:TopSecret99!@10.0.1.5:5432/prod")
    )
    assert "TopSecret99!" not in err_msg
    assert "mon_ro:***@10.0.1.5" in err_msg


def test_mysql_adapter_enforces_tls_verification(monkeypatch):
    captured = {}

    class DummyConn:
        def cursor(self):
            class _C:
                def __enter__(self): return self
                def __exit__(self, *a): return False
                def execute(self, q): pass
            return _C()

    def fake_connect(**kwargs):
        captured.update(kwargs)
        return DummyConn()

    import pymysql
    monkeypatch.setattr(pymysql, "connect", fake_connect)

    adapter = MySQLAdapter()
    adapter._open_sync_conn({
        "host": "10.0.0.10",
        "port": 3306,
        "username": "ro_user",
        "password": "pw",
        "ssl_enabled": True,
    })

    ssl_ctx = captured.get("ssl")
    assert isinstance(ssl_ctx, ssl.SSLContext)
    assert ssl_ctx.verify_mode == ssl.CERT_REQUIRED
    assert ssl_ctx.check_hostname is True


@pytest.mark.asyncio
async def test_postgresql_adapter_enforces_ssl_mode_and_ca(monkeypatch, tmp_path):
    captured = {}
    ca_file = tmp_path / "ca.crt"
    ca_file.write_text("dummy-ca")

    async def fake_pg_connect(**kwargs):
        captured.update(kwargs)
        return object()

    import psycopg
    monkeypatch.setattr(psycopg.AsyncConnection, "connect", fake_pg_connect)
    monkeypatch.setattr(settings, "DB_SSL_CA_FILE", str(ca_file))

    adapter = PostgreSQLAdapter()
    await adapter._connect({
        "host": "10.0.0.20",
        "port": 5432,
        "database_name": "app",
        "username": "ro_user",
        "password": "pw",
        "ssl_enabled": True,
        "ssl_mode": "prefer",
    })

    assert captured["sslmode"] == "verify-full"
    assert captured["sslrootcert"] == str(ca_file)


@pytest.mark.asyncio
async def test_rbac_blocks_viewer_on_sensitive_db_and_server_actions(async_client: AsyncClient):
    viewer_id = f"viewer-{uuid.uuid4().hex[:8]}"
    viewer_email = f"{viewer_id}@example.com"
    users_col = mongo_manager.get_collection("users")
    await users_col.insert_one(
        {"_id": viewer_id, "id": viewer_id, "email": viewer_email, "role": "viewer", "is_active": True}
    )
    try:
        tok = create_jwt_token({"sub": viewer_id, "email": viewer_email, "role": "viewer"}, 300)
        hdrs = {"Authorization": f"Bearer {tok}"}

        assert (await async_client.post(
            "/api/v1/databases/test-connection",
            headers=hdrs,
            json={"engine": "postgresql", "host": "127.0.0.1", "port": 5432, "database_name": "postgres", "username": "ro"},
        )).status_code == 403
        assert (await async_client.post(
            "/api/v1/databases/detect-engine",
            headers=hdrs,
            json={"host": "127.0.0.1", "port": 5432},
        )).status_code == 403
        assert (await async_client.post("/api/v1/databases/fake-id/disconnect", headers=hdrs)).status_code == 403
        assert (await async_client.post("/api/v1/servers/fake-id/disconnect", headers=hdrs)).status_code == 403
    finally:
        await users_col.delete_many({"_id": viewer_id})


def test_websocket_requires_authentication():
    client = TestClient(app)
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/api/v1/ws"):
            pass
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/api/v1/ws?token=invalid-jwt"):
            pass

    tok = create_access_token({"sub": "ws-user", "role": "admin"})
    with client.websocket_connect(f"/api/v1/ws?token={tok}") as ws:
        ws.send_text("ping")
        assert ws.receive_text() == "pong"


def test_uri_rejects_tls_verification_bypass_and_mongo_adapter_tls(tmp_path, monkeypatch):
    from backend.app.core.exceptions import DBSentinelException

    for bad_uri in (
        "mongodb://user:pw@10.0.0.5:27017/admin?tls=true&tlsAllowInvalidCertificates=true",
        "mongodb://user:pw@10.0.0.5:27017/admin?tlsInsecure=true",
        "mongodb://user:pw@10.0.0.5:27017/admin?ssl_cert_reqs=CERT_NONE",
    ):
        with pytest.raises(DBSentinelException) as exc_info:
            parse_connection_uri(bad_uri)
        assert exc_info.value.status_code == 400

    ca_file = tmp_path / "ca.crt"
    ca_file.write_text("dummy-ca")
    monkeypatch.setattr(settings, "DB_SSL_CA_FILE", str(ca_file))

    captured = {}

    class FakeMongoClient:
        def __init__(self, *args, **kwargs):
            captured.update(kwargs)

    import backend.app.adapters.mongodb as mongo_adapter_mod
    monkeypatch.setattr(mongo_adapter_mod, "AsyncMongoClient", FakeMongoClient)

    adapter = MongoTargetAdapter()
    adapter._build_client({
        "host": "10.0.0.5",
        "port": 27017,
        "username": "ro",
        "password": "pw",
        "ssl_enabled": True,
    })
    assert captured.get("tls") is True
    assert captured.get("tlsCAFile") == str(ca_file)
    assert "tlsAllowInvalidCertificates" not in captured


@pytest.mark.asyncio
async def test_database_update_never_persists_plaintext_password_and_masks_responses():
    owner_id = f"owner-{uuid.uuid4().hex[:8]}"
    created = await database_service.create_database(
        DatabaseCreateRequest(
            name="TLS Target DB",
            engine="postgresql",
            host="10.10.2.5",
            port=5432,
            database_name="app",
            username="mon_ro",
            password="InitialSecret#2026",
            ssl_enabled=True,
            ssl_mode="verify-full",
        ),
        owner_id=owner_id,
    )
    try:
        dumped = created.model_dump()
        assert "password" not in dumped
        assert "encrypted_password" not in dumped
        assert "InitialSecret#2026" not in str(dumped)

        # Updating with empty password must NOT persist a plaintext 'password' field
        await database_service.update_database(
            created.id,
            DatabaseUpdateRequest(environment="Staging", password=""),
            owner_id=owner_id,
        )
        raw_doc = await mongo_manager.get_collection("databases").find_one({"_id": created.id})
        assert "password" not in raw_doc
        assert raw_doc.get("encrypted_password")
    finally:
        await mongo_manager.get_collection("databases").delete_many({"owner_id": owner_id})


@pytest.mark.asyncio
async def test_superadmin_bootstrap_cli_creates_admin_without_hardcoded_creds(async_client: AsyncClient):
    email = f"cli_admin_{uuid.uuid4().hex[:8]}@corp.internal"
    pw = "SuperAdminPass#2026!"
    rc = await _bootstrap_admin(email=email, full_name="Corp Admin", password=pw)
    assert rc == 0
    try:
        login_res = await async_client.post("/api/v1/auth/login", json={"email": email, "password": pw})
        assert login_res.status_code == 200
        data = login_res.json()
        assert data["user"]["role"] == "superadmin"

        # Refresh token works and cannot be used as access token
        ref_res = await async_client.post("/api/v1/auth/refresh", json={"refresh_token": data["refresh_token"]})
        assert ref_res.status_code == 200
        assert (await async_client.get(
            "/api/v1/overview",
            headers={"Authorization": f"Bearer {data['refresh_token']}"},
        )).status_code == 401
    finally:
        await mongo_manager.get_collection("users").delete_many({"email": email})


def test_deploy_script_validation_and_tls_checks(tmp_path):
    repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    work_dir = tmp_path / "deploy_test"
    work_dir.mkdir()
    for fname in ("deploy.sh", "stop.sh", "restart.sh", "status.sh", "logs.sh", "docker-compose.yml"):
        shutil.copy(os.path.join(repo_root, fname), work_dir / fname)
    os.chmod(work_dir / "deploy.sh", 0o755)
    (work_dir / "certs").mkdir()

    # Mock docker binary so validation reaches .env / CIDR / TLS checks
    mock_bin = tmp_path / "bin"
    mock_bin.mkdir()
    docker_mock = mock_bin / "docker"
    docker_mock.write_text("#!/bin/sh\nexit 0\n")
    os.chmod(docker_mock, 0o755)

    # 1. Missing docker -> fails cleanly
    res_no_docker = subprocess.run(
        ["bash", str(work_dir / "deploy.sh")],
        capture_output=True,
        text=True,
        env={"PATH": "/bin:/usr/bin"},
    )
    assert res_no_docker.returncode != 0
    assert "Docker is not installed" in res_no_docker.stderr

    # 2. Missing .env -> fails cleanly
    import sys as _sys
    py_bin_dir = os.path.dirname(_sys.executable)
    base_env = {"PATH": f"{mock_bin}:{py_bin_dir}:/opt/homebrew/bin:/usr/bin:/bin"}
    res_no_env = subprocess.run(
        ["bash", str(work_dir / "deploy.sh")],
        capture_output=True,
        text=True,
        env=base_env,
    )
    assert res_no_env.returncode != 0
    assert "Missing .env file" in res_no_env.stderr

    fernet_key = Fernet.generate_key().decode()
    jwt_key = "a" * 64

    def write_env(extra: dict):
        cfg = {
            "APP_ENV": "production",
            "ENV": "production",
            "DBSENTINEL_HOST": "127.0.0.1",
            "DBSENTINEL_PORT": "8443",
            "DBSENTINEL_HTTP_PORT": "8080",
            "ALLOWED_NETWORKS": "127.0.0.1/32",
            "BACKEND_INTERNAL_URL": "http://backend:8000",
            "HTTPS_ENABLED": "true",
            "MONGO_ROOT_USER": "dbsentinel_admin",
            "MONGO_ROOT_PASSWORD": "StrongMongoPassword2026",
            "MONGODB_URL": "mongodb://dbsentinel_admin:StrongMongoPassword2026@mongodb:27017/dbsentinel?authSource=admin",
            "JWT_SECRET_KEY": jwt_key,
            "CREDENTIAL_ENCRYPTION_KEY": fernet_key,
            "ALLOW_PUBLIC_REGISTRATION": "false",
        }
        cfg.update(extra)
        (work_dir / ".env").write_text("\n".join(f"{k}={v}" for k, v in cfg.items()) + "\n")
        os.chmod(work_dir / ".env", 0o600)

    # 3. Invalid CIDR -> rejected
    write_env({"ALLOWED_NETWORKS": "999.999.999.999/32"})
    res_bad_cidr = subprocess.run(["bash", str(work_dir / "deploy.sh")], capture_output=True, text=True, env=base_env)
    assert res_bad_cidr.returncode != 0
    assert "Invalid CIDR" in res_bad_cidr.stderr

    # 4. World-readable private key -> rejected
    priv_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    (work_dir / "certs/server.key").write_bytes(
        priv_key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.TraditionalOpenSSL,
            encryption_algorithm=serialization.NoEncryption(),
        )
    )
    os.chmod(work_dir / "certs/server.key", 0o644)

    now = dt.datetime.now(dt.timezone.utc)
    subject = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "dbsentinel.internal")])
    expired_cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(subject)
        .public_key(priv_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - dt.timedelta(days=10))
        .not_valid_after(now - dt.timedelta(days=1))
        .sign(priv_key, hashes.SHA256())
    )
    (work_dir / "certs/server.crt").write_bytes(expired_cert.public_bytes(serialization.Encoding.PEM))

    write_env({})
    res_bad_perm = subprocess.run(["bash", str(work_dir / "deploy.sh")], capture_output=True, text=True, env=base_env)
    assert res_bad_perm.returncode != 0
    assert "world-accessible permissions" in res_bad_perm.stderr

    # 5. Expired certificate -> rejected even with 0600 key permissions
    os.chmod(work_dir / "certs/server.key", 0o600)
    res_expired_cert = subprocess.run(["bash", str(work_dir / "deploy.sh")], capture_output=True, text=True, env=base_env)
    assert res_expired_cert.returncode != 0
    assert "expired" in res_expired_cert.stderr.lower()

    # 6. Mismatched key/cert -> rejected
    other_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    valid_other_cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(subject)
        .public_key(other_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - dt.timedelta(days=1))
        .not_valid_after(now + dt.timedelta(days=90))
        .sign(other_key, hashes.SHA256())
    )
    (work_dir / "certs/server.crt").write_bytes(valid_other_cert.public_bytes(serialization.Encoding.PEM))
    res_mismatch = subprocess.run(["bash", str(work_dir / "deploy.sh")], capture_output=True, text=True, env=base_env)
    assert res_mismatch.returncode != 0
    assert "do not match" in res_mismatch.stderr

