"""
Server Management Service for DBSentinel.
CRUD for monitored host servers, telemetry tracking, and agent API token generation.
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
    ServerResponse,
    ServerDetailResponse,
)


class ServerService:
    async def list_servers(self, environment: Optional[str] = None) -> List[ServerResponse]:
        db = get_database()
        servers_col = db.get_collection("servers")
        query: Dict[str, Any] = {}
        if environment:
            query["environment"] = environment

        cursor = servers_col.find(query)
        docs = await cursor.to_list(length=500) if hasattr(cursor, "to_list") else await cursor
        results: List[ServerResponse] = []
        for d in docs:
            results.append(self._to_server_response(d))
        return results

    async def get_server(self, server_id: str) -> ServerDetailResponse:
        db = get_database()
        servers_col = db.get_collection("servers")
        doc = await servers_col.find_one({"$or": [{"_id": server_id}, {"id": server_id}]})
        if not doc:
            raise EntityNotFoundException(f"Server with id '{server_id}' not found")

        # Also get databases hosted on this server
        databases_col = db.get_collection("databases")
        db_cursor = databases_col.find({"server_id": server_id})
        databases = await db_cursor.to_list(length=100) if hasattr(db_cursor, "to_list") else await db_cursor

        resp_dict = self._to_server_response(doc).model_dump()
        resp_dict["databases"] = [
            {
                "id": str(d.get("id") or d.get("_id")),
                "name": d.get("name"),
                "engine": d.get("engine"),
                "status": d.get("status", "HEALTHY"),
                "port": d.get("port"),
            }
            for d in databases
        ]
        return ServerDetailResponse(**resp_dict)

    async def create_server(self, payload: ServerCreateRequest) -> ServerResponse:
        db = get_database()
        servers_col = db.get_collection("servers")

        # Check existing hostname
        existing = await servers_col.find_one({"hostname": payload.hostname})
        if existing:
            raise EntityAlreadyExistsException(f"Server with hostname '{payload.hostname}' already exists")

        server_id = str(uuid.uuid4())
        agent_token = f"dbs_agent_{secrets.token_urlsafe(32)}"
        now = datetime.now(timezone.utc)

        doc = {
            "_id": server_id,
            "id": server_id,
            "hostname": payload.hostname,
            "ip_address": payload.ip_address,
            "os": payload.os,
            "os_version": payload.os_version,
            "environment": payload.environment,
            "tags": payload.tags,
            "agent_status": "OFFLINE",
            "agent_version": None,
            "agent_token": agent_token,
            "cpu_cores": payload.cpu_cores,
            "cpu_usage_percent": 0.0,
            "ram_total_gb": payload.ram_total_gb,
            "ram_usage_percent": 0.0,
            "disk_total_gb": payload.disk_total_gb,
            "disk_used_gb": 0.0,
            "disk_usage_percent": 0.0,
            "active_alerts_count": 0,
            "critical_alerts_count": 0,
            "last_heartbeat": None,
            "created_at": now,
            "updated_at": now,
        }

        await servers_col.insert_one(doc)
        return self._to_server_response(doc)

    async def update_server(self, server_id: str, payload: ServerUpdateRequest) -> ServerResponse:
        db = get_database()
        servers_col = db.get_collection("servers")

        update_fields: Dict[str, Any] = {"updated_at": datetime.now(timezone.utc)}
        data = payload.model_dump(exclude_unset=True)
        for k, v in data.items():
            if v is not None:
                update_fields[k] = v

        result = await servers_col.update_one(
            {"$or": [{"_id": server_id}, {"id": server_id}]},
            {"$set": update_fields}
        )

        doc = await servers_col.find_one({"$or": [{"_id": server_id}, {"id": server_id}]})
        if not doc:
            raise EntityNotFoundException(f"Server with id '{server_id}' not found")

        return self._to_server_response(doc)

    async def delete_server(self, server_id: str) -> bool:
        db = get_database()
        servers_col = db.get_collection("servers")
        doc = await servers_col.find_one({"$or": [{"_id": server_id}, {"id": server_id}]})
        if not doc:
            raise EntityNotFoundException(f"Server with id '{server_id}' not found")

        await servers_col.delete_one({"_id": doc["_id"]})
        return True

    def _to_server_response(self, doc: Dict[str, Any]) -> ServerResponse:
        s_id = str(doc.get("id") or doc.get("_id"))
        return ServerResponse(
            id=s_id,
            hostname=doc.get("hostname", ""),
            ip_address=doc.get("ip_address", doc.get("ipAddress", "")),
            ipAddress=doc.get("ip_address", doc.get("ipAddress", "")),
            os=doc.get("os", "Linux"),
            os_version=doc.get("os_version", doc.get("osVersion")),
            environment=doc.get("environment", "Production"),
            tags=doc.get("tags", []),
            agent_status=doc.get("agent_status", doc.get("agentStatus", "ONLINE")),
            agentStatus=doc.get("agent_status", doc.get("agentStatus", "ONLINE")),
            agent_version=doc.get("agent_version", doc.get("agentVersion")),
            cpu_cores=doc.get("cpu_cores", doc.get("cpuCores", 8)),
            cpu_usage_percent=doc.get("cpu_usage_percent", doc.get("cpuUsagePercent", 24.5)),
            cpuUsagePercent=doc.get("cpu_usage_percent", doc.get("cpuUsagePercent", 24.5)),
            ram_total_gb=doc.get("ram_total_gb", doc.get("ramTotalGb", 32.0)),
            ram_usage_percent=doc.get("ram_usage_percent", doc.get("ramUsagePercent", 68.2)),
            ramUsagePercent=doc.get("ram_usage_percent", doc.get("ramUsagePercent", 68.2)),
            disk_total_gb=doc.get("disk_total_gb", doc.get("diskTotalGb", 500.0)),
            disk_used_gb=doc.get("disk_used_gb", doc.get("diskUsedGb", 142.5)),
            disk_usage_percent=doc.get("disk_usage_percent", doc.get("diskUsagePercent", 28.5)),
            diskUsagePercent=doc.get("disk_usage_percent", doc.get("diskUsagePercent", 28.5)),
            active_alerts_count=doc.get("active_alerts_count", 0),
            critical_alerts_count=doc.get("critical_alerts_count", 0),
            last_heartbeat=doc.get("last_heartbeat"),
            created_at=doc.get("created_at"),
            updated_at=doc.get("updated_at"),
        )


server_service = ServerService()
