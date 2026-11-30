"""
Tests for Servers, Monitoring Overview, and Security Posture.
"""
import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_server_management(async_client: AsyncClient, auth_headers):
    create_payload = {
        "hostname": "db-host-01.internal",
        "ip_address": "10.0.1.25",
        "os": "Ubuntu 22.04 LTS",
        "environment": "Production",
        "cpu_cores": 16,
        "ram_total_gb": 64.0,
        "disk_total_gb": 1000.0,
        "tags": ["prod", "eu-central"],
    }
    res = await async_client.post("/api/v1/servers", json=create_payload, headers=auth_headers)
    assert res.status_code in [201, 409]

    list_res = await async_client.get("/api/v1/servers", headers=auth_headers)
    assert list_res.status_code == 200
    servers = list_res.json()
    assert isinstance(servers, list)


@pytest.mark.asyncio
async def test_monitoring_overview(async_client: AsyncClient, auth_headers):
    res = await async_client.get("/api/v1/overview", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()
    assert "total_instances" in data
    assert "active_connections" in data
    assert "database_cpu_percent" in data


@pytest.mark.asyncio
async def test_security_posture(async_client: AsyncClient, auth_headers):
    res = await async_client.get("/api/v1/security/posture", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()
    assert "overall_score" in data
    assert "findings" in data
    assert isinstance(data["findings"], list)
