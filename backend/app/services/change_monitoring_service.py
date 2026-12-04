"""
Database Change Monitoring & Activity Service for DBSentinel.
Combines engine-native mechanisms (MongoDB oplog/profiler, PostgreSQL pg_stat/pgaudit,
MySQL performance_schema/binlog), DBSentinel audit logs, and persisted structural/count
snapshots to report genuine observed changes without fabricating unrecorded history.
"""
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from backend.app.db.mongo import get_database
from backend.app.schemas.explorer import ChangeEventItem, ChangeMonitoringResponse
from backend.app.services.connection_resolver import (
    classify_connection_error,
    resolve_connection_config,
)
from backend.app.services.database_service import database_service

logger = logging.getLogger("dbsentinel.changes")


async def _capture_live_state(conn_cfg: Dict[str, Any], database_name: Optional[str]) -> Dict[str, Any]:
    """Capture current accessible databases, tables/collections, indexes, schemas, and counts."""
    adapter = database_service.get_adapter(conn_cfg["engine"])
    disc = await adapter.discover_databases(conn_cfg)
    db_names = sorted(d["name"] for d in disc.get("databases", []) if d.get("accessible", True))

    target_dbs: List[str] = []
    if database_name and database_name in db_names:
        target_dbs = [database_name]
    elif database_name:
        target_dbs = [database_name]
    else:
        skip_sys = {"admin", "local", "config", "information_schema", "performance_schema", "sys"}
        user_dbs = [n for n in db_names if n not in skip_sys]
        target_dbs = (user_dbs or db_names)[:8]

    db_details: Dict[str, Dict[str, Any]] = {}
    for dbn in target_dbs:
        try:
            obj_res = await adapter.list_objects(conn_cfg, dbn)
            objects_map: Dict[str, Dict[str, Any]] = {}
            for obj in obj_res.get("objects", [])[:40]:
                oname = obj["name"]
                sname = obj.get("schema_name")
                key = f"{sname}.{oname}" if sname else oname
                idx_names: List[str] = []
                col_sig: Dict[str, str] = {}
                try:
                    idxs = await adapter.list_indexes(conn_cfg, dbn, oname, schema_name=sname)
                    idx_names = sorted(i["name"] for i in idxs if i.get("name"))
                except Exception:
                    pass
                try:
                    sch = await adapter.introspect_schema(
                        conn_cfg, dbn, oname, schema_name=sname, sample_size=25
                    )
                    if sch.get("columns"):
                        col_sig = {c["name"]: c["data_type"] for c in sch["columns"]}
                    elif sch.get("fields"):
                        col_sig = {f["path"]: ",".join(f.get("types", [])) for f in sch["fields"] if not f.get("is_nested") or "." not in f["path"]}
                except Exception:
                    pass

                objects_map[key] = {
                    "name": oname,
                    "schema_name": sname,
                    "object_type": obj.get("object_type", "table"),
                    "approx_rows": obj.get("approx_rows"),
                    "indexes": idx_names,
                    "schema_sig": col_sig,
                }
            db_details[dbn] = {"objects": objects_map}
        except Exception as exc:
            logger.debug("Snapshot skipped db=%s: %s", dbn, exc)

    return {"databases": db_names, "db_details": db_details}


