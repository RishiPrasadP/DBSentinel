"""
Comprehensive tests for Connection-Based Database Discovery, Interactive Explorer,
Schema/FK/Index Introspection, Paginated Records, Change Monitoring, and Security
across MongoDB, PostgreSQL, and MySQL adapters and API endpoints.
"""
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List
import pytest
from httpx import AsyncClient

from backend.app.core.security import create_jwt_token
from backend.app.db.mongo import mongo_manager
from backend.app.services.connection_resolver import parse_connection_uri
from backend.app.adapters.postgresql import PostgreSQLAdapter
from backend.app.adapters.mysql import MySQLAdapter


async def _register_test_user(async_client: AsyncClient, tag: str) -> Dict[str, Any]:
    suffix = uuid.uuid4().hex[:8]
    email = f"exp_{tag}_{suffix}@example.com"
    pw = "ExplorerPass#2026!"
    res = await async_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": f"Explorer {tag}",
            "email": email,
            "organization_name": "ExplorerOrg",
            "password": pw,
            "confirm_password": pw,
            "terms_accepted": True,
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    return {
        "email": email,
        "user": data["user"],
        "headers": {"Authorization": f"Bearer {data['access_token']}"},
    }


def test_uri_parsing_supports_all_engines_and_params():
    mg = parse_connection_uri("mongodb://mon_user:p%40ss%23word@127.0.0.1:27018/analytics?authSource=admin&tls=true")
    assert mg["engine"] == "mongodb"
    assert mg["host"] == "127.0.0.1"
    assert mg["port"] == 27018
    assert mg["username"] == "mon_user"
    assert mg["password"] == "p@ss#word"
    assert mg["database_name"] == "analytics"
    assert mg["auth_source"] == "admin"
    assert mg["ssl_enabled"] is True

    pg = parse_connection_uri("postgresql://pg_ro:secret@db.internal:5432/orders_db?sslmode=require")
    assert pg["engine"] == "postgresql"
    assert pg["port"] == 5432
    assert pg["database_name"] == "orders_db"
    assert pg["ssl_enabled"] is True

    my = parse_connection_uri("mysql://root:pw@localhost:3306/shop")
    assert my["engine"] == "mysql"
    assert my["port"] == 3306
    assert my["database_name"] == "shop"


@pytest.mark.asyncio
async def test_engine_detect_endpoint_and_security_controls(async_client: AsyncClient):
    # 1. Unauthenticated explorer request -> 401
    unauth = await async_client.get("/api/v1/explorer/connections")
    assert unauth.status_code == 401

    user_a = await _register_test_user(async_client, "secA")
    user_b = await _register_test_user(async_client, "secB")

    try:
        # 2. Detect engine from URI
        det = await async_client.post(
            "/api/v1/databases/detect-engine",
            headers=user_a["headers"],
            json={"connection_uri": "postgresql://ro:TopSecret!@127.0.0.1:5432/ledger"},
        )
        assert det.status_code == 200
        det_json = det.json()
        assert det_json["detected"] is True
        assert det_json["engine"] == "postgresql"
        assert det_json["port"] == 5432
        assert "TopSecret!" not in det.text

        # 3. Register connection with auto engine detection + secret URI
        reg_conn = await async_client.post(
            "/api/v1/databases",
            headers=user_a["headers"],
            json={
                "name": "URI Auto PG",
                "engine": "auto",
                "connection_uri": "postgresql://ro:NeverLeakThis99@127.0.0.1:59998/ledger",
            },
        )
        assert reg_conn.status_code == 201, reg_conn.text
        conn_obj = reg_conn.json()
        conn_id = conn_obj["id"]
        assert conn_obj["engine"] == "postgresql"
        assert conn_obj["has_connection_uri"] is True
        assert "NeverLeakThis99" not in reg_conn.text

        # Never leak password/URI in explorer connections list
        conns_list = await async_client.get("/api/v1/explorer/connections", headers=user_a["headers"])
        assert conns_list.status_code == 200
        assert "NeverLeakThis99" not in conns_list.text

        # 4. Multi-user isolation: User B cannot discover or explore User A's connection -> 404
        cross_disc = await async_client.get(
            f"/api/v1/explorer/{conn_id}/discover", headers=user_b["headers"]
        )
        assert cross_disc.status_code == 404

        # 5. Unreachable connection handled gracefully without 500 or secret leakage
        unreachable = await async_client.get(
            f"/api/v1/explorer/{conn_id}/discover", headers=user_a["headers"]
        )
        assert unreachable.status_code == 200
        uj = unreachable.json()
        assert uj["connection_status"] in ("unreachable", "timeout")
        assert uj["databases"] == []
        assert "NeverLeakThis99" not in unreachable.text

        # 6. Pagination limit enforcement (> 100 -> 422)
        bad_limit = await async_client.get(
            f"/api/v1/explorer/{conn_id}/databases/ledger/objects/orders/records",
            headers=user_a["headers"],
            params={"page_size": 500},
        )
        assert bad_limit.status_code == 422

        # 7. Viewer role cannot trigger authorized snapshot or discovery refresh -> 403
        viewer_id = f"viewer-{uuid.uuid4().hex[:8]}"
        await mongo_manager.get_collection("users").insert_one(
            {"_id": viewer_id, "id": viewer_id, "email": f"{viewer_id}@example.com", "role": "viewer", "is_active": True}
        )
        try:
            vtok = create_jwt_token({"sub": viewer_id, "email": f"{viewer_id}@example.com", "role": "viewer"}, 300)
            vhdr = {"Authorization": f"Bearer {vtok}"}
            assert (await async_client.post(f"/api/v1/explorer/{conn_id}/discover", headers=vhdr)).status_code == 403
            assert (await async_client.post(f"/api/v1/explorer/{conn_id}/changes/snapshot", headers=vhdr)).status_code == 403
        finally:
            await mongo_manager.get_collection("users").delete_many({"_id": viewer_id})
    finally:
        await mongo_manager.get_collection("databases").delete_many({"owner_id": user_a["user"]["id"]})
        await mongo_manager.get_collection("discovered_databases").delete_many({"owner_id": user_a["user"]["id"]})
        await mongo_manager.get_collection("users").delete_many({"email": {"$in": [user_a["email"], user_b["email"]]}})


