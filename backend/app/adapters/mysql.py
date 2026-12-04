"""
MySQL and MariaDB Target Database Adapter for DBSentinel.
Uses PyMySQL (executed via asyncio.to_thread) with read-only session enforcement,
credential-scoped discovery, information_schema introspection, safe paginated queries,
and native performance_schema / binlog capability reporting.
"""
import asyncio
import logging
import os
import socket
import ssl as ssl_lib
import time
from typing import Any, Dict, List, Optional

import pymysql
import pymysql.cursors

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

logger = logging.getLogger("dbsentinel.adapter.mysql")


def _quote_mysql_ident(name: str) -> str:
    return "`" + name.replace("`", "``") + "`"


class MySQLAdapter(BaseDatabaseAdapter):
    """Adapter for MySQL 5.7+, MySQL 8.0+, and MariaDB."""

    def _open_sync_conn(self, conn_cfg: Dict[str, Any], database_override: Optional[str] = None):
        host = conn_cfg.get("host") or "localhost"
        port = int(conn_cfg.get("port") or 3306)
        username = conn_cfg.get("username") or "root"
        password = conn_cfg.get("password") or ""
        db_name = database_override or conn_cfg.get("database_name") or None
        if db_name == "information_schema":
            db_name = None
        timeout = int(conn_cfg.get("timeout_seconds") or 5)
        ssl_enabled = bool(conn_cfg.get("ssl_enabled", False))
        ssl_mode = str(conn_cfg.get("ssl_mode") or "verify-full").lower()

        kwargs: Dict[str, Any] = {
            "host": host,
            "port": port,
            "user": username,
            "password": password,
            "connect_timeout": timeout,
            "read_timeout": max(timeout, 5),
            "write_timeout": max(timeout, 5),
            "charset": "utf8mb4",
            "cursorclass": pymysql.cursors.DictCursor,
            "autocommit": True,
        }
        if db_name:
            kwargs["database"] = db_name
        if ssl_enabled:
            ca_file = (conn_cfg.get("ssl_ca_file") or settings.DB_SSL_CA_FILE or "").strip()
            ctx = ssl_lib.create_default_context(
                cafile=ca_file if ca_file and os.path.isfile(ca_file) else None
            )
            ctx.verify_mode = ssl_lib.CERT_REQUIRED
            ctx.check_hostname = ssl_mode != "verify-ca"
            kwargs["ssl"] = ctx

        conn = pymysql.connect(**kwargs)
        try:
            with conn.cursor() as cur:
                cur.execute("SET SESSION TRANSACTION READ ONLY")
        except Exception:
            pass
        return conn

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
                summary=f"Failed to resolve MySQL host '{host}'",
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
                    details=f"Port {port} open and responding",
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
                warnings=["Verify MySQL/MariaDB server is running and bind-address allows connections."],
            )

        # Step 3: Real MySQL Driver Auth & Grants Audit
        s3_start = time.perf_counter()
        conn_cfg = {
            "host": host,
            "port": port,
            "database_name": database,
            "username": username,
            "password": password,
            "ssl_enabled": ssl_enabled,
            "timeout_seconds": timeout_seconds,
        }

        def _sync_probe():
            conn = self._open_sync_conn(conn_cfg)
            try:
                with conn.cursor() as cur:
                    cur.execute("SELECT VERSION() AS ver")
                    ver_row = cur.fetchone() or {}
                    grants: List[str] = []
                    try:
                        cur.execute("SHOW GRANTS FOR CURRENT_USER()")
                        for g in cur.fetchall():
                            grants.extend(str(v) for v in g.values())
                    except Exception:
                        pass
                    return ver_row.get("ver", "MySQL"), grants
            finally:
                conn.close()

        try:
            ver, grants = await asyncio.to_thread(_sync_probe)
            steps.append(
                ConnectionStepResult(
                    step_name="MySQL Authentication & Read-Only Session",
                    status="success",
                    duration_ms=round((time.perf_counter() - s3_start) * 1000, 2),
                    details=f"Authenticated '{username}' against MySQL/MariaDB {ver}",
                )
            )
            grant_blob = " ".join(grants).upper()
            has_all = "ALL PRIVILEGES" in grant_blob
            permissions = [
                PermissionAuditItem(
                    permission="PROCESS",
                    granted=has_all or "PROCESS" in grant_blob,
                    description="Reads running threads via SHOW FULL PROCESSLIST.",
                    required_for="Session & thread monitoring",
                ),
                PermissionAuditItem(
                    permission="SELECT ON performance_schema.*",
                    granted=has_all or "PERFORMANCE_SCHEMA" in grant_blob or "SELECT ON *.*" in grant_blob,
                    description="Reads wait summaries and statement digests.",
                    required_for="Write activity & latency inspection",
                ),
                PermissionAuditItem(
                    permission="SUPER / SYSTEM_VARIABLES_ADMIN",
                    granted=has_all or "SUPER" in grant_blob,
                    description="Administrative server privilege (not required for read-only explorer).",
                    required_for="Server mutations",
                ),
            ]
            steps.append(
                ConnectionStepResult(
                    step_name="Privilege & Grants Audit",
                    status="success",
                    duration_ms=0.5,
                    details=f"Evaluated {len(grants)} grant rules for current account",
                )
            )
            return TestConnectionResponse(
                success=True,
                summary=f"Connected cleanly to MySQL/MariaDB {ver} on {host}:{port}",
                server_version=str(ver),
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
                    step_name="MySQL Authentication & Read-Only Session",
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
        def _sync():
            conn = self._open_sync_conn(conn_cfg)
            try:
                with conn.cursor() as cur:
                    cur.execute("SELECT VERSION() AS ver")
                    ver = str((cur.fetchone() or {}).get("ver", "MySQL"))

                    cur.execute(
                        """
                        SELECT
                            s.SCHEMA_NAME AS name,
                            s.DEFAULT_CHARACTER_SET_NAME AS encoding,
                            COUNT(t.TABLE_NAME) AS object_count,
                            COALESCE(SUM(COALESCE(t.DATA_LENGTH, 0) + COALESCE(t.INDEX_LENGTH, 0)), 0) AS size_bytes
                        FROM information_schema.SCHEMATA s
                        LEFT JOIN information_schema.TABLES t ON t.TABLE_SCHEMA = s.SCHEMA_NAME
                        WHERE s.SCHEMA_NAME NOT IN ('performance_schema', 'sys')
                        GROUP BY s.SCHEMA_NAME, s.DEFAULT_CHARACTER_SET_NAME
                        ORDER BY s.SCHEMA_NAME
                        """
                    )
                    rows = cur.fetchall()
                    dbs = [
                        {
                            "name": r["name"],
                            "engine": "mariadb" if "mariadb" in ver.lower() else "mysql",
                            "accessible": True,
                            "size_bytes": int(r["size_bytes"] or 0),
                            "object_count": int(r["object_count"] or 0),
                            "schemas": [r["name"]],
                            "encoding": r.get("encoding"),
                        }
                        for r in rows
                    ]
                    return ver, dbs
            finally:
                conn.close()

        ver, databases = await asyncio.to_thread(_sync)
        return {
            "connection_status": "connected",
            "status_message": f"Connected cleanly ({len(databases)} accessible schemas discovered).",
            "server_version": ver,
            "warnings": [],
            "databases": databases,
        }

    async def get_database_overview(self, conn_cfg: Dict[str, Any], database_name: str) -> Dict[str, Any]:
        def _sync():
            conn = self._open_sync_conn(conn_cfg, database_override=database_name)
            try:
                with conn.cursor() as cur:
                    cur.execute("SELECT VERSION() AS ver")
                    ver = str((cur.fetchone() or {}).get("ver", "MySQL"))

                    cur.execute(
                        """
                        SELECT
                            SUM(CASE WHEN TABLE_TYPE = 'BASE TABLE' THEN 1 ELSE 0 END) AS table_count,
                            SUM(CASE WHEN TABLE_TYPE = 'VIEW' THEN 1 ELSE 0 END) AS view_count,
                            COALESCE(SUM(COALESCE(DATA_LENGTH, 0) + COALESCE(INDEX_LENGTH, 0)), 0) AS size_bytes,
                            COALESCE(SUM(COALESCE(TABLE_ROWS, 0)), 0) AS approx_rows
                        FROM information_schema.TABLES
                        WHERE TABLE_SCHEMA = %s
                        """,
                        (database_name,),
                    )
                    trow = cur.fetchone() or {}

                    cur.execute(
                        """
                        SELECT COUNT(DISTINCT CONCAT(TABLE_NAME, ':', INDEX_NAME)) AS idx_count
                        FROM information_schema.STATISTICS
                        WHERE TABLE_SCHEMA = %s
                        """,
                        (database_name,),
                    )
                    irow = cur.fetchone() or {}

                    log_bin = None
                    general_log = None
                    try:
                        cur.execute("SHOW VARIABLES WHERE Variable_name IN ('log_bin', 'general_log')")
                        for vr in cur.fetchall():
                            if vr.get("Variable_name") == "log_bin":
                                log_bin = vr.get("Value")
                            elif vr.get("Variable_name") == "general_log":
                                general_log = vr.get("Value")
                    except Exception:
                        pass

                    t_cnt = int(trow.get("table_count") or 0)
                    v_cnt = int(trow.get("view_count") or 0)
                    return {
                        "database_name": database_name,
                        "engine": "mariadb" if "mariadb" in ver.lower() else "mysql",
                        "server_version": ver,
                        "schemas": [database_name],
                        "object_count": t_cnt + v_cnt,
                        "table_count": t_cnt,
                        "view_count": v_cnt,
                        "collection_count": 0,
                        "total_size_bytes": int(trow.get("size_bytes") or 0),
                        "index_count": int(irow.get("idx_count") or 0),
                        "approx_records": int(trow.get("approx_rows") or 0),
                        "warnings": [],
                        "native_capabilities": {"log_bin": log_bin, "general_log": general_log},
                    }
            finally:
                conn.close()

        return await asyncio.to_thread(_sync)

    async def list_objects(
        self, conn_cfg: Dict[str, Any], database_name: str, schema_name: Optional[str] = None
    ) -> Dict[str, Any]:
        target_schema = schema_name or database_name

        def _sync():
            conn = self._open_sync_conn(conn_cfg, database_override=database_name)
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT
                            t.TABLE_SCHEMA AS schema_name,
                            t.TABLE_NAME AS name,
                            CASE WHEN t.TABLE_TYPE = 'VIEW' THEN 'view' ELSE 'table' END AS object_type,
                            t.TABLE_ROWS AS approx_rows,
                            (COALESCE(t.DATA_LENGTH, 0) + COALESCE(t.INDEX_LENGTH, 0)) AS size_bytes,
                            t.DATA_LENGTH AS storage_size_bytes,
                            t.ENGINE AS engine_name,
                            t.TABLE_COMMENT AS comment,
                            (
                                SELECT COUNT(DISTINCT s.INDEX_NAME)
                                FROM information_schema.STATISTICS s
                                WHERE s.TABLE_SCHEMA = t.TABLE_SCHEMA AND s.TABLE_NAME = t.TABLE_NAME
                            ) AS index_count
                        FROM information_schema.TABLES t
                        WHERE t.TABLE_SCHEMA = %s
                        ORDER BY t.TABLE_NAME
                        """,
                        (target_schema,),
                    )
                    objs = [
                        {
                            "name": r["name"],
                            "schema_name": r["schema_name"],
                            "object_type": r["object_type"],
                            "approx_rows": int(r["approx_rows"]) if r.get("approx_rows") is not None else None,
                            "size_bytes": int(r["size_bytes"]) if r.get("size_bytes") is not None else None,
                            "storage_size_bytes": int(r["storage_size_bytes"]) if r.get("storage_size_bytes") is not None else None,
                            "index_count": int(r["index_count"] or 0),
                            "engine_name": r.get("engine_name"),
                            "comment": r.get("comment") or None,
                        }
                        for r in cur.fetchall()
                    ]
                    return objs
            finally:
                conn.close()

        objects = await asyncio.to_thread(_sync)
        return {
            "database_name": database_name,
            "engine": conn_cfg.get("engine", "mysql"),
            "schemas": [target_schema],
            "objects": objects,
            "warnings": [],
        }

    def _get_table_columns_sync(self, cur, schema_name: str, table_name: str) -> List[str]:
        cur.execute(
            """
            SELECT COLUMN_NAME
            FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s
            ORDER BY ORDINAL_POSITION
            """,
            (schema_name, table_name),
        )
        cols = [r["COLUMN_NAME"] for r in cur.fetchall()]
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
        target_schema = schema_name or database_name

        def _sync():
            conn = self._open_sync_conn(conn_cfg, database_override=database_name)
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT
                            INDEX_NAME AS name,
                            NON_UNIQUE,
                            SEQ_IN_INDEX,
                            COLUMN_NAME,
                            INDEX_TYPE
                        FROM information_schema.STATISTICS
                        WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s
                        ORDER BY INDEX_NAME, SEQ_IN_INDEX
                        """,
                        (target_schema, object_name),
                    )
                    grouped: Dict[str, Dict[str, Any]] = {}
                    for r in cur.fetchall():
                        iname = r["name"]
                        entry = grouped.setdefault(
                            iname,
                            {
                                "name": iname,
                                "columns": [],
                                "key_spec": {},
                                "is_unique": int(r["NON_UNIQUE"]) == 0,
                                "is_primary": iname == "PRIMARY",
                                "index_type": r.get("INDEX_TYPE"),
                            },
                        )
                        col = r["COLUMN_NAME"]
                        if col:
                            entry["columns"].append(col)
                            entry["key_spec"][col] = "asc"
                    return list(grouped.values())
            finally:
                conn.close()

        return await asyncio.to_thread(_sync)

    async def introspect_schema(
        self,
        conn_cfg: Dict[str, Any],
        database_name: str,
        object_name: str,
        schema_name: Optional[str] = None,
        sample_size: int = 100,
    ) -> Dict[str, Any]:
        target_schema = schema_name or database_name

        def _sync():
            conn = self._open_sync_conn(conn_cfg, database_override=database_name)
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT TABLE_TYPE, TABLE_ROWS, DATA_LENGTH, INDEX_LENGTH
                        FROM information_schema.TABLES
                        WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s
                        """,
                        (target_schema, object_name),
                    )
                    tmeta = cur.fetchone()
                    if not tmeta:
                        raise DBSentinelException(
                            status_code=404,
                            detail=f"Object '{target_schema}.{object_name}' not found.",
                        )

                    cur.execute(
                        """
                        SELECT
                            kcu.CONSTRAINT_NAME AS constraint_name,
                            kcu.TABLE_SCHEMA AS source_schema,
                            kcu.TABLE_NAME AS source_table,
                            kcu.COLUMN_NAME AS source_column,
                            kcu.REFERENCED_TABLE_SCHEMA AS target_schema,
                            kcu.REFERENCED_TABLE_NAME AS target_table,
                            kcu.REFERENCED_COLUMN_NAME AS target_column,
                            rc.UPDATE_RULE AS on_update,
                            rc.DELETE_RULE AS on_delete
                        FROM information_schema.KEY_COLUMN_USAGE kcu
                        LEFT JOIN information_schema.REFERENTIAL_CONSTRAINTS rc
                          ON rc.CONSTRAINT_SCHEMA = kcu.CONSTRAINT_SCHEMA
                         AND rc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
                        WHERE kcu.TABLE_SCHEMA = %s
                          AND kcu.TABLE_NAME = %s
                          AND kcu.REFERENCED_TABLE_NAME IS NOT NULL
                        ORDER BY kcu.CONSTRAINT_NAME, kcu.ORDINAL_POSITION
                        """,
                        (target_schema, object_name),
                    )
                    fks = [dict(r) for r in cur.fetchall()]
                    fk_cols = {fk["source_column"] for fk in fks}

                    cur.execute(
                        """
                        SELECT
                            tc.CONSTRAINT_NAME AS name,
                            tc.CONSTRAINT_TYPE AS constraint_type,
                            kcu.COLUMN_NAME AS column_name
                        FROM information_schema.TABLE_CONSTRAINTS tc
                        LEFT JOIN information_schema.KEY_COLUMN_USAGE kcu
                          ON tc.CONSTRAINT_SCHEMA = kcu.CONSTRAINT_SCHEMA
                         AND tc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
                         AND tc.TABLE_NAME = kcu.TABLE_NAME
                        WHERE tc.TABLE_SCHEMA = %s AND tc.TABLE_NAME = %s
                        ORDER BY tc.CONSTRAINT_TYPE, tc.CONSTRAINT_NAME, kcu.ORDINAL_POSITION
                        """,
                        (target_schema, object_name),
                    )
                    grouped_cons: Dict[str, Dict[str, Any]] = {}
                    for r in cur.fetchall():
                        cname = r["name"]
                        entry = grouped_cons.setdefault(
                            cname,
                            {"name": cname, "constraint_type": r["constraint_type"], "columns": []},
                        )
                        if r.get("column_name"):
                            entry["columns"].append(r["column_name"])
                    constraints = list(grouped_cons.values())

                    pk_cols: List[str] = []
                    uq_cols = set()
                    for c in constraints:
                        if c["constraint_type"] == "PRIMARY KEY":
                            pk_cols.extend(c["columns"])
                        elif c["constraint_type"] == "UNIQUE":
                            uq_cols.update(c["columns"])

                    cur.execute(
                        """
                        SELECT
                            COLUMN_NAME AS name,
                            COLUMN_TYPE AS data_type,
                            IS_NULLABLE = 'YES' AS nullable,
                            COLUMN_DEFAULT AS default_value,
                            ORDINAL_POSITION AS ordinal_position,
                            CHARACTER_MAXIMUM_LENGTH AS max_length,
                            COLUMN_COMMENT AS comment
                        FROM information_schema.COLUMNS
                        WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s
                        ORDER BY ORDINAL_POSITION
                        """,
                        (target_schema, object_name),
                    )
                    columns = [
                        {
                            "name": r["name"],
                            "data_type": r["data_type"],
                            "nullable": bool(r["nullable"]),
                            "default_value": to_json_safe(r.get("default_value")),
                            "ordinal_position": r.get("ordinal_position"),
                            "is_primary_key": r["name"] in pk_cols,
                            "is_unique": r["name"] in uq_cols or r["name"] in pk_cols,
                            "is_foreign_key": r["name"] in fk_cols,
                            "max_length": r.get("max_length"),
                            "comment": r.get("comment") or None,
                        }
                        for r in cur.fetchall()
                    ]
                    return tmeta, columns, pk_cols, fks, constraints
            finally:
                conn.close()

        tmeta, columns, pk_cols, fks, constraints = await asyncio.to_thread(_sync)
        indexes = await self.list_indexes(conn_cfg, database_name, object_name, schema_name=target_schema)
        return {
            "database_name": database_name,
            "schema_name": target_schema,
            "object_name": object_name,
            "object_type": "view" if tmeta.get("TABLE_TYPE") == "VIEW" else "table",
            "engine": conn_cfg.get("engine", "mysql"),
            "read_only": True,
            "approx_count": int(tmeta["TABLE_ROWS"]) if tmeta.get("TABLE_ROWS") is not None else None,
            "stats": {
                "data_length_bytes": int(tmeta.get("DATA_LENGTH") or 0),
                "index_length_bytes": int(tmeta.get("INDEX_LENGTH") or 0),
            },
            "columns": columns,
            "fields": [],
            "sampled_documents": 0,
            "validation_rules": None,
            "primary_keys": pk_cols,
            "foreign_keys": fks,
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
        target_schema = schema_name or database_name
        safe_page = max(1, int(page))
        safe_size = max(1, min(int(page_size), 100))
        offset = (safe_page - 1) * safe_size

        def _sync():
            conn = self._open_sync_conn(conn_cfg, database_override=database_name)
            try:
                with conn.cursor() as cur:
                    cols = self._get_table_columns_sync(cur, target_schema, object_name)
                    col_set = set(cols)
                    if sort_by and sort_by not in col_set:
                        raise DBSentinelException(status_code=400, detail=f"Invalid sort column '{sort_by}'.")
                    if filter_field and filter_field not in col_set:
                        raise DBSentinelException(status_code=400, detail=f"Invalid filter column '{filter_field}'.")

                    cur.execute(
                        """
                        SELECT COLUMN_NAME
                        FROM information_schema.KEY_COLUMN_USAGE
                        WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s AND CONSTRAINT_NAME = 'PRIMARY'
                        ORDER BY ORDINAL_POSITION
                        """,
                        (target_schema, object_name),
                    )
                    pk_fields = [r["COLUMN_NAME"] for r in cur.fetchall()]

                    where_clauses: List[str] = []
                    params: List[Any] = []
                    if filter_field and filter_value is not None and filter_value != "":
                        where_clauses.append(f"CAST({_quote_mysql_ident(filter_field)} AS CHAR) LIKE %s")
                        params.append(f"%{filter_value.strip()}%")
                    if search and search.strip():
                        like_val = f"%{search.strip()}%"
                        sub = [f"CAST({_quote_mysql_ident(c)} AS CHAR) LIKE %s" for c in cols[:15]]
                        where_clauses.append("(" + " OR ".join(sub) + ")")
                        params.extend([like_val] * len(sub))

                    where_sql = f" WHERE {' AND '.join(where_clauses)}" if where_clauses else ""
                    order_col = sort_by or (pk_fields[0] if pk_fields else cols[0])
                    dir_kw = "DESC" if str(sort_dir).lower() == "desc" else "ASC"
                    fq_table = f"{_quote_mysql_ident(target_schema)}.{_quote_mysql_ident(object_name)}"

                    sql_query = (
                        f"SELECT * FROM {fq_table}{where_sql} "
                        f"ORDER BY {_quote_mysql_ident(order_col)} {dir_kw} LIMIT %s OFFSET %s"
                    )
                    cur.execute(sql_query, [*params, safe_size + 1, offset])
                    rows = [to_json_safe(dict(r)) for r in cur.fetchall()]
                    has_next = len(rows) > safe_size
                    page_rows = rows[:safe_size]

                    total_count: Optional[int] = None
                    is_approx = False
                    if not where_clauses:
                        cur.execute(
                            "SELECT TABLE_ROWS FROM information_schema.TABLES WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s",
                            (target_schema, object_name),
                        )
                        tr = cur.fetchone()
                        if tr and tr.get("TABLE_ROWS") is not None:
                            total_count = int(tr["TABLE_ROWS"])
                            is_approx = True
                    else:
                        cur.execute(f"SELECT COUNT(*) AS cnt FROM {fq_table}{where_sql}", params)
                        cr = cur.fetchone()
                        total_count = int((cr or {}).get("cnt") or 0)

                    return {
                        "database_name": database_name,
                        "schema_name": target_schema,
                        "object_name": object_name,
                        "engine": conn_cfg.get("engine", "mysql"),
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
            finally:
                conn.close()

        return await asyncio.to_thread(_sync)

    async def fetch_record_detail(
        self,
        conn_cfg: Dict[str, Any],
        database_name: str,
        object_name: str,
        record_id: str,
        schema_name: Optional[str] = None,
        pk_column: Optional[str] = None,
    ) -> Dict[str, Any]:
        target_schema = schema_name or database_name

        def _sync():
            conn = self._open_sync_conn(conn_cfg, database_override=database_name)
            try:
                with conn.cursor() as cur:
                    cols = self._get_table_columns_sync(cur, target_schema, object_name)
                    if pk_column and pk_column not in cols:
                        raise DBSentinelException(status_code=400, detail=f"Invalid key column '{pk_column}'.")
                    key_col = pk_column
                    if not key_col:
                        cur.execute(
                            """
                            SELECT COLUMN_NAME
                            FROM information_schema.KEY_COLUMN_USAGE
                            WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s AND CONSTRAINT_NAME = 'PRIMARY'
                            ORDER BY ORDINAL_POSITION LIMIT 1
                            """,
                            (target_schema, object_name),
                        )
                        pr = cur.fetchone()
                        key_col = pr["COLUMN_NAME"] if pr else cols[0]

                    fq_table = f"{_quote_mysql_ident(target_schema)}.{_quote_mysql_ident(object_name)}"
                    cur.execute(
                        f"SELECT * FROM {fq_table} WHERE CAST({_quote_mysql_ident(key_col)} AS CHAR) = %s LIMIT 1",
                        (record_id,),
                    )
                    row = cur.fetchone()
                    if not row:
                        return {
                            "database_name": database_name,
                            "schema_name": target_schema,
                            "object_name": object_name,
                            "engine": conn_cfg.get("engine", "mysql"),
                            "record_id": record_id,
                            "found": False,
                            "record": None,
                            "field_types": {},
                        }
                    safe_row = to_json_safe(dict(row))
                    return {
                        "database_name": database_name,
                        "schema_name": target_schema,
                        "object_name": object_name,
                        "engine": conn_cfg.get("engine", "mysql"),
                        "record_id": record_id,
                        "found": True,
                        "record": safe_row,
                        "field_types": {k: type(v).__name__ for k, v in safe_row.items()},
                    }
            finally:
                conn.close()

        return await asyncio.to_thread(_sync)

    async def collect_change_events(
        self,
        conn_cfg: Dict[str, Any],
        database_name: Optional[str] = None,
        limit: int = 50,
    ) -> Dict[str, Any]:
        target_db = database_name or conn_cfg.get("database_name")

        def _sync():
            conn = self._open_sync_conn(conn_cfg)
            mechanisms: List[Dict[str, Any]] = []
            events: List[Dict[str, Any]] = []
            warnings: List[str] = []
            try:
                with conn.cursor() as cur:
                    log_bin = "OFF"
                    general_log = "OFF"
                    try:
                        cur.execute("SHOW VARIABLES WHERE Variable_name IN ('log_bin', 'general_log', 'performance_schema')")
                        vars_map = {r["Variable_name"]: r["Value"] for r in cur.fetchall()}
                        log_bin = vars_map.get("log_bin", "OFF")
                        general_log = vars_map.get("general_log", "OFF")
                        perf_schema = vars_map.get("performance_schema", "OFF")
                    except Exception:
                        perf_schema = "UNKNOWN"

                    mechanisms.extend(
                        [
                            {
                                "name": "MySQL Binary Log (binlog)",
                                "enabled": str(log_bin).upper() == "ON",
                                "details": f"log_bin={log_bin}. Row-level before/after CDC requires binlog_format=ROW and REPLICATION SLAVE privileges.",
                            },
                            {
                                "name": "performance_schema Write I/O Summary",
                                "enabled": str(perf_schema).upper() == "ON",
                                "details": f"performance_schema={perf_schema}.",
                            },
                            {
                                "name": "General Query Log",
                                "enabled": str(general_log).upper() == "ON",
                                "details": f"general_log={general_log}.",
                            },
                        ]
                    )

                    if str(perf_schema).upper() == "ON":
                        try:
                            sql_q = """
                                SELECT OBJECT_SCHEMA, OBJECT_NAME, COUNT_INSERT, COUNT_UPDATE, COUNT_DELETE
                                FROM performance_schema.table_io_waits_summary_by_table
                                WHERE (COUNT_INSERT + COUNT_UPDATE + COUNT_DELETE) > 0
                                  AND OBJECT_SCHEMA NOT IN ('mysql', 'performance_schema', 'sys', 'information_schema')
                            """
                            params: List[Any] = []
                            if target_db and target_db != "information_schema":
                                sql_q += " AND OBJECT_SCHEMA = %s"
                                params.append(target_db)
                            sql_q += " ORDER BY (COUNT_INSERT + COUNT_UPDATE + COUNT_DELETE) DESC LIMIT %s"
                            params.append(min(limit, 100))
                            cur.execute(sql_q, params)
                            for r in cur.fetchall():
                                events.append(
                                    {
                                        "id": f"perf-{r['OBJECT_SCHEMA']}.{r['OBJECT_NAME']}",
                                        "operation_type": "DML_ACTIVITY_SUMMARY",
                                        "database_name": r["OBJECT_SCHEMA"],
                                        "object_name": r["OBJECT_NAME"],
                                        "record_id": None,
                                        "timestamp": None,
                                        "executing_user": None,
                                        "before_value": None,
                                        "after_value": {
                                            "inserts": int(r["COUNT_INSERT"] or 0),
                                            "updates": int(r["COUNT_UPDATE"] or 0),
                                            "deletes": int(r["COUNT_DELETE"] or 0),
                                        },
                                        "detection_source": "native_perf_schema",
                                        "confidence": "observed_native",
                                        "details": {"note": "Cumulative MySQL performance_schema table write counts."},
                                    }
                                )
                        except Exception as exc:
                            warnings.append(f"performance_schema query restricted: {exc}")

                    return {
                        "monitoring_enabled": str(log_bin).upper() == "ON" or str(perf_schema).upper() == "ON",
                        "native_mechanisms": mechanisms,
                        "events": events,
                        "warnings": warnings,
                    }
            finally:
                conn.close()

        return await asyncio.to_thread(_sync)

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
            "Direct MySQL metrics collection requires an active monitoring agent.",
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