def _diff_snapshots(
    prev_state: Dict[str, Any], curr_state: Dict[str, Any], captured_at: datetime
) -> List[Dict[str, Any]]:
    """Compute genuine structural & count changes between two real state captures."""
    events: List[Dict[str, Any]] = []
    prev_dbs = set(prev_state.get("databases", []))
    curr_dbs = set(curr_state.get("databases", []))

    for created_db in sorted(curr_dbs - prev_dbs):
        events.append(
            {
                "id": f"snap-{uuid.uuid4()}",
                "operation_type": "DATABASE_CREATE",
                "database_name": created_db,
                "object_name": None,
                "record_id": None,
                "timestamp": captured_at,
                "executing_user": None,
                "before_value": None,
                "after_value": {"database": created_db},
                "detection_source": "snapshot_diff",
                "confidence": "observed_snapshot_diff",
                "details": {"note": "Detected via state comparison against previous baseline snapshot."},
            }
        )

    for dropped_db in sorted(prev_dbs - curr_dbs):
        events.append(
            {
                "id": f"snap-{uuid.uuid4()}",
                "operation_type": "DATABASE_DROP",
                "database_name": dropped_db,
                "object_name": None,
                "record_id": None,
                "timestamp": captured_at,
                "executing_user": None,
                "before_value": {"database": dropped_db},
                "after_value": None,
                "detection_source": "snapshot_diff",
                "confidence": "observed_snapshot_diff",
                "details": {"note": "Database absent compared to previous baseline snapshot."},
            }
        )

    prev_details = prev_state.get("db_details") or {}
    curr_details = curr_state.get("db_details") or {}
    for dbn in sorted(set(prev_details.keys()) & set(curr_details.keys())):
        prev_objs = prev_details[dbn].get("objects") or {}
        curr_objs = curr_details[dbn].get("objects") or {}

        for created_obj in sorted(set(curr_objs.keys()) - set(prev_objs.keys())):
            events.append(
                {
                    "id": f"snap-{uuid.uuid4()}",
                    "operation_type": "OBJECT_CREATE",
                    "database_name": dbn,
                    "object_name": created_obj,
                    "record_id": None,
                    "timestamp": captured_at,
                    "executing_user": None,
                    "before_value": None,
                    "after_value": curr_objs[created_obj],
                    "detection_source": "snapshot_diff",
                    "confidence": "observed_snapshot_diff",
                    "details": {"object_type": curr_objs[created_obj].get("object_type")},
                }
            )

        for dropped_obj in sorted(set(prev_objs.keys()) - set(curr_objs.keys())):
            events.append(
                {
                    "id": f"snap-{uuid.uuid4()}",
                    "operation_type": "OBJECT_DROP",
                    "database_name": dbn,
                    "object_name": dropped_obj,
                    "record_id": None,
                    "timestamp": captured_at,
                    "executing_user": None,
                    "before_value": prev_objs[dropped_obj],
                    "after_value": None,
                    "detection_source": "snapshot_diff",
                    "confidence": "observed_snapshot_diff",
                    "details": {"object_type": prev_objs[dropped_obj].get("object_type")},
                }
            )

        for common_obj in sorted(set(prev_objs.keys()) & set(curr_objs.keys())):
            p_obj = prev_objs[common_obj]
            c_obj = curr_objs[common_obj]

            # Indexes diff
            p_idx = set(p_obj.get("indexes") or [])
            c_idx = set(c_obj.get("indexes") or [])
            if p_idx != c_idx:
                events.append(
                    {
                        "id": f"snap-{uuid.uuid4()}",
                        "operation_type": "INDEX_CHANGE",
                        "database_name": dbn,
                        "object_name": common_obj,
                        "record_id": None,
                        "timestamp": captured_at,
                        "executing_user": None,
                        "before_value": {"indexes": sorted(p_idx)},
                        "after_value": {"indexes": sorted(c_idx)},
                        "detection_source": "snapshot_diff",
                        "confidence": "observed_snapshot_diff",
                        "details": {
                            "added": sorted(c_idx - p_idx),
                            "removed": sorted(p_idx - c_idx),
                        },
                    }
                )

            # Schema / field structure diff
            p_sig = p_obj.get("schema_sig") or {}
            c_sig = c_obj.get("schema_sig") or {}
            if p_sig != c_sig:
                events.append(
                    {
                        "id": f"snap-{uuid.uuid4()}",
                        "operation_type": "SCHEMA_CHANGE",
                        "database_name": dbn,
                        "object_name": common_obj,
                        "record_id": None,
                        "timestamp": captured_at,
                        "executing_user": None,
                        "before_value": p_sig,
                        "after_value": c_sig,
                        "detection_source": "snapshot_diff",
                        "confidence": "observed_snapshot_diff",
                        "details": {
                            "added_fields": sorted(set(c_sig.keys()) - set(p_sig.keys())),
                            "removed_fields": sorted(set(p_sig.keys()) - set(c_sig.keys())),
                        },
                    }
                )

            # Count delta
            p_cnt = p_obj.get("approx_rows")
            c_cnt = c_obj.get("approx_rows")
            if p_cnt is not None and c_cnt is not None and p_cnt != c_cnt:
                delta = c_cnt - p_cnt
                events.append(
                    {
                        "id": f"snap-{uuid.uuid4()}",
                        "operation_type": "INSERT" if delta > 0 else "DELETE",
                        "database_name": dbn,
                        "object_name": common_obj,
                        "record_id": None,
                        "timestamp": captured_at,
                        "executing_user": None,
                        "before_value": {"approx_count": p_cnt},
                        "after_value": {"approx_count": c_cnt},
                        "detection_source": "snapshot_diff",
                        "confidence": "observed_snapshot_diff",
                        "details": {
                            "delta": delta,
                            "note": "Inferred from object record count change between baseline snapshots (not a row-level CDC event).",
                        },
                    }
                )

    return events