@pytest.mark.asyncio
async def test_postgresql_adapter_discovery_schema_fk_records_and_injection_guard(
    async_client: AsyncClient, monkeypatch
):
    user = await _register_test_user(async_client, "pg")

    class FakePGCursor:
        def __init__(self, dbname: str):
            self.dbname = dbname
            self._rows: List[Dict[str, Any]] = []

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def execute(self, query, params=None):
            q = str(query)
            if "SELECT version() AS version, pg_database_size" in q:
                self._rows = [{"version": "PostgreSQL 16.3", "size_bytes": 10485760}]
            elif "SELECT version() AS version" in q:
                self._rows = [{"version": "PostgreSQL 16.3"}]
            elif "FROM pg_database d" in q:
                self._rows = [
                    {
                        "name": "app_prod",
                        "encoding": "UTF8",
                        "owner": "app_owner",
                        "accessible": True,
                        "size_bytes": 10485760,
                    }
                ]
            elif "FROM pg_namespace" in q:
                self._rows = [{"nspname": "public"}, {"nspname": "billing"}]
            elif "SELECT COUNT(*) AS cnt" in q and "FROM pg_class c" in q:
                self._rows = [{"cnt": 2}]
            elif "SUM(CASE WHEN c.relkind" in q:
                self._rows = [{"table_count": 2, "view_count": 0, "index_count": 3, "approx_rows": 42}]
            elif "EXISTS(SELECT 1 FROM pg_extension" in q and "pgaudit" in q and "wal_level" in q:
                self._rows = [{"has_pgaudit": False, "has_pg_stat_statements": True, "pg_stat_statements": True, "pgaudit": False, "wal_level": "replica", "log_statement": "none"}]
            elif "pg_total_relation_size" in q and "pg_class c" in q and "WHERE n.nspname = %s" in q:
                self._rows = [{"object_type": "table", "approx_rows": 2, "total_size_bytes": 32768, "table_size_bytes": 16384, "indexes_size_bytes": 16384}]
            elif "pg_total_relation_size" in q:
                self._rows = [
                    {"schema_name": "public", "name": "orders", "object_type": "table", "approx_rows": 2, "size_bytes": 32768, "storage_size_bytes": 16384, "index_count": 2, "comment": "Orders"},
                    {"schema_name": "public", "name": "customers", "object_type": "table", "approx_rows": 10, "size_bytes": 16384, "storage_size_bytes": 8192, "index_count": 1, "comment": None},
                ]
            elif "tc.constraint_type = 'FOREIGN KEY'" in q:
                self._rows = [
                    {
                        "constraint_name": "fk_orders_customer",
                        "source_schema": "public",
                        "source_table": "orders",
                        "source_column": "customer_id",
                        "target_schema": "public",
                        "target_table": "customers",
                        "target_column": "id",
                        "on_update": "NO ACTION",
                        "on_delete": "CASCADE",
                    }
                ]
            elif "FROM pg_constraint con" in q:
                self._rows = [
                    {"name": "orders_pkey", "constraint_type": "PRIMARY KEY", "definition": "PRIMARY KEY (id)", "columns": ["id"]},
                    {"name": "fk_orders_customer", "constraint_type": "FOREIGN KEY", "definition": "FOREIGN KEY (customer_id) REFERENCES customers(id)", "columns": ["customer_id"]},
                ]
            elif "FROM information_schema.columns" in q and "ordinal_position" in q and "udt_name" in q:
                self._rows = [
                    {"name": "id", "data_type": "integer", "udt_name": "int4", "nullable": False, "default_value": "nextval('orders_id_seq')", "ordinal_position": 1, "max_length": None, "comment": None},
                    {"name": "customer_id", "data_type": "integer", "udt_name": "int4", "nullable": False, "default_value": None, "ordinal_position": 2, "max_length": None, "comment": None},
                    {"name": "status", "data_type": "character varying", "udt_name": "varchar", "nullable": False, "default_value": None, "ordinal_position": 3, "max_length": 32, "comment": None},
                ]
            elif "FROM information_schema.columns" in q:
                self._rows = [{"column_name": "id"}, {"column_name": "customer_id"}, {"column_name": "status"}]
            elif "tc.constraint_type = 'PRIMARY KEY'" in q:
                self._rows = [{"column_name": "id"}]
            elif "FROM pg_index ix" in q:
                self._rows = [
                    {"name": "orders_pkey", "is_unique": True, "is_primary": True, "index_type": "btree", "size_bytes": 16384, "definition": "CREATE UNIQUE INDEX orders_pkey ON public.orders USING btree (id)", "columns": ["id"]}
                ]
            elif "pg_stat_user_tables" in q:
                self._rows = [
                    {"schemaname": "public", "relname": "orders", "n_tup_ins": 2, "n_tup_upd": 1, "n_tup_del": 0, "last_activity": datetime(2026, 12, 3, tzinfo=timezone.utc)}
                ]
            elif "SELECT * FROM" in q and "WHERE CAST" in q:
                self._rows = [{"id": 101, "customer_id": 7, "status": "paid"}]
            elif "SELECT * FROM" in q:
                self._rows = [
                    {"id": 101, "customer_id": 7, "status": "paid"},
                    {"id": 102, "customer_id": 8, "status": "pending"},
                ]
            elif "reltuples" in q:
                self._rows = [{"approx": 2}]
            else:
                self._rows = []

        async def fetchone(self):
            return self._rows[0] if self._rows else None

        async def fetchall(self):
            return list(self._rows)

    class FakePGConn:
        def __init__(self, dbname: str):
            self.dbname = dbname

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        def cursor(self):
            return FakePGCursor(self.dbname)

    async def fake_pg_connect(self, conn_cfg, database_override=None):
        return FakePGConn(database_override or conn_cfg.get("database_name") or "app_prod")

    monkeypatch.setattr(PostgreSQLAdapter, "_connect", fake_pg_connect)

    try:
        create_res = await async_client.post(
            "/api/v1/databases",
            headers=user["headers"],
            json={
                "name": "Fake PG Connection",
                "engine": "postgresql",
                "host": "127.0.0.1",
                "port": 5432,
                "database_name": "app_prod",
                "username": "pg_ro",
                "password": "PgSecret#1",
            },
        )
        assert create_res.status_code == 201
        cid = create_res.json()["id"]

        disc = (await async_client.post(f"/api/v1/explorer/{cid}/discover", headers=user["headers"])).json()
        assert disc["connection_status"] == "connected"
        assert disc["databases"][0]["name"] == "app_prod"
        assert disc["databases"][0]["schemas"] == ["public", "billing"]

        objs = (await async_client.get(f"/api/v1/explorer/{cid}/databases/app_prod/objects", headers=user["headers"])).json()
        assert len(objs["objects"]) == 2

        sch = (
            await async_client.get(
                f"/api/v1/explorer/{cid}/databases/app_prod/objects/orders/schema",
                headers=user["headers"],
                params={"schema": "public"},
            )
        ).json()
        assert sch["primary_keys"] == ["id"]
        assert len(sch["foreign_keys"]) == 1
        assert sch["foreign_keys"][0]["target_table"] == "customers"
        assert len(sch["indexes"]) == 1

        recs = (
            await async_client.get(
                f"/api/v1/explorer/{cid}/databases/app_prod/objects/orders/records",
                headers=user["headers"],
                params={"schema": "public", "page": 1, "page_size": 10},
            )
        ).json()
        assert len(recs["records"]) == 2

        detail = (
            await async_client.get(
                f"/api/v1/explorer/{cid}/databases/app_prod/objects/orders/records/101",
                headers=user["headers"],
                params={"schema": "public"},
            )
        ).json()
        assert detail["found"] is True
        assert detail["record"]["status"] == "paid"

        # SQL injection column name rejected cleanly via catalog verification
        inj = await async_client.get(
            f"/api/v1/explorer/{cid}/databases/app_prod/objects/orders/records",
            headers=user["headers"],
            params={"schema": "public", "sort_by": "id; DROP TABLE orders;--"},
        )
        assert inj.status_code == 400

        chg = (
            await async_client.get(
                f"/api/v1/explorer/{cid}/changes",
                headers=user["headers"],
                params={"database_name": "app_prod"},
            )
        ).json()
        assert any(e["detection_source"] == "native_pg_stat" for e in chg["events"])
    finally:
        await mongo_manager.get_collection("databases").delete_many({"owner_id": user["user"]["id"]})
        await mongo_manager.get_collection("discovered_databases").delete_many({"owner_id": user["user"]["id"]})
        await mongo_manager.get_collection("users").delete_many({"email": user["email"]})


