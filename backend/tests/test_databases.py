"""
Tests for Database Registration and Connection Diagnostics.
"""
import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_database_crud(async_client: AsyncClient, auth_headers):
    # 1. Create a database
    create_payload = {
        "name": "Billing PostgreSQL Production",
        "engine": "postgresql",
        "version": "PostgreSQL 16.2",
        "host": "127.0.0.1",
        "port": 5432,
        "database_name": "billing_db",
        "username": "billing_admin",
        "password": "SecretPassword123!",
        "ssl_enabled": False,
        "environment": "Production",
        "tags": ["critical", "billing"],
    }
    create_res = await async_client.post("/api/v1/databases", json=create_payload, headers=auth_headers)
    assert create_res.status_code in [201, 409]

    # 2. List databases
    list_res = await async_client.get("/api/v1/databases", headers=auth_headers)
    assert list_res.status_code == 200
    dbs = list_res.json()
    assert isinstance(dbs, list)
    assert len(dbs) >= 1


@pytest.mark.asyncio
async def test_database_connection_test(async_client: AsyncClient, auth_headers):
    test_payload = {
        "engine": "postgresql",
        "host": "127.0.0.1",
        "port": 5432,
        "database_name": "billing_db",
        "username": "billing_admin",
        "password": "SecretPassword123!",
        "ssl_enabled": False,
        "timeout_seconds": 2,
    }
    res = await async_client.post("/api/v1/databases/test-connection", json=test_payload, headers=auth_headers)
    assert res.status_code == 200
    data = res.json()
    assert "steps" in data
    assert "permissions" in data
    assert len(data["steps"]) >= 2
