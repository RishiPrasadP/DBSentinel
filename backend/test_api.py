import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_full_api_flow():
    # 1. Healthcheck
    res = client.get("/api/v1/health")
    assert res.status_code == 200, res.text
    print("✓ Healthcheck passed:", res.json())

    # 2. Register
    reg_payload = {
        "full_name": "Test Engineer",
        "email": "engineer.test@sentinel.internal",
        "organization": "Cloud Telemetry Ops",
        "password": "SecurePassword123!",
        "confirm_password": "SecurePassword123!",
        "terms_accepted": True
    }
    res = client.post("/api/v1/auth/register", json=reg_payload)
    if res.status_code == 409: # already created
        res = client.post("/api/v1/auth/login", json={"email": "engineer.test@sentinel.internal", "password": "SecurePassword123!"})
    assert res.status_code == 200, res.text
    data = res.json()
    token = data["access_token"]
    print("✓ Auth passed. Bearer token acquired.")

    headers = {"Authorization": f"Bearer {token}"}

    # 3. Test Connection
    test_conn_payload = {
        "engine": "PostgreSQL",
        "host": "127.0.0.1",
        "port": 5432,
        "database_name": "test_db",
        "username": "dbsentinel_mon",
        "password": "test_secret_password",
        "ssl_mode": "require"
    }
    res = client.post("/api/v1/databases/test-connection", json=test_conn_payload, headers=headers)
    assert res.status_code == 200, res.text
    print("✓ Test Connection passed:", res.json()["summary"])

    # 4. Create Server
    srv_payload = {
        "display_name": "prod-aurora-cluster-01",
        "hostname": "prod-aurora-primary-01.sentinel.internal",
        "ip_address": "10.142.18.24",
        "os_type": "Ubuntu",
        "os_version": "24.04 LTS",
        "environment": "Production",
        "description": "Primary telemetry server"
    }
    res = client.post("/api/v1/servers", json=srv_payload, headers=headers)
    assert res.status_code == 200, res.text
    server_id = res.json()["id"]
    agent_token = res.json()["agent_token"]
    print("✓ Server created:", server_id)

    # 5. Agent Heartbeat
    res = client.post("/api/v1/servers/heartbeat", json={
        "agent_token": agent_token,
        "cpu_usage_percent": 15.4,
        "ram_usage_percent": 38.2,
        "disk_usage_percent": 30.1,
        "agent_version": "v2.4.1"
    })
    assert res.status_code == 200, res.text
    print("✓ Agent Heartbeat ingested.")

    # 6. Create Database associated with server
    db_payload = {
        "display_name": "billing_transactions_master",
        "engine": "PostgreSQL",
        "version": "16.2 Enterprise",
        "environment": "Production",
        "host": "prod-aurora-primary-01.sentinel.internal",
        "port": 5432,
        "database_name": "billing_transactions_master",
        "username": "sentinel_readonly",
        "password": "secure_db_password_never_exposed",
        "server_id": server_id,
        "ssl_mode": "require"
    }
    res = client.post("/api/v1/databases", json=db_payload, headers=headers)
    assert res.status_code == 200, res.text
    db_data = res.json()
    assert "password" not in db_data and "encrypted_password" not in db_data, "SECURITY FLAW: Password leaked!"
    print("✓ Database registered securely with zero credential leakage:", db_data["id"])

    # 7. List databases
    res = client.get("/api/v1/databases", headers=headers)
    assert res.status_code == 200, res.text
    assert len(res.json()) >= 1
    print("✓ Listed databases. Total:", len(res.json()))

    print("\nALL BACKEND API AND SECURITY AUDIT CHECKS PASSED SUCCESSFULLY!\n")

if __name__ == "__main__":
    test_full_api_flow()
