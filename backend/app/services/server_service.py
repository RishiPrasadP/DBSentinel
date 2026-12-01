"""
Server Management Service for DBSentinel.
Multi-user isolated CRUD for monitored host servers, collector heartbeats, and disconnection state.
"""
import uuid
import secrets
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any

from backend.app.core.exceptions import EntityNotFoundException, EntityAlreadyExistsException
from backend.app.db.mongo import get_database
from backend.app.schemas.servers import (
    ServerCreateRequest,
    ServerUpdateRequest,
    ServerHeartbeatRequest,
    ServerResponse,
    ServerDetailResponse,
)


def _format_last_heartbeat(hb: Any) -> Optional[str]:
    if hb is None:
        return None
    if isinstance(hb, str):
        return hb
    if isinstance(hb, datetime):
        return hb.isoformat()
    return str(hb)


class ServerService:
    async def list_servers(
        self, owner_id: str, environment: Optional[str] = None
    ) -> List[ServerResponse]:
        db = get_database()
        servers_col = db.get_collection("servers")
        query: Dict[str, Any] = {"owner_id": owner_id}
        if environment:
            query["environment"] = environment

        cursor = servers_col.find(query)
        docs = await cursor.to_list(length=500) if hasattr(cursor, "to_list") else await cursor

        # Count databases per server owned by this user
        dbs_col = db.get_collection("databases")
        db_cursor = dbs_col.find({"owner_id": owner_id})
        db_docs = await db_cursor.to_list(length=1000) if hasattr(db_cursor, "to_list") else await db_cursor
        db_counts: Dict[str, int] = {}
        for d in db_docs:
            sid = d.get("server_id")
            if sid:
                db_counts[sid] = db_counts.get(sid, 0) + 1

        results: List[ServerResponse] = []
        for doc in docs:
            sid = str(doc.get("id") or doc.get("_id"))
            results.append(self._to_server_response(doc, database_count=db_counts.get(sid, 0)))
        return results

    async def get_server(self, server_id: str, owner_id: str) -> ServerDetailResponse:
        db = get_database()
        servers_col = db.get_collection("servers")
        doc = await servers_col.find_one(
            {"$and": [{"$or": [{"_id": server_id}, {"id": server_id}]}, {"owner_id": owner_id}]}
        )
        if not doc:
            raise EntityNotFoundException(f"Server with id '{server_id}' not found")

        databases_col = db.get_collection("databases")
        db_cursor = databases_col.find({"owner_id": owner_id, "server_id": server_id})
        databases = await db_cursor.to_list(length=100) if hasattr(db_cursor, "to_list") else await db_cursor

        resp_dict = self._to_server_response(doc, database_count=len(databases)).model_dump()
        resp_dict["databases"] = [
            {
                "id": str(d.get("id") or d.get("_id")),
                "name": d.get("name"),
                "engine": d.get("engine"),
                "status": d.get("status", "PENDING"),
                "port": d.get("port"),
            }
            for d in databases
        ]
        return ServerDetailResponse(**resp_dict)

    async def create_server(self, payload: ServerCreateRequest, owner_id: str) -> ServerResponse:
        db = get_database()
        servers_col = db.get_collection("servers")

        existing = await servers_col.find_one(
            {"owner_id": owner_id, "hostname": payload.hostname}
        )
        if existing:
            raise EntityAlreadyExistsException(
                f"Server with hostname '{payload.hostname}' already exists in your workspace"
            )

        server_id = str(uuid.uuid4())
        agent_token = f"dbs_agent_{secrets.token_urlsafe(32)}"
        now = datetime.now(timezone.utc)

        doc = {
            "_id": server_id,
            "id": server_id,
            "owner_id": owner_id,
            "user_id": owner_id,
            "display_name": payload.display_name or payload.hostname,
            "hostname": payload.hostname,
            "ip_address": payload.ip_address,
            "region": payload.region,
            "os": payload.os,
            "os_type": payload.os_type,
            "os_version": payload.os_version,
            "environment": payload.environment,
            "description": payload.description,
            "tags": payload.tags or [],
            "access_method": payload.access_method or "agent",
            "agent_status": "PENDING",
            "agentStatus": "pending",
            "collector_connected": False,
            "is_stale": False,
            "status_message": "Server registered – Collector not connected.",
            "agent_version": None,
            "agent_token": agent_token,
            "cpu_cores": payload.cpu_cores,
            "cpu_usage_percent": None,
            "ram_total_gb": payload.ram_total_gb,
            "ram_usage_percent": None,
            "disk_total_gb": payload.disk_total_gb,
            "disk_used_gb": None,
            "disk_usage_percent": None,
            "active_alerts_count": 0,
            "critical_alerts_count": 0,
            "last_heartbeat": None,
            "created_at": now,
            "updated_at": now,
        }

        await servers_col.insert_one(doc)
        return self._to_server_response(doc, database_count=0)

    async def update_server(
        self, server_id: str, payload: ServerUpdateRequest, owner_id: str
    ) -> ServerResponse:
        db = get_database()
        servers_col = db.get_collection("servers")

        existing = await servers_col.find_one(
            {"$and": [{"$or": [{"_id": server_id}, {"id": server_id}]}, {"owner_id": owner_id}]}
        )
        if not existing:
            raise EntityNotFoundException(f"Server with id '{server_id}' not found")

        update_fields: Dict[str, Any] = {"updated_at": datetime.now(timezone.utc)}
        data = payload.model_dump(exclude_unset=True)
        for k, v in data.items():
            if v is not None:
                update_fields[k] = v

        await servers_col.update_one({"_id": existing["_id"]}, {"$set": update_fields})
        doc = await servers_col.find_one({"_id": existing["_id"]})
        return self._to_server_response(doc)

    async def record_heartbeat(
        self, server_id: str, payload: ServerHeartbeatRequest, owner_id: str
    ) -> ServerResponse:
        db = get_database()
        servers_col = db.get_collection("servers")
        existing = await servers_col.find_one(
            {"$and": [{"$or": [{"_id": server_id}, {"id": server_id}]}, {"owner_id": owner_id}]}
        )
        if not existing:
            raise EntityNotFoundException(f"Server with id '{server_id}' not found")

        now = datetime.now(timezone.utc)
        update_fields: Dict[str, Any] = {
            "agent_status": "ONLINE",
            "agentStatus": "connected",
            "collector_connected": True,
            "is_stale": False,
            "status_message": "Collector connected and reporting telemetry.",
            "last_heartbeat": now,
            "updated_at": now,
        }
        if payload.cpu_usage_percent is not None:
            update_fields["cpu_usage_percent"] = payload.cpu_usage_percent
        if payload.ram_usage_percent is not None:
            update_fields["ram_usage_percent"] = payload.ram_usage_percent
        if payload.disk_usage_percent is not None:
            update_fields["disk_usage_percent"] = payload.disk_usage_percent
        if payload.disk_used_gb is not None:
            update_fields["disk_used_gb"] = payload.disk_used_gb
        if payload.agent_version is not None:
            update_fields["agent_version"] = payload.agent_version

        await servers_col.update_one({"_id": existing["_id"]}, {"$set": update_fields})

        # Persist time-series metric sample owned by this user
        metrics_col = db.get_collection("metrics")
        await metrics_col.insert_one(
            {
                "_id": str(uuid.uuid4()),
                "owner_id": owner_id,
                "target_id": server_id,
                "target_type": "server",
                "timestamp": now,
                "cpu_percent": payload.cpu_usage_percent,
                "memory_percent": payload.ram_usage_percent,
            }
        )

        doc = await servers_col.find_one({"_id": existing["_id"]})
        return self._to_server_response(doc)

    async def disconnect_collector(self, server_id: str, owner_id: str) -> ServerResponse:
        db = get_database()
        servers_col = db.get_collection("servers")
        existing = await servers_col.find_one(
            {"$and": [{"$or": [{"_id": server_id}, {"id": server_id}]}, {"owner_id": owner_id}]}
        )
        if not existing:
            raise EntityNotFoundException(f"Server with id '{server_id}' not found")

        now = datetime.now(timezone.utc)
        await servers_col.update_one(
            {"_id": existing["_id"]},
            {
                "$set": {
                    "agent_status": "DISCONNECTED",
                    "agentStatus": "disconnected",
                    "collector_connected": False,
                    "is_stale": True,
                    "status_message": "Collector disconnected – Telemetry stale.",
                    "updated_at": now,
                }
            },
        )
        doc = await servers_col.find_one({"_id": existing["_id"]})
        return self._to_server_response(doc)

    async def delete_server(self, server_id: str, owner_id: str) -> bool:
        db = get_database()
        servers_col = db.get_collection("servers")
        doc = await servers_col.find_one(
            {"$and": [{"$or": [{"_id": server_id}, {"id": server_id}]}, {"owner_id": owner_id}]}
        )
        if not doc:
            raise EntityNotFoundException(f"Server with id '{server_id}' not found")

        await servers_col.delete_one({"_id": doc["_id"]})
        return True

    def _to_server_response(self, doc: Dict[str, Any], database_count: int = 0) -> ServerResponse:
        s_id = str(doc.get("id") or doc.get("_id"))
        agent_status_upper = str(doc.get("agent_status", "PENDING")).upper()
        collector_connected = bool(doc.get("collector_connected", False))
        agent_status_camel = doc.get("agentStatus") or (
            "connected"
            if collector_connected
            else "disconnected"
            if agent_status_upper == "DISCONNECTED"
            else "pending"
        )
        cpu = doc.get("cpu_usage_percent")
        ram = doc.get("ram_usage_percent")
        disk = doc.get("disk_usage_percent")
        cores = doc.get("cpu_cores")
        ram_total = doc.get("ram_total_gb")
        hb_raw = doc.get("last_heartbeat")

        return ServerResponse(
            id=s_id,
            owner_id=doc.get("owner_id"),
            user_id=doc.get("user_id") or doc.get("owner_id"),
            display_name=doc.get("display_name") or doc.get("hostname"),
            hostname=doc.get("hostname", ""),
            ip_address=doc.get("ip_address", ""),
            ipAddress=doc.get("ip_address", ""),
            region=doc.get("region"),
            os=doc.get("os", "Linux"),
            os_type=doc.get("os_type"),
            os_version=doc.get("os_version"),
            environment=doc.get("environment", "Production"),
            description=doc.get("description"),
            tags=doc.get("tags", []),
            access_method=doc.get("access_method", "agent"),
            agent_status=agent_status_upper,
            agentStatus=agent_status_camel,
            collector_connected=collector_connected,
            is_stale=bool(doc.get("is_stale", False)),
            status_message=doc.get("status_message"),
            agent_version=doc.get("agent_version"),
            agentVersion=doc.get("agent_version"),
            cpu_cores=cores,
            cpuCores=cores,
            cpu_usage_percent=cpu,
            cpuUsagePercent=cpu,
            ram_total_gb=ram_total,
            total_memory_gb=ram_total,
            ram_usage_percent=ram,
            ramUsagePercent=ram,
            disk_total_gb=doc.get("disk_total_gb"),
            disk_used_gb=doc.get("disk_used_gb"),
            disk_usage_percent=disk,
            diskUsagePercent=disk,
            database_count=database_count,
            active_alerts_count=doc.get("active_alerts_count", 0),
            critical_alerts_count=doc.get("critical_alerts_count", 0),
            last_heartbeat=hb_raw,
            lastHeartbeat=_format_last_heartbeat(hb_raw),
            created_at=doc.get("created_at"),
            updated_at=doc.get("updated_at"),
        )


server_service = ServerService()