@pytest.mark.asyncio
async def test_mysql_adapter_discovery_schema_and_records(async_client: AsyncClient, monkeypatch):
    user = await _register_test_user(async_client, "mysql")

    class FakeMySQLCursor:
        def __init__(self):
            self._rows: List[Dict[str, Any]] = []

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def execute(self, query, params=None):
            q = str(query)
            if "SELECT VERSION()" in q:
                self._rows = [{"ver": "8.0.36-MySQL"}]
            elif "FROM information_schema.SCHEMATA" in q:
                self._rows = [{"name": "shop_db", "encoding": "utf8mb4", "object_count": 1, "size_bytes": 65536}]
            elif "information_schema.TABLES" in q and "SUM(" in q:
                self._rows = [{"table_count": 1, "view_count": 0, "size_bytes": 65536, "approx_rows": 5}]
            elif "information_schema.TABLES" in q and "ENGINE AS engine_name" in q:
                self._rows = [{"schema_name": "shop_db", "name": "products", "object_type": "table", "approx_rows": 5, "size_bytes": 65536, "storage_size_bytes": 49152, "engine_name": "InnoDB", "comment": "", "index_count": 1}]
            elif "SELECT TABLE_TYPE, TABLE_ROWS" in q:
                self._rows = [{"TABLE_TYPE": "BASE TABLE", "TABLE_ROWS": 5, "DATA_LENGTH": 49152, "INDEX_LENGTH": 16384}]
            elif "REFERENCED_TABLE_NAME IS NOT NULL" in q:
                self._rows = []
            elif "FROM information_schema.TABLE_CONSTRAINTS" in q:
                self._rows = [{"name": "PRIMARY", "constraint_type": "PRIMARY KEY", "column_name": "sku"}]
            elif "COLUMN_TYPE AS data_type" in q:
                self._rows = [
                    {"name": "sku", "data_type": "varchar(32)", "nullable": 0, "default_value": None, "ordinal_position": 1, "max_length": 32, "comment": ""},
                    {"name": "price", "data_type": "decimal(10,2)", "nullable": 0, "default_value": "0.00", "ordinal_position": 2, "max_length": None, "comment": ""},
                ]
            elif "SELECT COLUMN_NAME" in q and "CONSTRAINT_NAME = 'PRIMARY'" in q:
                self._rows = [{"COLUMN_NAME": "sku"}]
            elif "SELECT COLUMN_NAME" in q:
                self._rows = [{"COLUMN_NAME": "sku"}, {"COLUMN_NAME": "price"}]
            elif "FROM information_schema.STATISTICS" in q and "INDEX_NAME AS name" in q:
                self._rows = [{"name": "PRIMARY", "NON_UNIQUE": 0, "SEQ_IN_INDEX": 1, "COLUMN_NAME": "sku", "INDEX_TYPE": "BTREE"}]
            elif "COUNT(DISTINCT CONCAT" in q:
                self._rows = [{"idx_count": 1}]
            elif "SHOW VARIABLES" in q:
                self._rows = [{"Variable_name": "log_bin", "Value": "OFF"}, {"Variable_name": "performance_schema", "Value": "ON"}]
            elif "table_io_waits_summary_by_table" in q:
                self._rows = [{"OBJECT_SCHEMA": "shop_db", "OBJECT_NAME": "products", "COUNT_INSERT": 5, "COUNT_UPDATE": 0, "COUNT_DELETE": 0}]
            elif "SELECT * FROM" in q:
                self._rows = [{"sku": "SKU-001", "price": 19.99}]
            elif "TABLE_ROWS FROM information_schema.TABLES" in q:
                self._rows = [{"TABLE_ROWS": 5}]
            else:
                self._rows = []

        def fetchone(self):
            return self._rows[0] if self._rows else None

        def fetchall(self):
            return list(self._rows)

    class FakeMySQLConn:
        def cursor(self):
            return FakeMySQLCursor()

        def close(self):
            pass

    monkeypatch.setattr(MySQLAdapter, "_open_sync_conn", lambda self, conn_cfg, database_override=None: FakeMySQLConn())

    try:
        create_res = await async_client.post(
            "/api/v1/databases",
            headers=user["headers"],
            json={
                "name": "Fake MySQL",
                "engine": "mysql",
                "host": "127.0.0.1",
                "port": 3306,
                "database_name": "shop_db",
                "username": "my_ro",
                "password": "MySecret#1",
            },
        )
        assert create_res.status_code == 201
        cid = create_res.json()["id"]

        disc = (await async_client.post(f"/api/v1/explorer/{cid}/discover", headers=user["headers"])).json()
        assert disc["databases"][0]["name"] == "shop_db"

        sch = (
            await async_client.get(
                f"/api/v1/explorer/{cid}/databases/shop_db/objects/products/schema",
                headers=user["headers"],
            )
        ).json()
        assert sch["primary_keys"] == ["sku"]
        assert len(sch["columns"]) == 2

        recs = (
            await async_client.get(
                f"/api/v1/explorer/{cid}/databases/shop_db/objects/products/records",
                headers=user["headers"],
            )
        ).json()
        assert recs["records"][0]["sku"] == "SKU-001"
    finally:
        await mongo_manager.get_collection("databases").delete_many({"owner_id": user["user"]["id"]})
        await mongo_manager.get_collection("discovered_databases").delete_many({"owner_id": user["user"]["id"]})
        await mongo_manager.get_collection("users").delete_many({"email": user["email"]})


