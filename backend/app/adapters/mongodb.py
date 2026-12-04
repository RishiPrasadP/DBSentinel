"""
MongoDB Target Database Adapter for DBSentinel.
Supports real AsyncMongoClient connection diagnostics, credential-scoped database discovery,
collection/schema/index introspection, paginated document exploration, and native change monitoring.
"""
import logging
import os
import re
import socket
import time
from typing import Any, Dict, List, Optional
from urllib.parse import quote_plus

from bson import ObjectId
from pymongo import AsyncMongoClient
from pymongo.errors import OperationFailure, PyMongoError, ServerSelectionTimeoutError

from backend.app.adapters.base import (
    BaseDatabaseAdapter,
    ConnectionStepResult,
    MetricsCollectionResult,
    PermissionAuditItem,
    TestConnectionResponse,
)
from backend.app.core.config import settings
from backend.app.core.exceptions import DBSentinelException, TargetConnectionException
from backend.app.services.connection_resolver import (
    classify_connection_error,
    infer_type_name,
    to_json_safe,
)

logger = logging.getLogger("dbsentinel.adapter.mongodb")

_SAFE_FIELD_RE = re.compile(r"^[A-Za-z0-9_.\-]+$")


def _validate_field_name(field: Optional[str]) -> Optional[str]:
    if field is None or field == "":
        return None
    cleaned = field.strip()
    if cleaned.startswith("$") or not _SAFE_FIELD_RE.match(cleaned):
        raise DBSentinelException(status_code=400, detail=f"Invalid field identifier '{field}'.")
    return cleaned


def _merge_field_stats(
    tree: Dict[str, Dict[str, Any]], doc: Dict[str, Any], prefix: str = "", depth: int = 0
) -> None:
    if depth > 6 or not isinstance(doc, dict):
        return
    for key, val in doc.items():
        key_str = str(key)
        path = f"{prefix}.{key_str}" if prefix else key_str
        entry = tree.setdefault(
            path,
            {
                "path": path,
                "name": key_str,
                "types": set(),
                "nullable": False,
                "occurrence_count": 0,
                "is_nested": False,
                "is_array": False,
                "array_element_types": set(),
                "children": {},
            },
        )
        entry["occurrence_count"] += 1
        t_name = infer_type_name(val)
        entry["types"].add(t_name)
        if val is None:
            entry["nullable"] = True
        elif isinstance(val, dict):
            entry["is_nested"] = True
            _merge_field_stats(entry["children"], val, prefix=path, depth=depth + 1)
        elif isinstance(val, list):
            entry["is_array"] = True
            for item in val[:25]:
                entry["array_element_types"].add(infer_type_name(item))
                if isinstance(item, dict):
                    entry["is_nested"] = True
                    _merge_field_stats(entry["children"], item, prefix=f"{path}[]", depth=depth + 1)


def _serialize_field_tree(tree: Dict[str, Dict[str, Any]], sample_count: int) -> List[Dict[str, Any]]:
    nodes: List[Dict[str, Any]] = []
    for path, info in tree.items():
        nodes.append(
            {
                "path": path,
                "name": info["name"],
                "types": sorted(info["types"]),
                "nullable": info["nullable"] or (info["occurrence_count"] < sample_count),
                "occurrence_count": info["occurrence_count"],
                "sample_count": sample_count,
                "is_nested": info["is_nested"],
                "is_array": info["is_array"],
                "array_element_types": sorted(info["array_element_types"]),
                "children": _serialize_field_tree(info["children"], sample_count),
            }
        )
    return nodes


