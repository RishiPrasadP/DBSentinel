"""
Integration tests covering DBSentinel multi-user isolation, clean empty user environments,
real metric ingestion, collector heartbeats, and disconnected/stale detection (Scenarios A–E).
"""
import uuid
import pytest
from httpx import AsyncClient


async def _register_user(async_client: AsyncClient, tag: str) -> tuple[str, dict]:
    uid = uuid.uuid4().hex[:8]
    email = f"user_{tag}_{uid}@example.com"
    res = await async_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": f"User {tag}",
            "email": email,
            "organization_name": f"Org {tag}",
            "password": "StrongPassword#2026!",
            "confirm_password": "StrongPassword#2026!",
            "terms_accepted": True,
        },
    )
    assert res.status_code == 201, res.text
    token = res.json()["access_token"]
    return token, {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_scenario_a_new_user_empty_workspace(async_client: AsyncClient):
    _, headers = await _register_user(async_client, "empty")

    overview = await async_client.get("/api/v1/overview", headers=headers)
    assert overview.status_code == 200
    ov = overview.json()
    assert ov["total_instances"] == 0
    assert ov["total_servers"] == 0
    assert ov["active_alerts"] == 0
    assert ov["has_data"] is False
    assert ov["active_connections"] is None
    assert ov["database_cpu_percent"] is None

    for endpoint in [
        "/api/v1/databases",
        "/api/v1/servers",
        "/api/v1/alerts",
        "/api/v1/alerts/rules",
        "/api/v1/security/events",
        "/api/v1/security/audit-logs",
        "/api/v1/admin/backups",
        "/api/v1/reports",
    ]:
        resp = await async_client.get(endpoint, headers=headers)
        assert resp.status_code == 200
        assert resp.json() == []

    ts = await async_client.get("/api/v1/metrics/timeseries?target_id=fleet", headers=headers)
    assert ts.status_code == 200
    assert ts.json()["points"] == []
    assert ts.json()["has_data"] is False

    posture = await async_client.get("/api/v1/security/posture", headers=headers)
    assert posture.status_code == 200
    assert posture.json()["overall_score"] is None
    assert posture.json()["findings"] == []


@pytest.mark.asyncio
async def test_scenario_b_database_pending_until_real_metrics(async_client: AsyncClient):
    _, headers = await _register_user(async_client, "dbowner")

    create_res = await async_client.post(
        "/api/v1/databases",
        headers=headers,
        json={
            "name": "Analytics Store",
            "engine": "postgresql",
            "host": "10.10.1.5",
            "port": 5432,
            "database_name": "analytics",
            "username": "mon_ro",
            "password": "MonSecret#2026!",
            "environment": "Production",
        },
    )
    assert create_res.status_code == 201, create_res.text
    db = create_res.json()
    db_id = db["id"]
    assert db["monitoring_status"] == "PENDING"
    assert db["status_message"] == "Database registered – Monitoring pending."
    assert db["size_gb"] is None
    assert db["active_connections"] is None

    # Overview still reports has_data == False until telemetry arrives
    ov1 = (await async_client.get("/api/v1/overview", headers=headers)).json()
    assert ov1["total_instances"] == 1
    assert ov1["pending_instances"] == 1
    assert ov1["has_data"] is False

    # Push real metrics for that database
    push_res = await async_client.post(
        f"/api/v1/databases/{db_id}/metrics",
        headers=headers,
        json={
            "active_connections": 14,
            "max_connections": 200,
            "size_gb": 12.5,
            "buffer_hit_ratio": 99.1,
            "qps": 340.0,
            "p95_latency_ms": 2.8,
            "cpu_usage_percent": 22.0,
            "memory_usage_percent": 41.5,
        },
    )
    assert push_res.status_code == 200, push_res.text
    updated_db = push_res.json()
    assert updated_db["monitoring_status"] == "ACTIVE"
    assert updated_db["active_connections"] == 14
    assert updated_db["size_gb"] == 12.5

    ts = (
        await async_client.get(
            f"/api/v1/metrics/timeseries?target_id={db_id}", headers=headers
        )
    ).json()
    assert ts["has_data"] is True
    assert len(ts["points"]) == 1
    assert ts["points"][0]["qps"] == 340.0


@pytest.mark.asyncio
async def test_scenario_c_and_e_server_heartbeat_and_disconnect(async_client: AsyncClient):
    _, headers = await _register_user(async_client, "srvowner")

    srv_res = await async_client.post(
        "/api/v1/servers",
        headers=headers,
        json={
            "hostname": "db-node-alpha",
            "ip_address": "10.20.30.40",
            "os": "Ubuntu 24.04",
            "environment": "Production",
        },
    )
    assert srv_res.status_code == 201, srv_res.text
    srv = srv_res.json()
    srv_id = srv["id"]
    assert srv["agent_status"] == "PENDING"
    assert srv["collector_connected"] is False
    assert srv["status_message"] == "Server registered – Collector not connected."
    assert srv["cpu_usage_percent"] is None

    # Collector connects & sends heartbeat
    hb_res = await async_client.post(
        f"/api/v1/servers/{srv_id}/heartbeat",
        headers=headers,
        json={
            "cpu_usage_percent": 31.4,
            "ram_usage_percent": 58.2,
            "disk_usage_percent": 44.0,
            "agent_version": "v2.4.1",
        },
    )
    assert hb_res.status_code == 200, hb_res.text
    hb = hb_res.json()
    assert hb["agent_status"] in ("ONLINE", "CONNECTED")
    assert hb["agentStatus"] == "connected"
    assert hb["collector_connected"] is True
    assert hb["is_stale"] is False
    assert hb["cpu_usage_percent"] == 31.4

    # Scenario E: Disconnect collector -> marks DISCONNECTED and is_stale True
    disc_res = await async_client.post(
        f"/api/v1/servers/{srv_id}/disconnect",
        headers=headers,
    )
    assert disc_res.status_code == 200
    disc = disc_res.json()
    assert disc["agent_status"] == "DISCONNECTED"
    assert disc["collector_connected"] is False
    assert disc["is_stale"] is True


@pytest.mark.asyncio
async def test_scenario_d_strict_multi_user_isolation(async_client: AsyncClient):
    _, headers_a = await _register_user(async_client, "usera")
    _, headers_b = await _register_user(async_client, "userb")

    # User A creates a server, database, alert rule, and report
    srv_a = (
        await async_client.post(
            "/api/v1/servers",
            headers=headers_a,
            json={"hostname": "tenant-a-host", "ip_address": "10.0.5.1"},
        )
    ).json()
    db_a = (
        await async_client.post(
            "/api/v1/databases",
            headers=headers_a,
            json={
                "name": "tenant-a-db",
                "engine": "postgresql",
                "host": "10.0.5.2",
                "port": 5432,
                "database_name": "tenant_a",
                "username": "ro_user",
                "password": "Pass#2026!",
                "server_id": srv_a["id"],
            },
        )
    ).json()
    await async_client.post(
        "/api/v1/alerts/rules",
        headers=headers_a,
        json={"name": "User A Rule", "metric_name": "cpu_percent", "threshold_value": 90.0},
    )
    await async_client.post(
        "/api/v1/reports/generate",
        headers=headers_a,
        json={"title": "User A Executive Summary", "report_type": "executive", "format": "pdf"},
    )

    # User B sees 0 resources everywhere
    assert (await async_client.get("/api/v1/servers", headers=headers_b)).json() == []
    assert (await async_client.get("/api/v1/databases", headers=headers_b)).json() == []
    assert (await async_client.get("/api/v1/alerts/rules", headers=headers_b)).json() == []
    assert (await async_client.get("/api/v1/reports", headers=headers_b)).json() == []
    ov_b = (await async_client.get("/api/v1/overview", headers=headers_b)).json()
    assert ov_b["total_instances"] == 0
    assert ov_b["total_servers"] == 0

    # User B cannot access, mutate, or delete User A's resources directly (strict 404)
    assert (await async_client.get(f"/api/v1/servers/{srv_a['id']}", headers=headers_b)).status_code == 404
    assert (await async_client.delete(f"/api/v1/servers/{srv_a['id']}", headers=headers_b)).status_code == 404
    assert (await async_client.get(f"/api/v1/databases/{db_a['id']}", headers=headers_b)).status_code == 404
    assert (
        await async_client.put(
            f"/api/v1/databases/{db_a['id']}",
            headers=headers_b,
            json={"name": "Hijacked"},
        )
    ).status_code == 404
    assert (await async_client.delete(f"/api/v1/databases/{db_a['id']}", headers=headers_b)).status_code == 404
    assert (await async_client.get(f"/api/v1/admin/users/{db_a['id']}", headers=headers_b)).status_code == 404
    assert (await async_client.get(f"/api/v1/admin/sessions/{db_a['id']}", headers=headers_b)).status_code == 404
    assert (
        await async_client.post(
            f"/api/v1/databases/{db_a['id']}/metrics",
            headers=headers_b,
            json={"active_connections": 99},
        )
    ).status_code == 404
    assert (
        await async_client.post(
            f"/api/v1/servers/{srv_a['id']}/heartbeat",
            headers=headers_b,
            json={"cpu_usage_percent": 50.0},
        )
    ).status_code == 404
