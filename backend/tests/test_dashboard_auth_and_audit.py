"""
End-to-end tests for Dashboard Authentication, JWT Refresh/Rejection,
and GET /api/v1/security/audit-logs persistence, filtering, and pagination.
"""
import time
import uuid
import pytest
from httpx import AsyncClient

from backend.app.core.security import create_jwt_token, create_refresh_token
from backend.app.db.mongo import mongo_manager


PROTECTED_ENDPOINTS = [
    ("GET", "/api/v1/overview", None),
    ("GET", "/api/v1/databases", None),
    ("GET", "/api/v1/servers", None),
    ("GET", "/api/v1/alerts", None),
    ("GET", "/api/v1/security/audit-logs", None),
    (
        "POST",
        "/api/v1/databases/test-connection",
        {
            "name": "Conn Check",
            "engine": "postgresql",
            "host": "127.0.0.1",
            "port": 5432,
            "database_name": "postgres",
            "username": "ro",
            "password": "secret",
        },
    ),
    (
        "POST",
        "/api/v1/databases",
        {
            "name": "Unauthorized Create",
            "engine": "postgresql",
            "host": "127.0.0.1",
            "port": 5432,
            "database_name": "postgres",
            "username": "ro",
            "password": "secret",
        },
    ),
]


@pytest.mark.asyncio
@pytest.mark.parametrize("method,path,body", PROTECTED_ENDPOINTS)
async def test_protected_endpoints_reject_missing_and_invalid_tokens(
    async_client: AsyncClient, method: str, path: str, body
):
    # Missing Authorization header -> 401
    res_missing = await async_client.request(method, path, json=body)
    assert res_missing.status_code == 401

    # Invalid/malformed token -> 401
    res_bad = await async_client.request(
        method,
        path,
        json=body,
        headers={"Authorization": "Bearer not-a-valid-jwt"},
    )
    assert res_bad.status_code == 401

    # Expired token -> 401
    expired_token = create_jwt_token({"sub": "some-user", "role": "admin"}, expires_seconds=-10)
    res_expired = await async_client.request(
        method,
        path,
        json=body,
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert res_expired.status_code == 401

    # Refresh token misused as access token -> 401
    refresh_only = create_refresh_token({"sub": "some-user", "role": "admin"})
    res_refresh = await async_client.request(
        method,
        path,
        json=body,
        headers={"Authorization": f"Bearer {refresh_only}"},
    )
    assert res_refresh.status_code == 401


@pytest.mark.asyncio
async def test_end_to_end_auth_dashboard_and_audit_logs(async_client: AsyncClient):
    suffix = uuid.uuid4().hex[:8]
    email = f"dash_e2e_{suffix}@example.com"
    password = "StrongPassword#2026!"

    # 1. Register user
    reg_res = await async_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": f"Dashboard Tester {suffix}",
            "email": email,
            "organization_name": "E2E Corp",
            "password": password,
            "confirm_password": password,
            "terms_accepted": True,
        },
    )
    assert reg_res.status_code == 201, reg_res.text

    # 2. Login with newly registered user
    login_res = await async_client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert login_res.status_code == 200, login_res.text
    login_data = login_res.json()
    access_token = login_data["access_token"]
    refresh_token = login_data["refresh_token"]
    headers = {"Authorization": f"Bearer {access_token}"}

    # 3. Verify /auth/me
    me_res = await async_client.get("/api/v1/auth/me", headers=headers)
    assert me_res.status_code == 200
    assert me_res.json()["email"] == email

    # 4. Call all dashboard GET endpoints cleanly with Bearer token
    ov_res = await async_client.get("/api/v1/overview", headers=headers)
    assert ov_res.status_code == 200
    assert "total_instances" in ov_res.json()

    db_list_res = await async_client.get("/api/v1/databases", headers=headers)
    assert db_list_res.status_code == 200
    assert isinstance(db_list_res.json(), list)

    srv_list_res = await async_client.get("/api/v1/servers", headers=headers)
    assert srv_list_res.status_code == 200
    assert isinstance(srv_list_res.json(), list)

    alert_res = await async_client.get("/api/v1/alerts", headers=headers)
    assert alert_res.status_code == 200
    assert isinstance(alert_res.json(), list)

    # 5. Test connection diagnostic endpoint (returns structured result, NOT 401)
    test_conn_res = await async_client.post(
        "/api/v1/databases/test-connection",
        headers=headers,
        json={
            "name": f"TestConn {suffix}",
            "engine": "postgresql",
            "host": "127.0.0.1",
            "port": 59999,
            "database_name": "postgres",
            "username": "ro_user",
            "password": "secret",
            "timeout_seconds": 1,
        },
    )
    assert test_conn_res.status_code == 200
    assert "success" in test_conn_res.json() and "summary" in test_conn_res.json()

    # 6. Register a database & verify audit log persistence
    db_name = f"Audit-Verified-DB-{suffix}"
    create_db_res = await async_client.post(
        "/api/v1/databases",
        headers=headers,
        json={
            "name": db_name,
            "engine": "postgresql",
            "host": "10.20.30.40",
            "port": 5432,
            "database_name": "prod_app",
            "username": "sentinel_ro",
            "password": "RoPassword#2026!",
            "environment": "Production",
        },
    )
    assert create_db_res.status_code == 201, create_db_res.text
    created_db_id = create_db_res.json()["id"]

    # 7. Query GET /api/v1/security/audit-logs with filtering and pagination
    audit_res = await async_client.get(
        "/api/v1/security/audit-logs",
        headers=headers,
        params={"user": email, "page": 1, "page_size": 20},
    )
    assert audit_res.status_code == 200, audit_res.text
    entries = audit_res.json()
    actions = {entry["action"] for entry in entries}
    assert {"USER_REGISTER", "USER_LOGIN", "DATABASE_REGISTER"}.issubset(actions)

    # Action filter
    db_reg_logs = await async_client.get(
        "/api/v1/security/audit-logs",
        headers=headers,
        params={"user": email, "action": "DATABASE_REGISTER", "severity": "info"},
    )
    assert db_reg_logs.status_code == 200
    assert len(db_reg_logs.json()) == 1
    assert db_reg_logs.json()[0]["database_name"] == db_name

    # Pagination page=2 with page_size=1 returns subset
    page1 = await async_client.get(
        "/api/v1/security/audit-logs",
        headers=headers,
        params={"user": email, "page": 1, "page_size": 1},
    )
    page2 = await async_client.get(
        "/api/v1/security/audit-logs",
        headers=headers,
        params={"user": email, "page": 2, "page_size": 1},
    )
    assert len(page1.json()) == 1
    assert len(page2.json()) == 1
    assert page1.json()[0]["id"] != page2.json()[0]["id"]

    # Unmatched filter returns empty list (never fabricated data)
    empty_logs = await async_client.get(
        "/api/v1/security/audit-logs",
        headers=headers,
        params={"action": f"NONEXISTENT_{suffix}"},
    )
    assert empty_logs.status_code == 200
    assert empty_logs.json() == []

    # Invalid date returns 400
    bad_date = await async_client.get(
        "/api/v1/security/audit-logs",
        headers=headers,
        params={"start_date": "not-a-date"},
    )
    assert bad_date.status_code == 400

    # 8. Refresh token produces working access token
    refresh_res = await async_client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": refresh_token},
    )
    assert refresh_res.status_code == 200
    new_headers = {"Authorization": f"Bearer {refresh_res.json()['access_token']}"}
    ov_after_refresh = await async_client.get("/api/v1/overview", headers=new_headers)
    assert ov_after_refresh.status_code == 200

    # Clean up test records from DB / mock store
    await async_client.delete(f"/api/v1/databases/{created_db_id}", headers=headers)
    await mongo_manager.get_collection("users").delete_many({"email": email})
    await mongo_manager.get_collection("audit_logs").delete_many({"user_email": email})


