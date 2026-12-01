"""
Tests for Authentication and User Registration in DBSentinel.
"""
import uuid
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
async def test_registration_duplicate_different_user_and_login(async_client: AsyncClient):
    email_1 = f"user1_{uuid.uuid4().hex[:8]}@example.com"
    email_2 = f"user2_{uuid.uuid4().hex[:8]}@example.com"
    password = "SecurePassword123!"

    # 1. Register a new user -> 201 Created
    reg_res_1 = await async_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "First Operator",
            "email": email_1,
            "organization": "Acme Telemetry",
            "password": password,
            "confirm_password": password,
            "terms_accepted": True,
        },
    )
    assert reg_res_1.status_code == 201, reg_res_1.text
    data_1 = reg_res_1.json()
    assert data_1["access_token"]
    assert data_1["user"]["email"] == email_1
    assert data_1["user"]["organization_name"] == "Acme Telemetry"

    # 2. Register the same email again (even uppercase/whitespace) -> 409 Conflict with meaningful message
    dup_res = await async_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "First Operator Duplicate",
            "email": email_1.upper(),
            "password": password,
            "confirm_password": password,
            "terms_accepted": True,
        },
    )
    assert dup_res.status_code == 409, dup_res.text
    assert "already exists" in dup_res.json()["detail"].lower()

    # 3. Register a different user -> 201 Created (not blocked by any null/legacy constraint)
    reg_res_2 = await async_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Second Operator",
            "email": email_2,
            "password": password,
            "confirm_password": password,
            "terms_accepted": True,
        },
    )
    assert reg_res_2.status_code == 201, reg_res_2.text
    assert reg_res_2.json()["user"]["email"] == email_2

    # 4. Login with valid credentials (existing record preserved after 409 check)
    login_res = await async_client.post(
        "/api/v1/auth/login",
        json={
            "email": email_1,
            "password": password,
        },
    )
    assert login_res.status_code == 200, login_res.text
    login_data = login_res.json()
    assert login_data["access_token"]
    assert login_data["refresh_token"]
    assert login_data["user"]["email"] == email_1

    # Access protected /auth/me with returned Bearer token
    me_res = await async_client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {login_data['access_token']}"},
    )
    assert me_res.status_code == 200
    assert me_res.json()["email"] == email_1


@pytest.mark.asyncio
async def test_registration_validation_errors(async_client: AsyncClient):
    # Mismatched passwords -> 400 Bad Request
    mismatch_res = await async_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Mismatch User",
            "email": f"mismatch_{uuid.uuid4().hex[:8]}@example.com",
            "password": "Password123!",
            "confirm_password": "DifferentPassword123!",
            "terms_accepted": True,
        },
    )
    assert mismatch_res.status_code == 400
    assert "match" in mismatch_res.json()["detail"].lower()

    # Terms not accepted -> 400 Bad Request
    terms_res = await async_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "No Terms User",
            "email": f"noterms_{uuid.uuid4().hex[:8]}@example.com",
            "password": "Password123!",
            "confirm_password": "Password123!",
            "terms_accepted": False,
        },
    )
    assert terms_res.status_code == 400


@pytest.mark.asyncio
async def test_invalid_login(async_client: AsyncClient):
    res = await async_client.post(
        "/api/v1/auth/login",
        json={
            "email": "nonexistent@example.com",
            "password": "wrongpassword",
        },
    )
    assert res.status_code == 401
    assert "invalid" in res.json()["detail"].lower()
