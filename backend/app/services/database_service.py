"""
Database Management Service for DBSentinel.
Multi-user isolated CRUD, credential encryption, real connection tests, and explicit metric ingestion.
"""
import uuid
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any

from backend.app.core.exceptions import EntityNotFoundException, EntityAlreadyExistsException
from backend.app.core.security import encrypt_credential
from backend.app.db.mongo import get_database
from backend.app.adapters.postgresql import PostgreSQLAdapter
from backend.app.adapters.mysql import MySQLAdapter
from backend.app.adapters.mongodb import MongoTargetAdapter
from backend.app.adapters.sqlserver import SQLServerAdapter
from backend.app.adapters.base import TestConnectionResponse
from backend.app.schemas.databases import (
    DatabaseCreateRequest,
    DatabaseUpdateRequest,
    DatabaseResponse,
    DatabaseMetricsPushRequest,
    TestConnectionRequest,
)


class DatabaseService:
    def __init__(self):
        self.adapters = {
            "postgresql": PostgreSQLAdapter(),
            "postgres": PostgreSQLAdapter(),
            "mysql": MySQLAdapter(),
            "mariadb": MySQLAdapter(),
            "mongodb": MongoTargetAdapter(),
            "mongo": MongoTargetAdapter(),
            "sqlserver": SQLServerAdapter(),
            "mssql": SQLServerAdapter(),
        }

    def get_adapter(self, engine: str):
        eng = engine.lower()
        return self.adapters.get(eng, self.adapters["postgresql"])

    async def list_databases(
        self, owner_id: str, engine: Optional[str] = None, status: Optional[str] = None
    ) -> List[DatabaseResponse]:
        db = get_database()
        databases_col = db.get_collection("databases")
        query: Dict[str, Any] = {"owner_id": owner_id}
        if engine:
            query["engine"] = engine.lower()
        if status:
            query["status"] = status.upper()

        cursor = databases_col.find(query)
        docs = await cursor.to_list(length=500) if hasattr(cursor, "to_list") else await cursor
        return [self._to_db_response(d) for d in docs]

    async def get_database_by_id(self, database_id: str, owner_id: str) -> DatabaseResponse:
        db = get_database()
        databases_col = db.get_collection("databases")
        doc = await databases_col.find_one(
            {"$and": [{"$or": [{"_id": database_id}, {"id": database_id}]}, {"owner_id": owner_id}]}
        )
        if not doc:
            raise EntityNotFoundException(f"Database with id '{database_id}' not found")
        return self._to_db_response(doc)

    async def create_database(
        self, payload: DatabaseCreateRequest, owner_id: str
    ) -> DatabaseResponse:
        db = get_database()
        databases_col = db.get_collection("databases")

        effective_name = (payload.display_name or payload.name or payload.database_name).strip()
        existing = await databases_col.find_one(
            {
                "owner_id": owner_id,
                "name": effective_name,
                "host": payload.host,
                "port": payload.port,
            }
        )
        if existing:
            raise EntityAlreadyExistsException(
                f"Database '{effective_name}' at {payload.host}:{payload.port} is already registered in your workspace"
            )

        server_hostname = payload.host
        if payload.server_id:
            servers_col = db.get_collection("servers")
            srv_doc = await servers_col.find_one(
                {
                    "$and": [
                        {"$or": [{"_id": payload.server_id}, {"id": payload.server_id}]},
                        {"owner_id": owner_id},
                    ]
                }
            )
            if not srv_doc:
                raise EntityNotFoundException(
                    f"Associated server '{payload.server_id}' not found in your workspace"
                )
            server_hostname = srv_doc.get("hostname") or payload.host

        db_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc)
        encrypted_pw = encrypt_credential(payload.password) if payload.password else None

        doc = {
            "_id": db_id,
            "id": db_id,
            "owner_id": owner_id,
            "user_id": owner_id,
            "name": effective_name,
            "display_name": effective_name,
            "engine": payload.engine.lower(),
            "version": payload.version,
            "description": payload.description,
            "server_id": payload.server_id,
            "server_hostname": server_hostname,
            "host": payload.host,
            "port": payload.port,
            "database_name": payload.database_name,
            "username": payload.username,
            "encrypted_password": encrypted_pw,
            "ssl_enabled": payload.ssl_enabled,
            "ssl_mode": payload.ssl_mode,
            "environment": payload.environment,
            "monitoring_config": payload.monitoring_config or {},
            "collection_interval_seconds": payload.collection_interval_seconds or 5,
            "monitoring_status": "PENDING",
            "status": "PENDING",
            "health": "pending",
            "is_stale": False,
            "last_collected_at": None,
            "status_message": "Database registered – Monitoring pending.",
            "active_connections": None,
            "max_connections": None,
            "size_gb": None,
            "buffer_hit_ratio": None,
            "replication_lag_ms": None,
            "qps": None,
            "p95_latency_ms": None,
            "cpu_usage_percent": None,
            "memory_usage_percent": None,
            "storage_usage_percent": None,
            "tags": payload.tags or [],
            "created_at": now,
            "updated_at": now,
        }

        await databases_col.insert_one(doc)
        return self._to_db_response(doc)

    async def update_database(
        self, database_id: str, payload: DatabaseUpdateRequest, owner_id: str
    ) -> DatabaseResponse:
        db = get_database()
        databases_col = db.get_collection("databases")

        existing = await databases_col.find_one(
            {"$and": [{"$or": [{"_id": database_id}, {"id": database_id}]}, {"owner_id": owner_id}]}
        )
        if not existing:
            raise EntityNotFoundException(f"Database with id '{database_id}' not found")

        update_fields: Dict[str, Any] = {"updated_at": datetime.now(timezone.utc)}
        data = payload.model_dump(exclude_unset=True)

        if "password" in data and data["password"]:
            update_fields["encrypted_password"] = encrypt_credential(data.pop("password"))

        for k, v in data.items():
            if v is not None:
                update_fields[k] = v

        await databases_col.update_one({"_id": existing["_id"]}, {"$set": update_fields})
        doc = await databases_col.find_one({"_id": existing["_id"]})
        return self._to_db_response(doc)

    async def push_metrics(
        self, database_id: str, payload: DatabaseMetricsPushRequest, owner_id: str
    ) -> DatabaseResponse:
        db = get_database()
        databases_col = db.get_collection("databases")
        existing = await databases_col.find_one(
            {"$and": [{"$or": [{"_id": database_id}, {"id": database_id}]}, {"owner_id": owner_id}]}
        )
        if not existing:
            raise EntityNotFoundException(f"Database with id '{database_id}' not found")

        now = datetime.now(timezone.utc)
        update_fields: Dict[str, Any] = {
            "monitoring_status": "ACTIVE",
            "status": "HEALTHY",
            "health": "healthy",
            "is_stale": False,
            "last_collected_at": now,
            "status_message": "Telemetry stream active.",
            "updated_at": now,
        }
        data = payload.model_dump(exclude_unset=True)
        for k, v in data.items():
            if v is not None:
                update_fields[k] = v

        await databases_col.update_one({"_id": existing["_id"]}, {"$set": update_fields})

        metrics_col = db.get_collection("metrics")
        await metrics_col.insert_one(
            {
                "_id": str(uuid.uuid4()),
                "owner_id": owner_id,
                "target_id": database_id,
                "target_type": "database",
                "timestamp": now,
                "cpu_percent": payload.cpu_usage_percent,
                "memory_percent": payload.memory_usage_percent,
                "active_connections": payload.active_connections,
                "qps": payload.qps,
                "latency_ms": payload.p95_latency_ms,
            }
        )

        doc = await databases_col.find_one({"_id": existing["_id"]})
        return self._to_db_response(doc)

    async def disconnect_database(self, database_id: str, owner_id: str) -> DatabaseResponse:
        db = get_database()
        databases_col = db.get_collection("databases")
        existing = await databases_col.find_one(
            {"$and": [{"$or": [{"_id": database_id}, {"id": database_id}]}, {"owner_id": owner_id}]}
        )
        if not existing:
            raise EntityNotFoundException(f"Database with id '{database_id}' not found")

        now = datetime.now(timezone.utc)
        await databases_col.update_one(
            {"_id": existing["_id"]},
            {
                "$set": {
                    "monitoring_status": "DISCONNECTED",
                    "status": "DISCONNECTED",
                    "health": "offline",
                    "is_stale": True,
                    "status_message": "Monitoring collector disconnected – Telemetry stale.",
                    "updated_at": now,
                }
            },
        )
        doc = await databases_col.find_one({"_id": existing["_id"]})
        return self._to_db_response(doc)

    async def delete_database(self, database_id: str, owner_id: str) -> bool:
        db = get_database()
        databases_col = db.get_collection("databases")
        doc = await databases_col.find_one(
            {"$and": [{"$or": [{"_id": database_id}, {"id": database_id}]}, {"owner_id": owner_id}]}
        )
        if not doc:
            raise EntityNotFoundException(f"Database with id '{database_id}' not found")

        await databases_col.delete_one({"_id": doc["_id"]})
        return True

    async def test_database_connection(
        self, payload: TestConnectionRequest
    ) -> TestConnectionResponse:
        adapter = self.get_adapter(payload.engine)
        return await adapter.test_connection(
            host=payload.host,
            port=payload.port,
            database=payload.database_name,
            username=payload.username,
            password=payload.password,
            ssl_enabled=payload.ssl_enabled,
            timeout_seconds=payload.timeout_seconds,
        )

    def _to_db_response(self, doc: Dict[str, Any]) -> DatabaseResponse:
        d_id = str(doc.get("id") or doc.get("_id"))
        status_val = doc.get("status", "PENDING")
        mon_status = doc.get("monitoring_status", "PENDING")
        health_val = doc.get("health") or (
            "pending"
            if mon_status == "PENDING"
            else "offline"
            if mon_status == "DISCONNECTED"
            else status_val.lower()
        )
        return DatabaseResponse(
            id=d_id,
            owner_id=doc.get("owner_id"),
            user_id=doc.get("user_id") or doc.get("owner_id"),
            name=doc.get("name", ""),
            display_name=doc.get("display_name") or doc.get("name", ""),
            engine=doc.get("engine", "postgresql"),
            version=doc.get("version"),
            description=doc.get("description"),
            server_id=doc.get("server_id"),
            server_hostname=doc.get("server_hostname") or doc.get("host", ""),
            serverHostname=doc.get("server_hostname") or doc.get("host", ""),
            host=doc.get("host", ""),
            port=doc.get("port", 5432),
            database_name=doc.get("database_name", ""),
            username=doc.get("username", ""),
            ssl_enabled=doc.get("ssl_enabled", False),
            ssl_mode=doc.get("ssl_mode"),
            environment=doc.get("environment", "Production"),
            monitoring_config=doc.get("monitoring_config", {}),
            collection_interval_seconds=doc.get("collection_interval_seconds", 5),
            monitoring_status=mon_status,
            status=status_val,
            health=health_val,
            is_stale=bool(doc.get("is_stale", False)),
            last_collected_at=doc.get("last_collected_at"),
            status_message=doc.get("status_message"),
            active_connections=doc.get("active_connections"),
            activeConnections=doc.get("active_connections"),
            max_connections=doc.get("max_connections"),
            maxConnections=doc.get("max_connections"),
            size_gb=doc.get("size_gb"),
            sizeGb=doc.get("size_gb"),
            buffer_hit_ratio=doc.get("buffer_hit_ratio"),
            bufferHitRatio=doc.get("buffer_hit_ratio"),
            replication_lag_ms=doc.get("replication_lag_ms"),
            replicationLagMs=doc.get("replication_lag_ms"),
            qps=doc.get("qps"),
            p95_latency_ms=doc.get("p95_latency_ms"),
            tags=doc.get("tags", []),
            created_at=doc.get("created_at"),
            updated_at=doc.get("updated_at"),
        )


database_service = DatabaseService()
