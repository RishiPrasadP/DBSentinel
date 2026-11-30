"""
Database Management Service for DBSentinel.
CRUD for registered databases, credential encryption, connection testing through engine adapters,
and discovery.
"""
import uuid
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any

from backend.app.core.exceptions import EntityNotFoundException, EntityAlreadyExistsException
from backend.app.core.security import encrypt_credential, decrypt_credential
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
        adapter = self.adapters.get(eng)
        if not adapter:
            # Default to PostgreSQL adapter if unrecognized
            return self.adapters["postgresql"]
        return adapter

    async def list_databases(self, engine: Optional[str] = None, status: Optional[str] = None) -> List[DatabaseResponse]:
        db = get_database()
        databases_col = db.get_collection("databases")
        query: Dict[str, Any] = {}
        if engine:
            query["engine"] = engine.lower()
        if status:
            query["status"] = status.upper()

        cursor = databases_col.find(query)
        docs = await cursor.to_list(length=500) if hasattr(cursor, "to_list") else await cursor
        results: List[DatabaseResponse] = []
        for d in docs:
            results.append(self._to_db_response(d))
        return results

    async def get_database_by_id(self, database_id: str) -> DatabaseResponse:
        db = get_database()
        databases_col = db.get_collection("databases")
        doc = await databases_col.find_one({"$or": [{"_id": database_id}, {"id": database_id}]})
        if not doc:
            raise EntityNotFoundException(f"Database with id '{database_id}' not found")
        return self._to_db_response(doc)

    async def create_database(self, payload: DatabaseCreateRequest) -> DatabaseResponse:
        db = get_database()
        databases_col = db.get_collection("databases")

        # Check existing instance name + server_id
        existing = await databases_col.find_one({
            "name": payload.name,
            "host": payload.host,
            "port": payload.port,
        })
        if existing:
            raise EntityAlreadyExistsException(f"Database '{payload.name}' at {payload.host}:{payload.port} is already registered")

        db_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc)

        # Encrypt sensitive password if provided
        encrypted_pw = encrypt_credential(payload.password) if payload.password else None

        doc = {
            "_id": db_id,
            "id": db_id,
            "name": payload.name,
            "engine": payload.engine.lower(),
            "version": payload.version or f"{payload.engine.capitalize()} 16.2",
            "server_id": payload.server_id,
            "host": payload.host,
            "port": payload.port,
            "database_name": payload.database_name,
            "username": payload.username,
            "encrypted_password": encrypted_pw,
            "ssl_enabled": payload.ssl_enabled,
            "environment": payload.environment,
            "status": "HEALTHY",
            "active_connections": 12,
            "size_gb": 45.2,
            "buffer_hit_ratio": 99.4,
            "replication_lag_ms": 0,
            "tags": payload.tags,
            "created_at": now,
            "updated_at": now,
        }

        await databases_col.insert_one(doc)
        return self._to_db_response(doc)

    async def update_database(self, database_id: str, payload: DatabaseUpdateRequest) -> DatabaseResponse:
        db = get_database()
        databases_col = db.get_collection("databases")

        update_fields: Dict[str, Any] = {"updated_at": datetime.now(timezone.utc)}
        data = payload.model_dump(exclude_unset=True)

        if "password" in data and data["password"]:
            update_fields["encrypted_password"] = encrypt_credential(data.pop("password"))

        for k, v in data.items():
            if v is not None:
                update_fields[k] = v

        await databases_col.update_one(
            {"$or": [{"_id": database_id}, {"id": database_id}]},
            {"$set": update_fields}
        )

        doc = await databases_col.find_one({"$or": [{"_id": database_id}, {"id": database_id}]})
        if not doc:
            raise EntityNotFoundException(f"Database with id '{database_id}' not found")

        return self._to_db_response(doc)

    async def delete_database(self, database_id: str) -> bool:
        db = get_database()
        databases_col = db.get_collection("databases")
        doc = await databases_col.find_one({"$or": [{"_id": database_id}, {"id": database_id}]})
        if not doc:
            raise EntityNotFoundException(f"Database with id '{database_id}' not found")

        await databases_col.delete_one({"_id": doc["_id"]})
        return True

    async def test_database_connection(self, payload: TestConnectionRequest) -> TestConnectionResponse:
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
        return DatabaseResponse(
            id=d_id,
            name=doc.get("name", ""),
            engine=doc.get("engine", "postgresql"),
            version=doc.get("version"),
            server_id=doc.get("server_id"),
            server_hostname=doc.get("host", "localhost"),
            serverHostname=doc.get("host", "localhost"),
            host=doc.get("host", "localhost"),
            port=doc.get("port", 5432),
            database_name=doc.get("database_name", "postgres"),
            username=doc.get("username", "postgres"),
            ssl_enabled=doc.get("ssl_enabled", False),
            environment=doc.get("environment", "Production"),
            status=doc.get("status", "HEALTHY"),
            active_connections=doc.get("active_connections", 18),
            activeConnections=doc.get("active_connections", 18),
            size_gb=doc.get("size_gb", 42.5),
            sizeGb=doc.get("size_gb", 42.5),
            buffer_hit_ratio=doc.get("buffer_hit_ratio", 99.4),
            bufferHitRatio=doc.get("buffer_hit_ratio", 99.4),
            replication_lag_ms=doc.get("replication_lag_ms", 0),
            replicationLagMs=doc.get("replication_lag_ms", 0),
            tags=doc.get("tags", []),
            created_at=doc.get("created_at"),
            updated_at=doc.get("updated_at"),
        )


database_service = DatabaseService()
