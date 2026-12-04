"""
PostgreSQL Target Database Adapter for DBSentinel.
Uses psycopg AsyncConnection with session read-only enforcement for live connection testing,
database discovery, schema/constraint/FK/index introspection, paginated row inspection,
and native telemetry / capability auditing.
"""
import logging
import os
import socket
import time
from typing import Any, Dict, List, Optional, Tuple

import psycopg
from psycopg import sql
from psycopg.rows import dict_row

from backend.app.adapters.base import (
    BaseDatabaseAdapter,
    ConnectionStepResult,
    MetricsCollectionResult,
    PermissionAuditItem,
    TestConnectionResponse,
)
from backend.app.core.config import settings
from backend.app.core.exceptions import DBSentinelException, TargetConnectionException
from backend.app.services.connection_resolver import classify_connection_error, to_json_safe

logger = logging.getLogger("dbsentinel.adapter.postgresql")


class PostgreSQLAdapter(BaseDatabaseAdapter):
    """Adapter for PostgreSQL 12 through 17."""

    async def _connect(self, conn_cfg: Dict[str, Any], database_override: Optional[str] = None) -> psycopg.AsyncConnection:
        host = conn_cfg.get("host") or "localhost"
        port = int(conn_cfg.get("port") or 5432)
        dbname = database_override or conn_cfg.get("database_name") or "postgres"
        username = conn_cfg.get("username") or "postgres"
        password = conn_cfg.get("password") or ""
        timeout = int(conn_cfg.get("timeout_seconds") or 5)
        ssl_enabled = bool(conn_cfg.get("ssl_enabled", False))
        ca_file = (conn_cfg.get("ssl_ca_file") or settings.DB_SSL_CA_FILE or "").strip()
        has_ca = bool(ca_file and os.path.isfile(ca_file))
        default_ssl_mode = "verify-full" if has_ca else "require"
        ssl_mode = conn_cfg.get("ssl_mode") or (default_ssl_mode if ssl_enabled else "prefer")
        if ssl_enabled and ssl_mode in ("disable", "allow", "prefer"):
            ssl_mode = default_ssl_mode

        connect_kwargs: Dict[str, Any] = {
            "host": host,
            "port": port,
            "dbname": dbname,
            "user": username,
            "password": password,
            "sslmode": ssl_mode if ssl_enabled else "prefer",
            "connect_timeout": timeout,
            "options": "-c default_transaction_read_only=on -c statement_timeout=5000",
            "row_factory": dict_row,
            "autocommit": True,
        }
        if ssl_enabled and has_ca:
            connect_kwargs["sslrootcert"] = ca_file

        return await psycopg.AsyncConnection.connect(**connect_kwargs)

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
                summary=f"Failed to resolve host '{host}'",
                total_duration_ms=round((time.perf_counter() - overall_start) * 1000, 2),
                steps=steps,
                permissions=[],
                warnings=["Verify hostname or DNS server configuration."],
            )

        # Step 2: TCP Reachability
        s2_start = time.perf_counter()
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
                    details=f"Port {port} open and accepting PostgreSQL connections",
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
                warnings=["Verify PostgreSQL service status, port, and pg_hba.conf/listen_addresses."],
            )

        # Step 3: Live Authentication & Catalog Query
        s3_start = time.perf_counter()
        conn_cfg = {
            "host": host,
            "port": port,
            "database_name": database or "postgres",
            "username": username,
            "password": password,
            "ssl_enabled": ssl_enabled,
            "ssl_mode": kwargs.get("ssl_mode") or ("require" if ssl_enabled else "prefer"),
            "timeout_seconds": timeout_seconds,
        }
        try:
            async with await self._connect(conn_cfg) as conn:
                async with conn.cursor() as cur:
                    await cur.execute("SELECT version() AS version")
                    ver_row = await cur.fetchone()
                    server_version = (ver_row or {}).get("version", "PostgreSQL")

                    steps.append(
                        ConnectionStepResult(
                            step_name="PostgreSQL Authentication & Read-Only Session",
                            status="success",
                            duration_ms=round((time.perf_counter() - s3_start) * 1000, 2),
                            details=f"Authenticated '{username}' on database '{database or 'postgres'}'",
                        )
                    )

                    # Permission audit
                    s4_start = time.perf_counter()
                    await cur.execute(
                        """
                        SELECT
                            rolsuper,
                            pg_has_role(current_user, 'pg_monitor', 'MEMBER') AS has_monitor,
                            pg_has_role(current_user, 'pg_read_all_settings', 'MEMBER') AS has_read_settings,
                            EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'pg_stat_statements') AS has_pg_stat
                        FROM pg_roles
                        WHERE rolname = current_user
                        """
                    )
                    priv = await cur.fetchone() or {}
                    permissions = [
                        PermissionAuditItem(
                            permission="pg_monitor",
                            granted=bool(priv.get("has_monitor") or priv.get("rolsuper")),
                            description="Reads pg_stat_activity, pg_stat_database, locks, and WAL telemetry.",
                            required_for="Monitoring & activity inspection",
                        ),
                        PermissionAuditItem(
                            permission="pg_read_all_settings",
                            granted=bool(priv.get("has_read_settings") or priv.get("rolsuper")),
                            description="Reads pg_settings configuration and security parameters.",
                            required_for="Configuration & security auditing",
                        ),
                        PermissionAuditItem(
                            permission="pg_stat_statements",
                            granted=bool(priv.get("has_pg_stat")),
                            description="Tracks SQL execution statistics if installed.",
                            required_for="Query profiling",
                        ),
                        PermissionAuditItem(
                            permission="SUPERUSER",
                            granted=bool(priv.get("rolsuper")),
                            description="Root database privilege (not required for read-only exploration).",
                            required_for="Administrative DDL",
                        ),
                    ]
                    steps.append(
                        ConnectionStepResult(
                            step_name="Privilege & Catalog Inspection",
                            status="success",
                            duration_ms=round((time.perf_counter() - s4_start) * 1000, 2),
                            details="Inspected pg_roles and extension availability",
                        )
                    )

            return TestConnectionResponse(
                success=True,
                summary=f"Connected cleanly to {server_version.split(',')[0]} on {host}:{port}",
                server_version=server_version,
                latency_ms=round(steps[1].duration_ms, 2),
                total_duration_ms=round((time.perf_counter() - overall_start) * 1000, 2),
                steps=steps,
                permissions=permissions,
                warnings=[],
            )
        except Exception as exc:
            status_code, clean_msg = classify_connection_error(exc)
            steps.append(
                ConnectionStepResult(
                    step_name="PostgreSQL Authentication & Read-Only Session",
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

    async def discover_databases(self, conn_cfg: Dict[str, Any]) -> Dict[str, Any]:
        warnings: List[str] = []
        databases: List[Dict[str, Any]] = []
        async with await self._connect(conn_cfg) as conn:
            async with conn.cursor() as cur:
                await cur.execute("SELECT version() AS version")
                ver_row = await cur.fetchone()
                server_version = (ver_row or {}).get("version", "PostgreSQL")

                await cur.execute(
                    """
                    SELECT
                        d.datname AS name,
                        pg_encoding_to_char(d.encoding) AS encoding,
                        pg_get_userbyid(d.datdba) AS owner,
                        has_database_privilege(current_user, d.datname, 'CONNECT') AS accessible,
                        pg_database_size(d.datname) AS size_bytes
                    FROM pg_database d
                    WHERE NOT d.datistemplate
                      AND d.datallowconn
                      AND has_database_privilege(current_user, d.datname, 'CONNECT')
                    ORDER BY d.datname
                    """
                )
                rows = await cur.fetchall()
                for row in rows:
                    db_name = row["name"]
                    obj_count: Optional[int] = None
                    schemas: List[str] = []
                    access_note = None
                    try:
                        async with await self._connect(conn_cfg, database_override=db_name) as db_conn:
                            async with db_conn.cursor() as db_cur:
                                await db_cur.execute(
                                    """
                                    SELECT nspname
                                    FROM pg_namespace
                                    WHERE nspname NOT LIKE 'pg_%' AND nspname <> 'information_schema'
                                    ORDER BY nspname
                                    """
                                )
                                schemas = [r["nspname"] for r in await db_cur.fetchall()]
                                await db_cur.execute(
                                    """
                                    SELECT COUNT(*) AS cnt
                                    FROM pg_class c
                                    JOIN pg_namespace n ON n.oid = c.relnamespace
                                    WHERE c.relkind IN ('r', 'p', 'v', 'm')
                                      AND n.nspname NOT LIKE 'pg_%'
                                      AND n.nspname <> 'information_schema'
                                    """
                                )
                                cnt_row = await db_cur.fetchone()
                                obj_count = int((cnt_row or {}).get("cnt") or 0)
                    except Exception as exc:
                        access_note = f"Schema inspection restricted: {exc}"

                    databases.append(
                        {
                            "name": db_name,
                            "engine": "postgresql",
                            "accessible": True,
                            "size_bytes": int(row["size_bytes"]) if row.get("size_bytes") is not None else None,
                            "object_count": obj_count,
                            "schemas": schemas,
                            "owner": row.get("owner"),
                            "encoding": row.get("encoding"),
                            "access_note": access_note,
                        }
                    )

        return {
            "connection_status": "connected",
            "status_message": f"Connected cleanly ({len(databases)} accessible PostgreSQL databases).",
            "server_version": server_version,
            "warnings": warnings,
            "databases": databases,
        }

    async def get_database_overview(self, conn_cfg: Dict[str, Any], database_name: str) -> Dict[str, Any]:
        warnings: List[str] = []
        async with await self._connect(conn_cfg, database_override=database_name) as conn:
            async with conn.cursor() as cur:
                await cur.execute("SELECT version() AS version, pg_database_size(current_database()) AS size_bytes")
                meta = await cur.fetchone() or {}

                await cur.execute(
                    """
                    SELECT nspname
                    FROM pg_namespace
                    WHERE nspname NOT LIKE 'pg_%' AND nspname <> 'information_schema'
                    ORDER BY nspname
                    """
                )
                schemas = [r["nspname"] for r in await cur.fetchall()]

                await cur.execute(
                    """
                    SELECT
                        SUM(CASE WHEN c.relkind IN ('r','p') THEN 1 ELSE 0 END) AS table_count,
                        SUM(CASE WHEN c.relkind IN ('v','m') THEN 1 ELSE 0 END) AS view_count,
                        SUM(CASE WHEN c.relkind = 'i' THEN 1 ELSE 0 END) AS index_count,
                        COALESCE(SUM(CASE WHEN c.relkind IN ('r','p') THEN GREATEST(c.reltuples, 0) ELSE 0 END), 0) AS approx_rows
                    FROM pg_class c
                    JOIN pg_namespace n ON n.oid = c.relnamespace
                    WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname <> 'information_schema'
                    """
                )
                counts = await cur.fetchone() or {}

                await cur.execute(
                    """
                    SELECT
                        EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'pg_stat_statements') AS pg_stat_statements,
                        EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'pgaudit') AS pgaudit,
                        current_setting('wal_level', true) AS wal_level
                    """
                )
                caps = await cur.fetchone() or {}

                t_cnt = int(counts.get("table_count") or 0)
                v_cnt = int(counts.get("view_count") or 0)
                return {
                    "database_name": database_name,
                    "engine": "postgresql",
                    "server_version": meta.get("version"),
                    "schemas": schemas,
                    "object_count": t_cnt + v_cnt,
                    "table_count": t_cnt,
                    "view_count": v_cnt,
                    "collection_count": 0,
                    "total_size_bytes": int(meta.get("size_bytes") or 0),
                    "index_count": int(counts.get("index_count") or 0),
                    "approx_records": int(counts.get("approx_rows") or 0),
                    "warnings": warnings,
                    "native_capabilities": dict(caps),
                }

    async def list_objects(
        self, conn_cfg: Dict[str, Any], database_name: str, schema_name: Optional[str] = None
    ) -> Dict[str, Any]:
        objects: List[Dict[str, Any]] = []
        async with await self._connect(conn_cfg, database_override=database_name) as conn:
            async with conn.cursor() as cur:
                await cur.execute(
                    """
                    SELECT nspname
                    FROM pg_namespace
                    WHERE nspname NOT LIKE 'pg_%' AND nspname <> 'information_schema'
                    ORDER BY nspname
                    """
                )
                schemas = [r["nspname"] for r in await cur.fetchall()]

                query = """
                    SELECT
                        n.nspname AS schema_name,
                        c.relname AS name,
                        CASE
                            WHEN c.relkind IN ('r', 'p') THEN 'table'
                            WHEN c.relkind IN ('v', 'm') THEN 'view'
                            ELSE 'other'
                        END AS object_type,
                        CASE WHEN c.reltuples >= 0 THEN c.reltuples::bigint ELSE NULL END AS approx_rows,
                        pg_total_relation_size(c.oid) AS size_bytes,
                        pg_relation_size(c.oid) AS storage_size_bytes,
                        (SELECT COUNT(*) FROM pg_index ix WHERE ix.indrelid = c.oid) AS index_count,
                        obj_description(c.oid, 'pg_class') AS comment
                    FROM pg_class c
                    JOIN pg_namespace n ON n.oid = c.relnamespace
                    WHERE c.relkind IN ('r', 'p', 'v', 'm')
                      AND n.nspname NOT LIKE 'pg_%'
                      AND n.nspname <> 'information_schema'
                """
                params: List[Any] = []
                if schema_name:
                    query += " AND n.nspname = %s"
                    params.append(schema_name)
                query += " ORDER BY n.nspname, c.relname"

                await cur.execute(query, params)
                for row in await cur.fetchall():
                    objects.append(
                        {
                            "name": row["name"],
                            "schema_name": row["schema_name"],
                            "object_type": row["object_type"],
                            "approx_rows": int(row["approx_rows"]) if row.get("approx_rows") is not None else None,
                            "size_bytes": int(row["size_bytes"]) if row.get("size_bytes") is not None else None,
                            "storage_size_bytes": int(row["storage_size_bytes"]) if row.get("storage_size_bytes") is not None else None,
                            "index_count": int(row["index_count"] or 0),
                            "comment": row.get("comment"),
                        }
                    )

        return {
            "database_name": database_name,
            "engine": "postgresql",
            "schemas": schemas,
            "objects": objects,
            "warnings": [],
        }

    async def _resolve_table_columns(
        self, cur: psycopg.AsyncCursor, schema_name: str, table_name: str
    ) -> List[str]:
        await cur.execute(
            """
            SELECT column_name
            FROM information_schema.columns
            WHERE table_schema = %s AND table_name = %s
            ORDER BY ordinal_position
            """,
            (schema_name, table_name),
        )
        cols = [r["column_name"] for r in await cur.fetchall()]
        if not cols:
            raise DBSentinelException(
                status_code=404,
                detail=f"Table or view '{schema_name}.{table_name}' not found or inaccessible.",
            )
        return cols

    async def list_indexes(
        self,
        conn_cfg: Dict[str, Any],
        database_name: str,
        object_name: str,
        schema_name: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        eff_schema = schema_name or "public"
        indexes: List[Dict[str, Any]] = []
        async with await self._connect(conn_cfg, database_override=database_name) as conn:
            async with conn.cursor() as cur:
                await cur.execute(
                    """
                    SELECT
                        ic.relname AS name,
                        ix.indisunique AS is_unique,
                        ix.indisprimary AS is_primary,
                        am.amname AS index_type,
                        pg_relation_size(ic.oid) AS size_bytes,
                        pg_get_indexdef(ix.indexrelid) AS definition,
                        ARRAY(
                            SELECT a.attname
                            FROM unnest(ix.indkey) WITH ORDINALITY AS k(attnum, ord)
                            JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.attnum
                            ORDER BY k.ord
                        ) AS columns
                    FROM pg_index ix
                    JOIN pg_class c ON c.oid = ix.indrelid
                    JOIN pg_namespace n ON n.oid = c.relnamespace
                    JOIN pg_class ic ON ic.oid = ix.indexrelid
                    JOIN pg_am am ON am.oid = ic.relam
                    WHERE n.nspname = %s AND c.relname = %s
                    ORDER BY ix.indisprimary DESC, ic.relname
                    """,
                    (eff_schema, object_name),
                )
                for row in await cur.fetchall():
                    cols = [str(c) for c in (row.get("columns") or [])]
                    indexes.append(
                        {
                            "name": row["name"],
                            "columns": cols,
                            "key_spec": {c: "asc" for c in cols},
                            "is_unique": bool(row.get("is_unique")),
                            "is_primary": bool(row.get("is_primary")),
                            "index_type": row.get("index_type"),
                            "size_bytes": int(row["size_bytes"]) if row.get("size_bytes") is not None else None,
                            "definition": row.get("definition"),
                        }
                    )
        return indexes

    async def introspect_schema(
        self,
        conn_cfg: Dict[str, Any],
        database_name: str,
        object_name: str,
        schema_name: Optional[str] = None,
        sample_size: int = 100,
    ) -> Dict[str, Any]:
        eff_schema = schema_name or "public"
        async with await self._connect(conn_cfg, database_override=database_name) as conn:
            async with conn.cursor() as cur:
                # Object stats
                await cur.execute(
                    """
                    SELECT
                        CASE WHEN c.relkind IN ('v','m') THEN 'view' ELSE 'table' END AS object_type,
                        CASE WHEN c.reltuples >= 0 THEN c.reltuples::bigint ELSE NULL END AS approx_rows,
                        pg_total_relation_size(c.oid) AS total_size_bytes,
                        pg_relation_size(c.oid) AS table_size_bytes,
                        pg_indexes_size(c.oid) AS indexes_size_bytes
                    FROM pg_class c
                    JOIN pg_namespace n ON n.oid = c.relnamespace
                    WHERE n.nspname = %s AND c.relname = %s
                    """,
                    (eff_schema, object_name),
                )
                obj_meta = await cur.fetchone()
                if not obj_meta:
                    raise DBSentinelException(
                        status_code=404,
                        detail=f"Object '{eff_schema}.{object_name}' not found in database '{database_name}'.",
                    )

                # Foreign keys
                await cur.execute(
                    """
                    SELECT
                        tc.constraint_name,
                        tc.table_schema AS source_schema,
                        tc.table_name AS source_table,
                        kcu.column_name AS source_column,
                        ccu.table_schema AS target_schema,
                        ccu.table_name AS target_table,
                        ccu.column_name AS target_column,
                        rc.update_rule AS on_update,
                        rc.delete_rule AS on_delete
                    FROM information_schema.table_constraints tc
                    JOIN information_schema.key_column_usage kcu
                      ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
                    JOIN information_schema.constraint_column_usage ccu
                      ON ccu.constraint_name = tc.constraint_name AND ccu.constraint_schema = tc.constraint_schema
                    LEFT JOIN information_schema.referential_constraints rc
                      ON rc.constraint_name = tc.constraint_name AND rc.constraint_schema = tc.table_schema
                    WHERE tc.constraint_type = 'FOREIGN KEY'
                      AND tc.table_schema = %s
                      AND tc.table_name = %s
                    ORDER BY tc.constraint_name, kcu.ordinal_position
                    """,
                    (eff_schema, object_name),
                )
                foreign_keys = [dict(r) for r in await cur.fetchall()]
                fk_cols = {fk["source_column"] for fk in foreign_keys}

                # Constraints + Primary keys + Unique keys
                await cur.execute(
                    """
                    SELECT
                        con.conname AS name,
                        CASE con.contype
                            WHEN 'p' THEN 'PRIMARY KEY'
                            WHEN 'f' THEN 'FOREIGN KEY'
                            WHEN 'u' THEN 'UNIQUE'
                            WHEN 'c' THEN 'CHECK'
                            ELSE con.contype::text
                        END AS constraint_type,
                        pg_get_constraintdef(con.oid) AS definition,
                        ARRAY(
                            SELECT a.attname
                            FROM unnest(con.conkey) AS k(attnum)
                            JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.attnum
                        ) AS columns
                    FROM pg_constraint con
                    JOIN pg_class c ON c.oid = con.conrelid
                    JOIN pg_namespace n ON n.oid = c.relnamespace
                    WHERE n.nspname = %s AND c.relname = %s
                    ORDER BY con.contype, con.conname
                    """,
                    (eff_schema, object_name),
                )
                constraints = [
                    {
                        "name": r["name"],
                        "constraint_type": r["constraint_type"],
                        "columns": [str(c) for c in (r.get("columns") or [])],
                        "definition": r.get("definition"),
                    }
                    for r in await cur.fetchall()
                ]
                pk_cols: List[str] = []
                uq_cols = set()
                for c in constraints:
                    if c["constraint_type"] == "PRIMARY KEY":
                        pk_cols.extend(c["columns"])
                    elif c["constraint_type"] == "UNIQUE":
                        uq_cols.update(c["columns"])

                # Columns
                await cur.execute(
                    """
                    SELECT
                        col.column_name AS name,
                        col.data_type,
                        col.udt_name,
                        col.is_nullable = 'YES' AS nullable,
                        col.column_default AS default_value,
                        col.ordinal_position,
                        col.character_maximum_length AS max_length,
                        pg_catalog.col_description(c.oid, col.ordinal_position::int) AS comment
                    FROM information_schema.columns col
                    JOIN pg_namespace n ON n.nspname = col.table_schema
                    JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = col.table_name
                    WHERE col.table_schema = %s AND col.table_name = %s
                    ORDER BY col.ordinal_position
                    """,
                    (eff_schema, object_name),
                )
                columns = [
                    {
                        "name": r["name"],
                        "data_type": r["data_type"] if r["data_type"] != "USER-DEFINED" else r["udt_name"],
                        "nullable": bool(r["nullable"]),
                        "default_value": r.get("default_value"),
                        "ordinal_position": r.get("ordinal_position"),
                        "is_primary_key": r["name"] in pk_cols,
                        "is_unique": r["name"] in uq_cols or r["name"] in pk_cols,
                        "is_foreign_key": r["name"] in fk_cols,
                        "max_length": r.get("max_length"),
                        "comment": r.get("comment"),
                    }
                    for r in await cur.fetchall()
                ]

        indexes = await self.list_indexes(conn_cfg, database_name, object_name, schema_name=eff_schema)
        return {
            "database_name": database_name,
            "schema_name": eff_schema,
            "object_name": object_name,
            "object_type": obj_meta["object_type"],
            "engine": "postgresql",
            "read_only": True,
            "approx_count": int(obj_meta["approx_rows"]) if obj_meta.get("approx_rows") is not None else None,
            "stats": {
                "total_size_bytes": int(obj_meta.get("total_size_bytes") or 0),
                "table_size_bytes": int(obj_meta.get("table_size_bytes") or 0),
                "indexes_size_bytes": int(obj_meta.get("indexes_size_bytes") or 0),
            },
            "columns": columns,
            "fields": [],
            "sampled_documents": 0,
            "validation_rules": None,
            "primary_keys": pk_cols,
            "foreign_keys": foreign_keys,
            "constraints": constraints,
            "indexes": indexes,
            "warnings": [],
        }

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
        eff_schema = schema_name or "public"
        safe_page = max(1, int(page))
        safe_size = max(1, min(int(page_size), 100))
        offset = (safe_page - 1) * safe_size

        async with await self._connect(conn_cfg, database_override=database_name) as conn:
            async with conn.cursor() as cur:
                cols = await self._resolve_table_columns(cur, eff_schema, object_name)
                col_set = set(cols)

                if sort_by and sort_by not in col_set:
                    raise DBSentinelException(status_code=400, detail=f"Invalid sort column '{sort_by}'.")
                if filter_field and filter_field not in col_set:
                    raise DBSentinelException(status_code=400, detail=f"Invalid filter column '{filter_field}'.")

                await cur.execute(
                    """
                    SELECT kcu.column_name
                    FROM information_schema.table_constraints tc
                    JOIN information_schema.key_column_usage kcu
                      ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
                    WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = %s AND tc.table_name = %s
                    ORDER BY kcu.ordinal_position
                    """,
                    (eff_schema, object_name),
                )
                pk_fields = [r["column_name"] for r in await cur.fetchall()]

                where_parts: List[sql.Composable] = []
                params: List[Any] = []

                if filter_field and filter_value is not None and filter_value != "":
                    where_parts.append(
                        sql.SQL("CAST({} AS TEXT) ILIKE %s").format(sql.Identifier(filter_field))
                    )
                    params.append(f"%{filter_value.strip()}%")

                if search and search.strip():
                    like_term = f"%{search.strip()}%"
                    or_conds = [
                        sql.SQL("CAST({} AS TEXT) ILIKE %s").format(sql.Identifier(c))
                        for c in cols[:15]
                    ]
                    where_parts.append(sql.SQL("(") + sql.SQL(" OR ").join(or_conds) + sql.SQL(")"))
                    params.extend([like_term] * len(or_conds))

                where_sql = (
                    sql.SQL(" WHERE ") + sql.SQL(" AND ").join(where_parts)
                    if where_parts
                    else sql.SQL("")
                )

                order_col = sort_by or (pk_fields[0] if pk_fields else cols[0])
                dir_sql = sql.SQL("DESC") if str(sort_dir).lower() == "desc" else sql.SQL("ASC")

                query = (
                    sql.SQL("SELECT * FROM {}.{}")
                    .format(sql.Identifier(eff_schema), sql.Identifier(object_name))
                    + where_sql
                    + sql.SQL(" ORDER BY {} ").format(sql.Identifier(order_col))
                    + dir_sql
                    + sql.SQL(" LIMIT %s OFFSET %s")
                )
                await cur.execute(query, [*params, safe_size + 1, offset])
                rows = [to_json_safe(dict(r)) for r in await cur.fetchall()]
                has_next = len(rows) > safe_size
                page_rows = rows[:safe_size]

                total_count: Optional[int] = None
                is_approx = False
                if not where_parts:
                    await cur.execute(
                        """
                        SELECT CASE WHEN c.reltuples >= 0 THEN c.reltuples::bigint ELSE NULL END AS approx
                        FROM pg_class c
                        JOIN pg_namespace n ON n.oid = c.relnamespace
                        WHERE n.nspname = %s AND c.relname = %s
                        """,
                        (eff_schema, object_name),
                    )
                    arow = await cur.fetchone()
                    if arow and arow.get("approx") is not None:
                        total_count = int(arow["approx"])
                        is_approx = True
                else:
                    cnt_q = (
                        sql.SQL("SELECT COUNT(*) AS cnt FROM {}.{}").format(
                            sql.Identifier(eff_schema), sql.Identifier(object_name)
                        )
                        + where_sql
                    )
                    await cur.execute(cnt_q, params)
                    crow = await cur.fetchone()
                    total_count = int((crow or {}).get("cnt") or 0)

                return {
                    "database_name": database_name,
                    "schema_name": eff_schema,
                    "object_name": object_name,
                    "engine": "postgresql",
                    "page": safe_page,
                    "page_size": safe_size,
                    "total_count": total_count,
                    "is_approximate_total": is_approx,
                    "has_next": has_next,
                    "primary_key_fields": pk_fields,
                    "columns": cols,
                    "records": page_rows,
                    "warnings": [],
                }

    async def fetch_record_detail(
        self,
        conn_cfg: Dict[str, Any],
        database_name: str,
        object_name: str,
        record_id: str,
        schema_name: Optional[str] = None,
        pk_column: Optional[str] = None,
    ) -> Dict[str, Any]:
        eff_schema = schema_name or "public"
        async with await self._connect(conn_cfg, database_override=database_name) as conn:
            async with conn.cursor() as cur:
                cols = await self._resolve_table_columns(cur, eff_schema, object_name)
                if pk_column and pk_column not in cols:
                    raise DBSentinelException(status_code=400, detail=f"Invalid key column '{pk_column}'.")
                key_col = pk_column
                if not key_col:
                    await cur.execute(
                        """
                        SELECT kcu.column_name
                        FROM information_schema.table_constraints tc
                        JOIN information_schema.key_column_usage kcu
                          ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
                        WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = %s AND tc.table_name = %s
                        ORDER BY kcu.ordinal_position LIMIT 1
                        """,
                        (eff_schema, object_name),
                    )
                    pk_row = await cur.fetchone()
                    key_col = pk_row["column_name"] if pk_row else cols[0]

                q = sql.SQL("SELECT * FROM {}.{} WHERE CAST({} AS TEXT) = %s LIMIT 1").format(
                    sql.Identifier(eff_schema), sql.Identifier(object_name), sql.Identifier(key_col)
                )
                await cur.execute(q, (record_id,))
                row = await cur.fetchone()
                if not row:
                    return {
                        "database_name": database_name,
                        "schema_name": eff_schema,
                        "object_name": object_name,
                        "engine": "postgresql",
                        "record_id": record_id,
                        "found": False,
                        "record": None,
                        "field_types": {},
                    }
                safe_row = to_json_safe(dict(row))
                return {
                    "database_name": database_name,
                    "schema_name": eff_schema,
                    "object_name": object_name,
                    "engine": "postgresql",
                    "record_id": record_id,
                    "found": True,
                    "record": safe_row,
                    "field_types": {k: type(v).__name__ for k, v in safe_row.items()},
                }

    async def collect_change_events(
        self,
        conn_cfg: Dict[str, Any],
        database_name: Optional[str] = None,
        limit: int = 50,
    ) -> Dict[str, Any]:
        target_db = database_name or conn_cfg.get("database_name") or "postgres"
        mechanisms: List[Dict[str, Any]] = []
        events: List[Dict[str, Any]] = []
        warnings: List[str] = []

        async with await self._connect(conn_cfg, database_override=target_db) as conn:
            async with conn.cursor() as cur:
                await cur.execute(
                    """
                    SELECT
                        EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'pgaudit') AS has_pgaudit,
                        EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'pg_stat_statements') AS has_pg_stat_statements,
                        current_setting('wal_level', true) AS wal_level,
                        current_setting('log_statement', true) AS log_statement
                    """
                )
                caps = await cur.fetchone() or {}
                has_pgaudit = bool(caps.get("has_pgaudit"))
                has_pg_stat = bool(caps.get("has_pg_stat_statements"))
                wal_level = caps.get("wal_level", "replica")
                log_stmt = caps.get("log_statement", "none")

                mechanisms.extend(
                    [
                        {
                            "name": "PostgreSQL pgAudit Extension",
                            "enabled": has_pgaudit,
                            "details": "pgAudit is installed." if has_pgaudit else "pgAudit extension is not installed; historical per-row DDL/DML audit trails are unavailable natively.",
                        },
                        {
                            "name": "PostgreSQL Table Tuple Statistics (pg_stat_user_tables)",
                            "enabled": True,
                            "details": f"Cumulative insert/update/delete tuple counters are available (wal_level={wal_level}, log_statement={log_stmt}).",
                        },
                        {
                            "name": "pg_stat_statements",
                            "enabled": has_pg_stat,
                            "details": "Statement execution statistics enabled." if has_pg_stat else "pg_stat_statements extension not installed.",
                        },
                    ]
                )

                await cur.execute(
                    """
                    SELECT
                        schemaname,
                        relname,
                        n_tup_ins,
                        n_tup_upd,
                        n_tup_del,
                        GREATEST(last_analyze, last_autoanalyze, last_vacuum, last_autovacuum) AS last_activity
                    FROM pg_stat_user_tables
                    WHERE (n_tup_ins + n_tup_upd + n_tup_del) > 0
                    ORDER BY (n_tup_ins + n_tup_upd + n_tup_del) DESC
                    LIMIT %s
                    """,
                    (min(limit, 100),),
                )
                for r in await cur.fetchall():
                    obj_label = f"{r['schemaname']}.{r['relname']}"
                    events.append(
                        {
                            "id": f"pgstat-{target_db}-{obj_label}",
                            "operation_type": "DML_ACTIVITY_SUMMARY",
                            "database_name": target_db,
                            "object_name": obj_label,
                            "record_id": None,
                            "timestamp": to_json_safe(r.get("last_activity")),
                            "executing_user": None,
                            "before_value": None,
                            "after_value": {
                                "inserts": int(r["n_tup_ins"] or 0),
                                "updates": int(r["n_tup_upd"] or 0),
                                "deletes": int(r["n_tup_del"] or 0),
                            },
                            "detection_source": "native_pg_stat",
                            "confidence": "observed_native",
                            "details": {"note": "Cumulative PostgreSQL tuple counters since stats reset (before/after row images require logical replication or audit triggers)."},
                        }
                    )

        return {
            "monitoring_enabled": has_pgaudit or has_pg_stat,
            "native_mechanisms": mechanisms,
            "events": events,
            "warnings": warnings,
        }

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
            "Direct PostgreSQL metrics collection requires an active monitoring agent.",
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
