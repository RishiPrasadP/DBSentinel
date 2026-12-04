"""
Database Discovery Service for DBSentinel.
Connects using decrypted credentials scoped to owner_id, discovers databases accessible
to the connected account, caches safe discovery metadata, and surfaces auth/permission/timeout errors gracefully.
"""
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List

from backend.app.db.mongo import get_database
from backend.app.schemas.explorer import (
    DatabaseDiscoveryResponse,
    DiscoveredDatabaseItem,
    ExplorerConnectionSummary,
)
from backend.app.services.connection_resolver import (
    classify_connection_error,
    resolve_connection_config,
)
from backend.app.services.database_service import database_service

logger = logging.getLogger("dbsentinel.discovery")


class DiscoveryService:
    async def list_explorer_connections(self, owner_id: str) -> List[ExplorerConnectionSummary]:
        """List configured database connections for the authenticated user with cached discovery counts."""
        db = get_database()
        dbs_col = db.get_collection("databases")
        disc_col = db.get_collection("discovered_databases")

        docs = await dbs_col.find({"owner_id": owner_id}).to_list(length=500)
        disc_docs = await disc_col.find({"owner_id": owner_id}).to_list(length=500)
        disc_map = {d.get("connection_id"): d for d in disc_docs}

        results: List[ExplorerConnectionSummary] = []
        for doc in docs:
            cid = str(doc.get("id") or doc.get("_id"))
            cached = disc_map.get(cid) or {}
            results.append(
                ExplorerConnectionSummary(
                    id=cid,
                    name=doc.get("display_name") or doc.get("name") or doc.get("database_name") or "",
                    engine=doc.get("engine", "postgresql"),
                    version=doc.get("version"),
                    host=doc.get("host", "localhost"),
                    port=int(doc.get("port") or 5432),
                    database_name=doc.get("database_name", ""),
                    username=doc.get("username", ""),
                    ssl_enabled=bool(doc.get("ssl_enabled", False)),
                    has_connection_uri=bool(doc.get("has_connection_uri") or doc.get("encrypted_connection_uri")),
                    environment=doc.get("environment", "Production"),
                    status=doc.get("status", "PENDING"),
                    health=doc.get("health", "pending"),
                    status_message=doc.get("status_message"),
                    discovered_count=len(cached.get("databases", [])),
                    last_discovered_at=cached.get("discovered_at"),
                )
            )
        return results

    async def discover_databases(
        self, connection_id: str, owner_id: str, refresh: bool = False
    ) -> DatabaseDiscoveryResponse:
        """
        Discover all databases accessible to the authenticated database account.
        Returns cached metadata unless refresh=True or no discovery snapshot exists yet.
        """
        conn_cfg = await resolve_connection_config(connection_id, owner_id)
        db = get_database()
        disc_col = db.get_collection("discovered_databases")
        dbs_col = db.get_collection("databases")

        if not refresh:
            cached = await disc_col.find_one(
                {"owner_id": owner_id, "connection_id": connection_id}
            )
            if cached and cached.get("connection_status") == "connected":
                return DatabaseDiscoveryResponse(
                    connection_id=connection_id,
                    connection_name=conn_cfg["connection_name"],
                    engine=conn_cfg["engine"],
                    server_version=cached.get("server_version"),
                    host=conn_cfg["host"],
                    port=conn_cfg["port"],
                    connection_status=cached.get("connection_status", "connected"),
                    status_message=cached.get("status_message", "Loaded cached discovery state."),
                    accessible_only=True,
                    discovered_at=cached.get("discovered_at"),
                    warnings=cached.get("warnings", []),
                    databases=[DiscoveredDatabaseItem(**item) for item in cached.get("databases", [])],
                )

        adapter = database_service.get_adapter(conn_cfg["engine"])
        now = datetime.now(timezone.utc)

        try:
            raw = await adapter.discover_databases(conn_cfg)
            discovered_items = [DiscoveredDatabaseItem(**d) for d in raw.get("databases", [])]
            server_version = raw.get("server_version")
            conn_status = raw.get("connection_status", "connected")
            status_msg = raw.get("status_message", "Connected")
            warnings = raw.get("warnings", [])

            # Persist discovery metadata & update connection health safely (never storing secrets)
            await disc_col.update_one(
                {"owner_id": owner_id, "connection_id": connection_id},
                {
                    "$set": {
                        "owner_id": owner_id,
                        "connection_id": connection_id,
                        "engine": conn_cfg["engine"],
                        "server_version": server_version,
                        "connection_status": conn_status,
                        "status_message": status_msg,
                        "warnings": warnings,
                        "databases": [item.model_dump() for item in discovered_items],
                        "discovered_at": now,
                    }
                },
                upsert=True,
            )

            update_doc: Dict[str, Any] = {
                "status": "HEALTHY",
                "health": "healthy",
                "monitoring_status": "ACTIVE",
                "is_stale": False,
                "status_message": status_msg,
                "last_collected_at": now,
                "updated_at": now,
            }
            if server_version:
                update_doc["version"] = server_version
            await dbs_col.update_one({"_id": connection_id, "owner_id": owner_id}, {"$set": update_doc})

            return DatabaseDiscoveryResponse(
                connection_id=connection_id,
                connection_name=conn_cfg["connection_name"],
                engine=conn_cfg["engine"],
                server_version=server_version,
                host=conn_cfg["host"],
                port=conn_cfg["port"],
                connection_status=conn_status,
                status_message=status_msg,
                accessible_only=True,
                discovered_at=now,
                warnings=warnings,
                databases=discovered_items,
            )

        except NotImplementedError as exc:
            return DatabaseDiscoveryResponse(
                connection_id=connection_id,
                connection_name=conn_cfg["connection_name"],
                engine=conn_cfg["engine"],
                host=conn_cfg["host"],
                port=conn_cfg["port"],
                connection_status="unsupported",
                status_message=str(exc),
                accessible_only=True,
                discovered_at=now,
                warnings=[str(exc)],
                databases=[],
            )
        except Exception as exc:
            err_status, clean_msg = classify_connection_error(exc)
            logger.warning(
                "Database discovery failed connection_id=%s engine=%s status=%s: %s",
                connection_id,
                conn_cfg["engine"],
                err_status,
                clean_msg,
            )
            health = "warning" if err_status == "permission_restricted" else "offline"
            db_status = "DEGRADED" if err_status == "permission_restricted" else "DISCONNECTED"
            await dbs_col.update_one(
                {"_id": connection_id, "owner_id": owner_id},
                {
                    "$set": {
                        "status": db_status,
                        "health": health,
                        "status_message": clean_msg,
                        "updated_at": now,
                    }
                },
            )
            return DatabaseDiscoveryResponse(
                connection_id=connection_id,
                connection_name=conn_cfg["connection_name"],
                engine=conn_cfg["engine"],
                host=conn_cfg["host"],
                port=conn_cfg["port"],
                connection_status=err_status,
                status_message=clean_msg,
                accessible_only=True,
                discovered_at=now,
                warnings=[clean_msg],
                databases=[],
            )


discovery_service = DiscoveryService()
