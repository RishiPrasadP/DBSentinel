"""
Tests for Authentication and User Registration in DBSentinel.
"""
import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_health_check(async_client: AsyncClient):
    response = await async_client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["service"] == "DBSentinel"
    assert data["status"] in ["healthy", "degraded"]


@pytest.mark.asyncio
async def test_user_registration_and_login(async_client: AsyncClient):
    # Register new user
    register_payload = {
        "full_name": "Test DBA User",
        "email": "testdba@example.com",
        "organization_name": "Acme Corp",
        "password": "SecurePassword123!",
        "confirm_password": "SecurePassword123!",
        "terms_accepted": True,
    }
    reg_res = await async_client.post("/api/v1/auth/register", json=register_payload)
    assert reg_res.status_code in [201, 409]  # 201 created or 409 if exists from rerun

    # Login with the registered user
    login_payload = {
        "email": "testdba@example.com",
        "password": "SecurePassword123!",
    }
    login_res = await async_client.post("/api/v1/auth/login", json=login_payload)
    assert login_res.status_code == 200
    login_data = login_res.json()
    assert "access_token" in login_data
    assert "refresh_token" in login_data
    assert login_data["user"]["email"] == "testdba@example.com"


@pytest.mark.asyncio
async def test_invalid_login(async_client: AsyncClient):
    res = await async_client.post("/api/v1/auth/login", json={
        "email": "nonexistent@example.com",
        "password": "wrongpassword",
    })
    assert res.status_code == 401