class ChangeMonitoringService:
    async def capture_snapshot(
        self, connection_id: str, owner_id: str, database_name: Optional[str] = None
    ) -> ChangeMonitoringResponse:
        """Capture a live state snapshot, compute diffs against the prior snapshot, and persist detected changes."""
        conn_cfg = await resolve_connection_config(connection_id, owner_id)
        db = get_database()
        snap_col = db.get_collection("explorer_snapshots")
        evt_col = db.get_collection("explorer_change_events")
        now = datetime.now(timezone.utc)

        prev_snap = await snap_col.find_one(
            {"owner_id": owner_id, "connection_id": connection_id},
            sort=[("captured_at", -1)],
        ) if hasattr(snap_col, "find_one") else None

        # Fallback sort if mock_mongo find_one ignores sort kwarg
        if not prev_snap:
            existing_snaps = (
                await snap_col.find({"owner_id": owner_id, "connection_id": connection_id})
                .sort("captured_at", -1)
                .limit(1)
                .to_list(length=1)
            )
            prev_snap = existing_snaps[0] if existing_snaps else None

        curr_state = await _capture_live_state(conn_cfg, database_name)

        diff_events: List[Dict[str, Any]] = []
        if prev_snap and prev_snap.get("state"):
            diff_events = _diff_snapshots(prev_snap["state"], curr_state, now)
            for evt in diff_events:
                await evt_col.insert_one(
                    {
                        "_id": evt["id"],
                        "owner_id": owner_id,
                        "connection_id": connection_id,
                        **evt,
                    }
                )

        snap_id = str(uuid.uuid4())
        await snap_col.insert_one(
            {
                "_id": snap_id,
                "id": snap_id,
                "owner_id": owner_id,
                "connection_id": connection_id,
                "database_name": database_name,
                "state": curr_state,
                "captured_at": now,
            }
        )

        return await self.get_change_events(
            connection_id=connection_id,
            owner_id=owner_id,
            database_name=database_name,
        )

    async def get_change_events(
        self,
        connection_id: str,
        owner_id: str,
        database_name: Optional[str] = None,
        limit: int = 50,
    ) -> ChangeMonitoringResponse:
        """Return native change monitoring events + persisted snapshot comparisons honestly labeled."""
        conn_cfg = await resolve_connection_config(connection_id, owner_id)
        adapter = database_service.get_adapter(conn_cfg["engine"])
        db = get_database()
        snap_col = db.get_collection("explorer_snapshots")
        evt_col = db.get_collection("explorer_change_events")

        native_res: Dict[str, Any] = {
            "monitoring_enabled": False,
            "native_mechanisms": [],
            "events": [],
            "warnings": [],
        }
        try:
            native_res = await adapter.collect_change_events(
                conn_cfg, database_name=database_name, limit=limit
            )
        except NotImplementedError as exc:
            native_res["warnings"].append(str(exc))
        except Exception as exc:
            _, clean_msg = classify_connection_error(exc)
            native_res["warnings"].append(clean_msg)

        # Retrieve recent snapshots metadata
        snaps = (
            await snap_col.find({"owner_id": owner_id, "connection_id": connection_id})
            .sort("captured_at", -1)
            .limit(2)
            .to_list(length=2)
        )
        last_snap_at = snaps[0].get("captured_at") if len(snaps) >= 1 else None
        prev_snap_at = snaps[1].get("captured_at") if len(snaps) >= 2 else None

        # Retrieve stored snapshot diff events
        diff_query: Dict[str, Any] = {"owner_id": owner_id, "connection_id": connection_id}
        if database_name:
            diff_query["database_name"] = database_name
        stored_diffs = (
            await evt_col.find(diff_query)
            .sort("timestamp", -1)
            .limit(limit)
            .to_list(length=limit)
        )

        combined: List[ChangeEventItem] = []
        for raw_evt in native_res.get("events", []):
            combined.append(ChangeEventItem(**raw_evt))
        for d in stored_diffs:
            combined.append(
                ChangeEventItem(
                    id=str(d.get("id") or d.get("_id")),
                    operation_type=d.get("operation_type", "CHANGE"),
                    database_name=d.get("database_name"),
                    object_name=d.get("object_name"),
                    record_id=d.get("record_id"),
                    timestamp=d.get("timestamp"),
                    executing_user=d.get("executing_user"),
                    before_value=d.get("before_value"),
                    after_value=d.get("after_value"),
                    detection_source=d.get("detection_source", "snapshot_diff"),
                    confidence=d.get("confidence", "observed_snapshot_diff"),
                    details=d.get("details") or {},
                )
            )

        monitoring_enabled = bool(native_res.get("monitoring_enabled"))
        if monitoring_enabled:
            honesty_notice = (
                "Showing observed database-native telemetry/logs alongside DBSentinel snapshot comparisons. "
                "Events are labeled by detection source (native engine vs. snapshot diff)."
            )
        else:
            honesty_notice = (
                "Native real-time change tracking (e.g., ReplicaSet oplog/change streams, pgAudit, or binlog CDC) "
                "is not currently enabled or accessible on this target. Historical pre-connection mutations are NOT fabricated; "
                "capture snapshots over time to observe structural, index, and count changes."
            )

        return ChangeMonitoringResponse(
            connection_id=connection_id,
            connection_name=conn_cfg["connection_name"],
            engine=conn_cfg["engine"],
            database_name=database_name,
            monitoring_enabled=monitoring_enabled,
            native_mechanisms=native_res.get("native_mechanisms", []),
            honesty_notice=honesty_notice,
            last_snapshot_at=last_snap_at,
            previous_snapshot_at=prev_snap_at,
            events=combined[:limit],
            warnings=native_res.get("warnings", []),
        )


change_monitoring_service = ChangeMonitoringService()