class MongoTargetAdapter(BaseDatabaseAdapter):
    """Adapter for MongoDB standalone clusters and replica sets."""

    def _build_client(self, conn_cfg: Dict[str, Any]) -> AsyncMongoClient:
        timeout_ms = int((conn_cfg.get("timeout_seconds") or 5) * 1000)
        uri = conn_cfg.get("connection_uri")
        ca_file = (conn_cfg.get("ssl_ca_file") or settings.DB_SSL_CA_FILE or "").strip()
        has_ca = bool(ca_file and os.path.isfile(ca_file))

        if uri:
            uri_kwargs: Dict[str, Any] = {
                "serverSelectionTimeoutMS": timeout_ms,
                "connectTimeoutMS": timeout_ms,
                "socketTimeoutMS": max(timeout_ms, 8000),
            }
            if has_ca and (bool(conn_cfg.get("ssl_enabled", False)) or "tls=true" in uri.lower() or "ssl=true" in uri.lower() or uri.lower().startswith("mongodb+srv://")):
                uri_kwargs["tlsCAFile"] = ca_file
            return AsyncMongoClient(uri, **uri_kwargs)

        host = conn_cfg.get("host") or "localhost"
        port = int(conn_cfg.get("port") or 27017)
        username = (conn_cfg.get("username") or "").strip()
        password = conn_cfg.get("password")
        auth_source = conn_cfg.get("auth_source") or "admin"
        ssl_enabled = bool(conn_cfg.get("ssl_enabled", False))

        kwargs: Dict[str, Any] = {
            "host": host,
            "port": port,
            "serverSelectionTimeoutMS": timeout_ms,
            "connectTimeoutMS": timeout_ms,
            "socketTimeoutMS": max(timeout_ms, 8000),
        }
        if ssl_enabled:
            kwargs["tls"] = True
            if has_ca:
                kwargs["tlsCAFile"] = ca_file
        if username:
            kwargs["username"] = username
            if password is not None:
                kwargs["password"] = password
            kwargs["authSource"] = auth_source
        return AsyncMongoClient(**kwargs)

    async def test_connection(
        self,
        host: str,
        port: int,
        database: str,
        username: str,
        password: Optional[str] = None,
        ssl_enabled: bool = False,
        timeout_seconds: int = 5,
        **kwargs: Any,
    ) -> TestConnectionResponse:
        steps: List[ConnectionStepResult] = []
        overall_start = time.perf_counter()
        connection_uri = kwargs.get("connection_uri")
        auth_source = kwargs.get("auth_source") or "admin"

        # Step 1: DNS Resolution
        s1_start = time.perf_counter()
        try:
            resolved_ip = socket.gethostbyname(host)
            steps.append(
                ConnectionStepResult(
                    step_name="DNS Resolution",
                    status="success",
                    duration_ms=round((time.perf_counter() - s1_start) * 1000, 2),
                    details=f"Resolved '{host}' to {resolved_ip}",
                )
            )
        except Exception as e:
            steps.append(
                ConnectionStepResult(
                    step_name="DNS Resolution",
                    status="failed",
                    duration_ms=round((time.perf_counter() - s1_start) * 1000, 2),
                    details=f"Host resolution failed: {str(e)}",
                )
            )
            return TestConnectionResponse(
                success=False,
                summary=f"Failed to resolve MongoDB host '{host}'",
                total_duration_ms=round((time.perf_counter() - overall_start) * 1000, 2),
                steps=steps,
                permissions=[],
                warnings=["Verify hostname or DNS server configuration."],
            )

        # Step 2: TCP Reachability
        s2_start = time.perf_counter()
        if not str(connection_uri or "").startswith("mongodb+srv://"):
            sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            sock.settimeout(timeout_seconds)
            try:
                sock.connect((resolved_ip, port))
                sock.close()
                steps.append(
                    ConnectionStepResult(
                        step_name="TCP Socket Reachability",
                        status="success",
                        duration_ms=round((time.perf_counter() - s2_start) * 1000, 2),
                        details=f"TCP connection established to {host}:{port}",
                    )
                )
            except Exception as e:
                steps.append(
                    ConnectionStepResult(
                        step_name="TCP Socket Reachability",
                        status="failed",
                        duration_ms=round((time.perf_counter() - s2_start) * 1000, 2),
                        details=f"Connection to {host}:{port} failed: {str(e)}",
                    )
                )
                return TestConnectionResponse(
                    success=False,
                    summary=f"TCP connection failed to {host}:{port}",
                    total_duration_ms=round((time.perf_counter() - overall_start) * 1000, 2),
                    steps=steps,
                    permissions=[],
                    warnings=["Ensure mongod is running and listening on the configured port."],
                )
        else:
            steps.append(
                ConnectionStepResult(
                    step_name="SRV / Cluster Seed Discovery",
                    status="success",
                    duration_ms=round((time.perf_counter() - s2_start) * 1000, 2),
                    details="Using mongodb+srv cluster resolution",
                )
            )

        # Step 3: Live MongoDB Driver Handshake, Authentication, and Ping
        conn_cfg = {
            "host": host,
            "port": port,
            "database_name": database or "admin",
            "username": username,
            "password": password,
            "ssl_enabled": ssl_enabled,
            "auth_source": auth_source,
            "timeout_seconds": timeout_seconds,
            "connection_uri": connection_uri,
        }
        client = self._build_client(conn_cfg)
        s3_start = time.perf_counter()
        server_version = None
        permissions: List[PermissionAuditItem] = []
        warnings: List[str] = []

        try:
            target_db = client[database or "admin"]
            await target_db.command("ping")
            steps.append(
                ConnectionStepResult(
                    step_name="MongoDB Authentication & Ping",
                    status="success",
                    duration_ms=round((time.perf_counter() - s3_start) * 1000, 2),
                    details=f"ping succeeded on database '{database or 'admin'}'",
                )
            )

            s4_start = time.perf_counter()
            try:
                build_info = await client.admin.command("buildInfo")
                hello_info = await client.admin.command("hello")
                rs_name = hello_info.get("setName")
                server_version = f"MongoDB {build_info.get('version', 'unknown')}" + (
                    f" (ReplicaSet: {rs_name})" if rs_name else " (Standalone)"
                )
            except PyMongoError:
                server_version = "MongoDB (buildInfo restricted)"

            # Permission Audit
            can_list_dbs = False
            try:
                await client.admin.command({"listDatabases": 1, "authorizedDatabases": True, "nameOnly": True})
                can_list_dbs = True
            except PyMongoError:
                warnings.append("Account lacks cluster listDatabases privilege; discovery will inspect explicitly granted databases.")

            can_read_target = False
            try:
                await target_db.list_collection_names()
                can_read_target = True
            except PyMongoError:
                warnings.append(f"Limited listCollections access on '{database or 'admin'}'.")

            permissions = [
                PermissionAuditItem(
                    permission="listDatabases (authorized)",
                    granted=can_list_dbs,
                    description="Discovers databases accessible to the authenticated principal.",
                    required_for="Automatic database discovery",
                ),
                PermissionAuditItem(
                    permission=f"listCollections ({database or 'admin'})",
                    granted=can_read_target,
                    description="Lists collections, indexes, and schemas in target database.",
                    required_for="Interactive schema and collection explorer",
                ),
            ]
            steps.append(
                ConnectionStepResult(
                    step_name="Catalog & Permission Inspection",
                    status="success",
                    duration_ms=round((time.perf_counter() - s4_start) * 1000, 2),
                    details=f"Verified privileges for '{username or 'anonymous'}'",
                )
            )

            return TestConnectionResponse(
                success=True,
                summary=f"Successfully connected to {server_version} on {host}:{port}",
                server_version=server_version,
                latency_ms=round(steps[1].duration_ms, 2),
                total_duration_ms=round((time.perf_counter() - overall_start) * 1000, 2),
                steps=steps,
                permissions=permissions,
                warnings=warnings,
            )
        except Exception as exc:
            status_code, clean_msg = classify_connection_error(exc)
            steps.append(
                ConnectionStepResult(
                    step_name="MongoDB Authentication & Ping",
                    status="failed",
                    duration_ms=round((time.perf_counter() - s3_start) * 1000, 2),
                    details=clean_msg,
                )
            )
            return TestConnectionResponse(
                success=False,
                summary=clean_msg,
                total_duration_ms=round((time.perf_counter() - overall_start) * 1000, 2),
                steps=steps,
                permissions=[],
                warnings=[f"Diagnostic status: {status_code}"],
                error=clean_msg,
            )
        finally:
            await client.close()

    async def discover_databases(self, conn_cfg: Dict[str, Any]) -> Dict[str, Any]:
        client = self._build_client(conn_cfg)
        warnings: List[str] = []
        databases: List[Dict[str, Any]] = []
        server_version: Optional[str] = None

        try:
            await client.admin.command("ping")
            try:
                binfo = await client.admin.command("buildInfo")
                hello = await client.admin.command("hello")
                rs = hello.get("setName")
                server_version = f"MongoDB {binfo.get('version', 'unknown')}" + (
                    f" (ReplicaSet: {rs})" if rs else " (Standalone)"
                )
            except PyMongoError:
                server_version = "MongoDB"

            raw_dbs: List[Dict[str, Any]] = []
            try:
                res = await client.admin.command({"listDatabases": 1, "authorizedDatabases": True})
                raw_dbs = res.get("databases", [])
            except OperationFailure:
                warnings.append(
                    "Cluster-wide listDatabases is restricted for this user; inspecting granted databases only."
                )
                candidate_names = set()
                if conn_cfg.get("database_name"):
                    candidate_names.add(conn_cfg["database_name"])
                try:
                    cstatus = await client.admin.command({"connectionStatus": 1})
                    for role_doc in cstatus.get("authInfo", {}).get("authenticatedUserRoles", []):
                        if role_doc.get("db"):
                            candidate_names.add(role_doc["db"])
                except PyMongoError:
                    pass
                for name in sorted(candidate_names):
                    raw_dbs.append({"name": name, "sizeOnDisk": None, "empty": None})

            for item in raw_dbs:
                db_name = item.get("name")
                if not db_name:
                    continue
                target_db = client[db_name]
                accessible = True
                access_note = None
                col_count: Optional[int] = None
                try:
                    cols = await target_db.list_collection_names()
                    col_count = len([c for c in cols if not c.startswith("system.")])
                except OperationFailure as op_err:
                    accessible = False
                    access_note = f"Restricted: {op_err.details.get('errmsg', 'unauthorized') if isinstance(op_err.details, dict) else str(op_err)}"
                except PyMongoError:
                    accessible = False
                    access_note = "Collection listing restricted"

                databases.append(
                    {
                        "name": db_name,
                        "engine": "mongodb",
                        "accessible": accessible,
                        "size_bytes": int(item["sizeOnDisk"]) if item.get("sizeOnDisk") is not None else None,
                        "object_count": col_count,
                        "schemas": [],
                        "is_empty": item.get("empty"),
                        "access_note": access_note,
                    }
                )

            return {
                "connection_status": "connected",
                "status_message": f"Connected cleanly ({len(databases)} accessible databases discovered).",
                "server_version": server_version,
                "warnings": warnings,
                "databases": databases,
            }
        finally:
            await client.close()

    async def get_database_overview(self, conn_cfg: Dict[str, Any], database_name: str) -> Dict[str, Any]:
        client = self._build_client(conn_cfg)
        warnings: List[str] = []
        try:
            target_db = client[database_name]
            cols = await target_db.list_collection_names()
            visible_cols = [c for c in cols if not c.startswith("system.")]

            total_size = 0
            index_count = 0
            approx_records = 0
            try:
                stats = await target_db.command({"dbStats": 1})
                total_size = int(stats.get("dataSize") or 0)
                index_count = int(stats.get("indexes") or 0)
                approx_records = int(stats.get("objects") or 0)
            except PyMongoError as exc:
                warnings.append(f"dbStats unavailable: {exc}")

            native_caps: Dict[str, Any] = {"replica_set": False, "change_streams": False, "profiling_level": None}
            server_version = None
            try:
                binfo = await client.admin.command("buildInfo")
                server_version = f"MongoDB {binfo.get('version', 'unknown')}"
                hello = await client.admin.command("hello")
                rs_name = hello.get("setName")
                native_caps["replica_set"] = bool(rs_name)
                native_caps["set_name"] = rs_name
                native_caps["change_streams"] = bool(rs_name)
            except PyMongoError:
                pass
            try:
                prof = await target_db.command({"profile": -1})
                native_caps["profiling_level"] = prof.get("was")
            except PyMongoError:
                pass

            return {
                "database_name": database_name,
                "engine": "mongodb",
                "server_version": server_version,
                "schemas": [],
                "object_count": len(visible_cols),
                "table_count": 0,
                "view_count": 0,
                "collection_count": len(visible_cols),
                "total_size_bytes": total_size,
                "index_count": index_count,
                "approx_records": approx_records,
                "warnings": warnings,
                "native_capabilities": native_caps,
            }
        finally:
            await client.close()

    async def list_objects(
        self, conn_cfg: Dict[str, Any], database_name: str, schema_name: Optional[str] = None
    ) -> Dict[str, Any]:
        client = self._build_client(conn_cfg)
        warnings: List[str] = []
        objects: List[Dict[str, Any]] = []
        try:
            target_db = client[database_name]
            try:
                col_infos = await target_db.list_collections()
                raw_items = await col_infos.to_list(length=1000)
            except PyMongoError:
                names = await target_db.list_collection_names()
                raw_items = [{"name": n, "type": "collection", "options": {}} for n in names]

            for item in raw_items:
                cname = item.get("name", "")
                if not cname or cname.startswith("system."):
                    continue
                ctype = item.get("type", "collection")
                options = item.get("options") or {}
                if options.get("capped"):
                    ctype = "capped_collection"
                has_val = bool(options.get("validator"))
                approx_rows: Optional[int] = None
                size_bytes: Optional[int] = None
                storage_size: Optional[int] = None
                idx_count: Optional[int] = None

                if item.get("type") != "view":
                    try:
                        cstats = await target_db.command({"collStats": cname})
                        approx_rows = int(cstats.get("count") or 0)
                        size_bytes = int(cstats.get("size") or 0)
                        storage_size = int(cstats.get("storageSize") or 0)
                        idx_count = int(cstats.get("nindexes") or 0)
                    except PyMongoError:
                        try:
                            approx_rows = await target_db[cname].estimated_document_count()
                        except PyMongoError:
                            pass

                objects.append(
                    {
                        "name": cname,
                        "schema_name": None,
                        "object_type": ctype,
                        "approx_rows": approx_rows,
                        "size_bytes": size_bytes,
                        "storage_size_bytes": storage_size,
                        "index_count": idx_count,
                        "has_validation_rules": has_val,
                    }
                )

            objects.sort(key=lambda x: x["name"].lower())
            return {
                "database_name": database_name,
                "engine": "mongodb",
                "schemas": [],
                "objects": objects,
                "warnings": warnings,
            }
        finally:
            await client.close()

    async def list_indexes(
        self,
        conn_cfg: Dict[str, Any],
        database_name: str,
        object_name: str,
        schema_name: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        client = self._build_client(conn_cfg)
        try:
            target_db = client[database_name]
            col = target_db[object_name]
            idx_sizes: Dict[str, int] = {}
            try:
                cstats = await target_db.command({"collStats": object_name})
                idx_sizes = {k: int(v) for k, v in (cstats.get("indexSizes") or {}).items()}
            except PyMongoError:
                pass

            indexes: List[Dict[str, Any]] = []
            info = await col.index_information()
            for idx_name, spec in info.items():
                key_pairs = spec.get("key", [])
                key_dict = {str(k): v for k, v in key_pairs}
                indexes.append(
                    {
                        "name": idx_name,
                        "columns": [str(k) for k, _ in key_pairs],
                        "key_spec": to_json_safe(key_dict),
                        "is_unique": bool(spec.get("unique", False) or idx_name == "_id_"),
                        "is_primary": idx_name == "_id_",
                        "is_sparse": bool(spec.get("sparse", False)),
                        "index_type": "text"
                        if any(v == "text" for _, v in key_pairs)
                        else "2dsphere"
                        if any(v == "2dsphere" for _, v in key_pairs)
                        else "btree",
                        "size_bytes": idx_sizes.get(idx_name),
                        "partial_filter": to_json_safe(spec.get("partialFilterExpression")),
                    }
                )
            return indexes
        finally:
            await client.close()

    async def introspect_schema(
        self,
        conn_cfg: Dict[str, Any],
        database_name: str,
        object_name: str,
        schema_name: Optional[str] = None,
        sample_size: int = 100,
    ) -> Dict[str, Any]:
        client = self._build_client(conn_cfg)
        warnings: List[str] = []
        capped_sample = max(1, min(int(sample_size or 100), 200))
        try:
            target_db = client[database_name]
            col = target_db[object_name]

            # Validation rules & collection metadata
            validation_rules: Optional[Dict[str, Any]] = None
            object_type = "collection"
            try:
                col_cursor = await target_db.list_collections(filter={"name": object_name})
                col_meta = await col_cursor.to_list(length=1)
                if col_meta:
                    object_type = col_meta[0].get("type", "collection")
                    opts = col_meta[0].get("options") or {}
                    if opts.get("validator"):
                        validation_rules = to_json_safe(
                            {
                                "validator": opts.get("validator"),
                                "validationLevel": opts.get("validationLevel", "strict"),
                                "validationAction": opts.get("validationAction", "error"),
                            }
                        )
            except PyMongoError as exc:
                warnings.append(f"Validation metadata unavailable: {exc}")

            # Collection stats
            stats: Dict[str, Any] = {}
            approx_count: Optional[int] = None
            try:
                cstats = await target_db.command({"collStats": object_name})
                approx_count = int(cstats.get("count") or 0)
                stats = {
                    "count": approx_count,
                    "size_bytes": int(cstats.get("size") or 0),
                    "storage_size_bytes": int(cstats.get("storageSize") or 0),
                    "avg_obj_size_bytes": int(cstats.get("avgObjSize") or 0),
                    "total_index_size_bytes": int(cstats.get("totalIndexSize") or 0),
                    "nindexes": int(cstats.get("nindexes") or 0),
                    "capped": bool(cstats.get("capped", False)),
                }
            except PyMongoError:
                try:
                    approx_count = await col.estimated_document_count()
                    stats = {"count": approx_count}
                except PyMongoError:
                    pass

            # Sample documents for dynamic schema inference
            tree: Dict[str, Dict[str, Any]] = {}
            sampled_docs: List[Dict[str, Any]] = []
            try:
                sampled_docs = await col.find({}).limit(capped_sample).max_time_ms(5000).to_list(length=capped_sample)
                for doc in sampled_docs:
                    _merge_field_stats(tree, doc)
            except PyMongoError as exc:
                warnings.append(f"Document sampling limited: {exc}")

            fields = _serialize_field_tree(tree, len(sampled_docs))

            # Indexes
            indexes: List[Dict[str, Any]] = []
            try:
                info = await col.index_information()
                idx_sizes = {}
                if "total_index_size_bytes" in stats:
                    try:
                        cs = await target_db.command({"collStats": object_name})
                        idx_sizes = {k: int(v) for k, v in (cs.get("indexSizes") or {}).items()}
                    except PyMongoError:
                        pass
                for idx_name, spec in info.items():
                    key_pairs = spec.get("key", [])
                    indexes.append(
                        {
                            "name": idx_name,
                            "columns": [str(k) for k, _ in key_pairs],
                            "key_spec": to_json_safe({str(k): v for k, v in key_pairs}),
                            "is_unique": bool(spec.get("unique", False) or idx_name == "_id_"),
                            "is_primary": idx_name == "_id_",
                            "is_sparse": bool(spec.get("sparse", False)),
                            "index_type": "btree",
                            "size_bytes": idx_sizes.get(idx_name),
                            "partial_filter": to_json_safe(spec.get("partialFilterExpression")),
                        }
                    )
            except PyMongoError as exc:
                warnings.append(f"Index inspection restricted: {exc}")

            return {
                "database_name": database_name,
                "schema_name": None,
                "object_name": object_name,
                "object_type": object_type,
                "engine": "mongodb",
                "read_only": True,
                "approx_count": approx_count,
                "stats": stats,
                "columns": [],
                "fields": fields,
                "sampled_documents": len(sampled_docs),
                "validation_rules": validation_rules,
                "primary_keys": ["_id"],
                "foreign_keys": [],
                "constraints": [],
                "indexes": indexes,
                "warnings": warnings,
            }
        finally:
            await client.close()

    async def fetch_records(
        self,
        conn_cfg: Dict[str, Any],
        database_name: str,
        object_name: str,
        schema_name: Optional[str] = None,
        page: int = 1,
        page_size: int = 25,
        search: Optional[str] = None,
        sort_by: Optional[str] = None,
        sort_dir: str = "asc",
        filter_field: Optional[str] = None,
        filter_value: Optional[str] = None,
    ) -> Dict[str, Any]:
        client = self._build_client(conn_cfg)
        safe_page = max(1, int(page))
        safe_size = max(1, min(int(page_size), 100))
        skip = (safe_page - 1) * safe_size
        warnings: List[str] = []

        valid_sort = _validate_field_name(sort_by)
        valid_filter_field = _validate_field_name(filter_field)

        try:
            target_db = client[database_name]
            col = target_db[object_name]

            clauses: List[Dict[str, Any]] = []
            if valid_filter_field and filter_value is not None and filter_value != "":
                val_str = filter_value.strip()
                or_matches: List[Any] = [
                    {valid_filter_field: val_str},
                    {valid_filter_field: {"$regex": re.escape(val_str), "$options": "i"}},
                ]
                if valid_filter_field == "_id" and ObjectId.is_valid(val_str):
                    or_matches.append({"_id": ObjectId(val_str)})
                if val_str.isdigit():
                    or_matches.append({valid_filter_field: int(val_str)})
                elif val_str.lower() in ("true", "false"):
                    or_matches.append({valid_filter_field: val_str.lower() == "true"})
                clauses.append({"$or": or_matches})

            if search and search.strip():
                q = search.strip()
                sample_one = await col.find_one({}, max_time_ms=3000)
                search_ors: List[Dict[str, Any]] = []
                if ObjectId.is_valid(q):
                    search_ors.append({"_id": ObjectId(q)})
                search_ors.append({"_id": q})
                if sample_one:
                    for k, v in sample_one.items():
                        ks = str(k)
                        if ks == "_id" or ks.startswith("$"):
                            continue
                        if isinstance(v, str):
                            search_ors.append({ks: {"$regex": re.escape(q), "$options": "i"}})
                clauses.append({"$or": search_ors})

            query: Dict[str, Any] = {"$and": clauses} if len(clauses) > 1 else (clauses[0] if clauses else {})

            cursor = col.find(query).max_time_ms(5000)
            direction = -1 if str(sort_dir).lower() == "desc" else 1
            if valid_sort:
                cursor = cursor.sort(valid_sort, direction)
            else:
                cursor = cursor.sort("_id", -1)

            raw_docs = await cursor.skip(skip).limit(safe_size + 1).to_list(length=safe_size + 1)
            has_next = len(raw_docs) > safe_size
            page_docs = raw_docs[:safe_size]

            total_count: Optional[int] = None
            is_approx = False
            if not query:
                try:
                    total_count = await col.estimated_document_count()
                    is_approx = True
                except PyMongoError:
                    pass
            else:
                try:
                    total_count = await col.count_documents(query, maxTimeMS=3000)
                except PyMongoError:
                    pass

            records = [to_json_safe(doc) for doc in page_docs]
            columns: List[str] = []
            seen = set()
            for r in records:
                if isinstance(r, dict):
                    for k in r.keys():
                        if k not in seen:
                            seen.add(k)
                            columns.append(k)

            return {
                "database_name": database_name,
                "schema_name": None,
                "object_name": object_name,
                "engine": "mongodb",
                "page": safe_page,
                "page_size": safe_size,
                "total_count": total_count,
                "is_approximate_total": is_approx,
                "has_next": has_next,
                "primary_key_fields": ["_id"],
                "columns": columns,
                "records": records,
                "warnings": warnings,
            }
        finally:
            await client.close()

    async def fetch_record_detail(
        self,
        conn_cfg: Dict[str, Any],
        database_name: str,
        object_name: str,
        record_id: str,
        schema_name: Optional[str] = None,
        pk_column: Optional[str] = None,
    ) -> Dict[str, Any]:
        client = self._build_client(conn_cfg)
        try:
            col = client[database_name][object_name]
            doc = None
            if ObjectId.is_valid(record_id):
                doc = await col.find_one({"_id": ObjectId(record_id)}, max_time_ms=3000)
            if doc is None:
                doc = await col.find_one({"_id": record_id}, max_time_ms=3000)
            if doc is None and record_id.isdigit():
                doc = await col.find_one({"_id": int(record_id)}, max_time_ms=3000)

            if doc is None:
                return {
                    "database_name": database_name,
                    "schema_name": None,
                    "object_name": object_name,
                    "engine": "mongodb",
                    "record_id": record_id,
                    "found": False,
                    "record": None,
                    "field_types": {},
                }

            field_types = {str(k): infer_type_name(v) for k, v in doc.items()}
            return {
                "database_name": database_name,
                "schema_name": None,
                "object_name": object_name,
                "engine": "mongodb",
                "record_id": str(doc.get("_id", record_id)),
                "found": True,
                "record": to_json_safe(doc),
                "field_types": field_types,
            }
        finally:
            await client.close()

    async def collect_change_events(
        self,
        conn_cfg: Dict[str, Any],
        database_name: Optional[str] = None,
        limit: int = 50,
    ) -> Dict[str, Any]:
        client = self._build_client(conn_cfg)
        mechanisms: List[Dict[str, Any]] = []
        events: List[Dict[str, Any]] = []
        warnings: List[str] = []
        max_events = max(1, min(int(limit or 50), 200))

        try:
            hello = await client.admin.command("hello")
            is_rs = bool(hello.get("setName"))
            mechanisms.append(
                {
                    "name": "MongoDB Oplog / Change Streams",
                    "enabled": is_rs,
                    "details": (
                        f"ReplicaSet '{hello.get('setName')}' detected; native oplog/change stream capture is supported."
                        if is_rs
                        else "Deployment is standalone; MongoDB Change Streams & oplog require a Replica Set."
                    ),
                }
            )

            # Check replica set oplog if available and readable
            if is_rs:
                try:
                    oplog = client["local"]["oplog.rs"]
                    op_filter: Dict[str, Any] = {"op": {"$in": ["i", "u", "d", "c"]}}
                    if database_name:
                        op_filter["ns"] = {"$regex": f"^{re.escape(database_name)}\\."}
                    else:
                        op_filter["ns"] = {"$not": {"$regex": "^(local|admin|config)\\."}}
                    docs = await oplog.find(op_filter).sort("$natural", -1).limit(max_events).max_time_ms(4000).to_list(length=max_events)
                    op_map = {"i": "INSERT", "u": "UPDATE", "d": "DELETE", "c": "DDL_COMMAND"}
                    for idx, d in enumerate(docs):
                        ns = d.get("ns", "")
                        db_part, obj_part = ns.split(".", 1) if "." in ns else (ns, None)
                        o_doc = d.get("o") or {}
                        op_code = d.get("op", "")
                        op_type = op_map.get(op_code, "CHANGE")
                        if op_code == "c":
                            if "create" in o_doc:
                                op_type = "OBJECT_CREATE"
                                obj_part = str(o_doc.get("create"))
                            elif "drop" in o_doc:
                                op_type = "OBJECT_DROP"
                                obj_part = str(o_doc.get("drop"))
                            elif "dropDatabase" in o_doc:
                                op_type = "DATABASE_DROP"
                            elif "createIndexes" in o_doc:
                                op_type = "INDEX_CREATE"
                                obj_part = str(o_doc.get("createIndexes"))
                            elif "dropIndexes" in o_doc:
                                op_type = "INDEX_DROP"
                                obj_part = str(o_doc.get("dropIndexes"))
                        rec_id = None
                        if isinstance(d.get("o2"), dict) and "_id" in d["o2"]:
                            rec_id = str(d["o2"]["_id"])
                        elif isinstance(o_doc, dict) and "_id" in o_doc:
                            rec_id = str(o_doc["_id"])

                        ts_val = d.get("wall") or (d.get("ts").as_datetime() if hasattr(d.get("ts"), "as_datetime") else None)
                        events.append(
                            {
                                "id": f"oplog-{idx}-{rec_id or ns}",
                                "operation_type": op_type,
                                "database_name": db_part or None,
                                "object_name": obj_part,
                                "record_id": rec_id,
                                "timestamp": to_json_safe(ts_val),
                                "executing_user": None,
                                "before_value": None,
                                "after_value": to_json_safe(o_doc) if op_code in ("i", "u", "c") else None,
                                "detection_source": "native_oplog",
                                "confidence": "observed_native",
                                "details": {"ns": ns, "op": op_code},
                            }
                        )
                except OperationFailure:
                    warnings.append("Account lacks read access on local.oplog.rs for historical oplog inspection.")
                except PyMongoError as exc:
                    warnings.append(f"Oplog query unavailable: {exc}")

            # Check database profiler on target database (if specified or default)
            prof_db_name = database_name or conn_cfg.get("database_name")
            if prof_db_name and prof_db_name not in ("local", "config"):
                try:
                    prof_db = client[prof_db_name]
                    prof_status = await prof_db.command({"profile": -1})
                    level = int(prof_status.get("was", 0))
                    mechanisms.append(
                        {
                            "name": f"Database Profiler ({prof_db_name})",
                            "enabled": level > 0,
                            "details": (
                                f"Profiling level {level} is active on '{prof_db_name}'."
                                if level > 0
                                else f"Profiling level is 0 (disabled) on '{prof_db_name}'; enable level 1/2 to record live write/DDL profiles."
                            ),
                        }
                    )
                    if level > 0:
                        pdocs = (
                            await prof_db["system.profile"]
                            .find({"op": {"$in": ["insert", "update", "remove", "command"]}})
                            .sort("ts", -1)
                            .limit(max_events)
                            .max_time_ms(3000)
                            .to_list(length=max_events)
                        )
                        for idx, pd in enumerate(pdocs):
                            op_raw = pd.get("op", "").upper()
                            cmd = pd.get("command") or {}
                            if op_raw == "COMMAND" and not any(
                                k in cmd for k in ("create", "drop", "createIndexes", "dropIndexes", "collMod", "dropDatabase")
                            ):
                                continue
                            ns = pd.get("ns", "")
                            db_p, obj_p = ns.split(".", 1) if "." in ns else (prof_db_name, ns)
                            events.append(
                                {
                                    "id": f"profile-{idx}-{ns}",
                                    "operation_type": "DELETE" if op_raw == "REMOVE" else op_raw,
                                    "database_name": db_p,
                                    "object_name": obj_p,
                                    "record_id": None,
                                    "timestamp": to_json_safe(pd.get("ts")),
                                    "executing_user": pd.get("user"),
                                    "before_value": None,
                                    "after_value": to_json_safe(cmd) if cmd else None,
                                    "detection_source": "native_profiler",
                                    "confidence": "observed_native",
                                    "details": {"millis": pd.get("millis"), "client": pd.get("client")},
                                }
                            )
                except PyMongoError:
                    pass

            monitoring_enabled = any(m.get("enabled") for m in mechanisms)
            return {
                "monitoring_enabled": monitoring_enabled,
                "native_mechanisms": mechanisms,
                "events": events,
                "warnings": warnings,
            }
        finally:
            await client.close()

    async def collect_metrics(
        self,
        host: str,
        port: int,
        database: str,
        username: str,
        password: Optional[str] = None,
        **kwargs: Any,
    ) -> MetricsCollectionResult:
        raise TargetConnectionException(
            "Direct MongoDB metrics collection requires a registered collector or active session.",
            target=f"{host}:{port}/{database}",
        )

    async def inspect_users(
        self,
        host: str,
        port: int,
        database: str,
        username: str,
        password: Optional[str] = None,
        **kwargs: Any,
    ) -> List[Dict[str, Any]]:
        return []

    async def inspect_sessions(
        self,
        host: str,
        port: int,
        database: str,
        username: str,
        password: Optional[str] = None,
        **kwargs: Any,
    ) -> List[Dict[str, Any]]:
        return []

    async def evaluate_security(
        self,
        host: str,
        port: int,
        database: str,
        username: str,
        password: Optional[str] = None,
        **kwargs: Any,
    ) -> List[Dict[str, Any]]:
        return []