@pytest.mark.asyncio
async def test_mongodb_live_discovery_explorer_and_change_snapshots(async_client: AsyncClient):
    """Full live end-to-end MongoDB test when connected to actual MongoDB at localhost:27017."""
    if not mongo_manager.is_connected or mongo_manager.client is None:
        pytest.skip("Requires live MongoDB connection (run outside network-blocked sandbox).")

    user = await _register_test_user(async_client, "mglive")
    test_db_name = f"dbsentinel_exp_test_{uuid.uuid4().hex[:6]}"
    target_db = mongo_manager.client[test_db_name]

    try:
        # Seed collection with validation rules, nested objects/arrays, secondary index, and documents
        await target_db.create_collection(
            "orders",
            validator={
                "$jsonSchema": {
                    "bsonType": "object",
                    "required": ["order_no", "status"],
                    "properties": {"order_no": {"bsonType": "string"}, "status": {"bsonType": "string"}},
                }
            },
        )
        await target_db["orders"].create_index([("status", 1), ("total", -1)], name="status_total_idx")
        docs = [
            {
                "order_no": f"ORD-{i:03d}",
                "status": "paid" if i % 2 == 0 else "pending",
                "total": 100.0 + i * 10,
                "customer": {"id": i, "tier": "enterprise"},
                "items": [{"sku": f"SKU-{i}", "qty": i + 1}],
                "created_at": datetime.now(timezone.utc),
            }
            for i in range(12)
        ]
        await target_db["orders"].insert_many(docs)

        # Register MongoDB connection using connection_uri and engine="auto"
        reg_res = await async_client.post(
            "/api/v1/databases",
            headers=user["headers"],
            json={
                "name": "Local Mongo Live",
                "engine": "auto",
                "connection_uri": f"mongodb://localhost:27017/{test_db_name}",
            },
        )
        assert reg_res.status_code == 201, reg_res.text
        cid = reg_res.json()["id"]
        assert reg_res.json()["engine"] == "mongodb"

        # Test connection
        tc = await async_client.post(
            "/api/v1/databases/test-connection",
            headers=user["headers"],
            json={"engine": "auto", "connection_uri": f"mongodb://localhost:27017/{test_db_name}"},
        )
        assert tc.status_code == 200
        assert tc.json()["success"] is True

        # Discover databases
        disc = (await async_client.post(f"/api/v1/explorer/{cid}/discover", headers=user["headers"])).json()
        assert disc["connection_status"] == "connected"
        assert any(d["name"] == test_db_name for d in disc["databases"])

        # Overview + Objects
        ov = (await async_client.get(f"/api/v1/explorer/{cid}/databases/{test_db_name}/overview", headers=user["headers"])).json()
        assert ov["collection_count"] >= 1
        objs = (await async_client.get(f"/api/v1/explorer/{cid}/databases/{test_db_name}/objects", headers=user["headers"])).json()
        orders_obj = next(o for o in objs["objects"] if o["name"] == "orders")
        assert orders_obj["has_validation_rules"] is True

        # Schema introspection (nested objects, arrays, validation rules, indexes)
        sch = (
            await async_client.get(
                f"/api/v1/explorer/{cid}/databases/{test_db_name}/objects/orders/schema",
                headers=user["headers"],
            )
        ).json()
        paths = {f["path"] for f in sch["fields"]}
        assert {"_id", "order_no", "customer", "items"}.issubset(paths)
        assert sch["validation_rules"] is not None
        assert any(ix["name"] == "status_total_idx" for ix in sch["indexes"])

        # Paginated records + single document inspection
        recs = (
            await async_client.get(
                f"/api/v1/explorer/{cid}/databases/{test_db_name}/objects/orders/records",
                headers=user["headers"],
                params={"page": 1, "page_size": 5, "filter_field": "status", "filter_value": "paid"},
            )
        ).json()
        assert len(recs["records"]) == 5
        assert recs["has_next"] is True
        first_id = recs["records"][0]["_id"]

        detail = (
            await async_client.get(
                f"/api/v1/explorer/{cid}/databases/{test_db_name}/objects/orders/records/{first_id}",
                headers=user["headers"],
            )
        ).json()
        assert detail["found"] is True
        assert detail["record"]["_id"] == first_id
        assert "$where" not in detail["record"]

        # Reject invalid Mongo operator field
        bad_field = await async_client.get(
            f"/api/v1/explorer/{cid}/databases/{test_db_name}/objects/orders/records",
            headers=user["headers"],
            params={"filter_field": "$where"},
        )
        assert bad_field.status_code == 400

        # Change monitoring: Baseline snapshot -> mutate DB -> second snapshot -> real observed diffs
        snap1 = await async_client.post(
            f"/api/v1/explorer/{cid}/changes/snapshot",
            headers=user["headers"],
            params={"database_name": test_db_name},
        )
        assert snap1.status_code == 200
        assert "honesty_notice" in snap1.json()

        await target_db["invoices"].insert_one({"invoice_no": "INV-1", "amount": 50})
        await target_db["orders"].insert_one({"order_no": "ORD-999", "status": "paid", "total": 500})

        snap2 = await async_client.post(
            f"/api/v1/explorer/{cid}/changes/snapshot",
            headers=user["headers"],
            params={"database_name": test_db_name},
        )
        assert snap2.status_code == 200
        ops = {(e["operation_type"], e["object_name"], e["detection_source"]) for e in snap2.json()["events"]}
        assert ("OBJECT_CREATE", "invoices", "snapshot_diff") in ops
        assert ("INSERT", "orders", "snapshot_diff") in ops
    finally:
        await mongo_manager.client.drop_database(test_db_name)
        uid = user["user"]["id"]
        await mongo_manager.get_collection("databases").delete_many({"owner_id": uid})
        await mongo_manager.get_collection("discovered_databases").delete_many({"owner_id": uid})
        await mongo_manager.get_collection("explorer_snapshots").delete_many({"owner_id": uid})
        await mongo_manager.get_collection("explorer_change_events").delete_many({"owner_id": uid})
        await mongo_manager.get_collection("users").delete_many({"email": user["email"]})
