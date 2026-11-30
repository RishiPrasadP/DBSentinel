from fastapi import APIRouter, HTTPException, Depends, status
from typing import List
import time
import json
import secrets
from app.db.database import get_connection
from app.routers.auth import get_current_user
from app.schemas.all_schemas import (
    ServerCreateRequest,
    ServerResponse,
    AgentHeartbeatRequest
)

router = APIRouter(prefix="/servers", tags=["Servers & Agents"])

def format_server_row(row, db_count: int = 0) -> dict:
    d = dict(row)
    tags = json.loads(d.get("tags") or "[]")
    d["tags"] = tags
    d["ipAddress"] = d["ip_address"]
    d["agentStatus"] = d["agent_status"]
    d["agentVersion"] = d.get("agent_version", "v2.4.1")
    d["cpuCores"] = d.get("cpu_cores", 8)
    d["totalMemoryGb"] = d.get("total_memory_gb", 32.0)
    d["cpuUsagePercent"] = d.get("cpu_usage_percent", 20.0)
    d["ramUsagePercent"] = d.get("ram_usage_percent", 40.0)
    d["diskUsagePercent"] = d.get("disk_usage_percent", 35.0)
    d["database_count"] = db_count
    d["databaseCount"] = db_count
    
    last_hb = d.get("last_heartbeat")
    if last_hb:
        diff = time.time() - last_hb
        if diff < 10:
            d["lastHeartbeat"] = "1s ago"
        elif diff < 60:
            d["lastHeartbeat"] = f"{int(diff)}s ago"
        else:
            d["lastHeartbeat"] = f"{int(diff // 60)}m ago"
    else:
        d["lastHeartbeat"] = "Awaiting initial pulse"
    return d

@router.get("", response_model=List[ServerResponse])
def list_servers(current_user: dict = Depends(get_current_user)):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT s.*, COUNT(d.id) as db_count
        FROM servers s
        LEFT JOIN databases d ON d.server_id = s.id
        WHERE s.user_id = ?
        GROUP BY s.id
        ORDER BY s.created_at DESC
    """, (current_user["id"],))
    rows = cursor.fetchall()
    conn.close()
    
    return [format_server_row(r, r["db_count"]) for r in rows]

@router.get("/{server_id}")
def get_server_detail(server_id: str, current_user: dict = Depends(get_current_user)):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM servers WHERE id = ? AND user_id = ?", (server_id, current_user["id"]))
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Server node not found or access denied.")
        
    # Get all databases hosted on this server
    cursor.execute("SELECT * FROM databases WHERE server_id = ?", (server_id,))
    db_rows = cursor.fetchall()
    conn.close()
    
    server_data = format_server_row(row, len(db_rows))
    server_data["hosted_databases"] = [
        {
            "id": d["id"],
            "name": d["display_name"],
            "engine": d["engine"],
            "health": d["health"],
            "size_gb": d["size_gb"],
            "active_connections": d["active_connections"]
        } for d in db_rows
    ]
    return server_data

@router.post("", response_model=ServerResponse)
def create_server(req: ServerCreateRequest, current_user: dict = Depends(get_current_user)):
    server_id = f"srv_{secrets.token_hex(6)}"
    agent_token = f"dbsentinel_agent_token_{secrets.token_urlsafe(24)}"
    now = time.time()
    
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO servers (
            id, user_id, display_name, hostname, ip_address, os_type, os_version,
            environment, description, tags, access_method, ssh_port, ssh_user,
            agent_token, agent_status, agent_version, last_heartbeat, cpu_cores,
            total_memory_gb, health, cpu_usage_percent, ram_usage_percent, disk_usage_percent,
            created_at
        ) VALUES (
            ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?
        )
    """, (
        server_id,
        current_user["id"],
        req.display_name.strip(),
        req.hostname.strip(),
        req.ip_address.strip(),
        req.os_type,
        req.os_version or "24.04 LTS",
        req.environment,
        req.description,
        json.dumps(req.tags or []),
        req.access_method or "agent",
        req.ssh_port or 22,
        req.ssh_user or "sentinel",
        agent_token,
        "connected", # Simulates instant agent registration once wizard finishes
        "v2.4.1",
        now,
        16,
        64.0,
        "healthy",
        18.5,
        42.0,
        34.8,
        now
    ))
    conn.commit()
    
    cursor.execute("SELECT * FROM servers WHERE id = ?", (server_id,))
    row = cursor.fetchone()
    conn.close()
    
    return format_server_row(row, 0)

@router.post("/heartbeat")
def record_agent_heartbeat(req: AgentHeartbeatRequest):
    """
    Called by remote eBPF monitoring daemons to report telemetry pulse and live resource consumption.
    """
    now = time.time()
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        UPDATE servers
        SET last_heartbeat = ?,
            agent_status = 'connected',
            cpu_usage_percent = ?,
            ram_usage_percent = ?,
            disk_usage_percent = ?,
            agent_version = ?
        WHERE agent_token = ?
    """, (now, req.cpu_usage_percent, req.ram_usage_percent, req.disk_usage_percent, req.agent_version, req.agent_token))
    
    if cursor.rowcount == 0:
        conn.close()
        raise HTTPException(status_code=401, detail="Invalid agent registration token.")
        
    conn.commit()
    conn.close()
    return {"status": "acknowledged", "timestamp": now}

@router.delete("/{server_id}")
def delete_server(server_id: str, current_user: dict = Depends(get_current_user)):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM servers WHERE id = ? AND user_id = ?", (server_id, current_user["id"]))
    if cursor.rowcount == 0:
        conn.close()
        raise HTTPException(status_code=404, detail="Server node not found or access denied.")
    # Unlink hosted databases so they become standalone
    cursor.execute("UPDATE databases SET server_id = NULL WHERE server_id = ?", (server_id,))
    conn.commit()
    conn.close()
    return {"success": True, "message": f"Server {server_id} and associated collector deleted."}