@pytest.mark.asyncio
async def test_audit_logs_rbac_allows_viewer_and_blocks_write(async_client: AsyncClient):
    suffix = uuid.uuid4().hex[:8]
    viewer_id = f"viewer-{suffix}"
    viewer_email = f"viewer_{suffix}@example.com"
    users_col = mongo_manager.get_collection("users")
    await users_col.insert_one(
        {
            "_id": viewer_id,
            "id": viewer_id,
            "email": viewer_email,
            "role": "viewer",
            "is_active": True,
        }
    )
    try:
        viewer_token = create_jwt_token(
            {"sub": viewer_id, "email": viewer_email, "role": "viewer"},
            expires_seconds=300,
        )
        headers = {"Authorization": f"Bearer {viewer_token}"}

        audit_res = await async_client.get("/api/v1/security/audit-logs", headers=headers)
        assert audit_res.status_code == 200

        create_res = await async_client.post(
            "/api/v1/databases",
            headers=headers,
            json={
                "name": "Viewer Should Fail",
                "engine": "postgresql",
                "host": "10.0.0.9",
                "port": 5432,
                "database_name": "db",
                "username": "u",
                "password": "p",
            },
        )
        assert create_res.status_code == 403
    finally:
        await users_col.delete_many({"_id": viewer_id})
