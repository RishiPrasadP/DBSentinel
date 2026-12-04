"""
Security and configuration tests for DBSentinel Organization Private Deployment (Mode 2).
"""
import os
import ssl
import uuid
import pytest
from cryptography.fernet import Fernet
from httpx import AsyncClient
from starlette.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from backend.app.core.config import Settings, settings
from backend.app.core.security import create_jwt_token
from backend.app.db.mongo import _mask_mongo_uri, mongo_manager
from backend.app.main import app
from backend.app.adapters.mysql import MySQLAdapter
from backend.app.adapters.postgresql import PostgreSQLAdapter
from backend.app.services.connection_resolver import classify_connection_error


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
