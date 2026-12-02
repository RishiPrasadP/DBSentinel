"""
Metrics Collection & Aggregation Service for DBSentinel.
Strictly multi-user isolated; zero synthetic/fake fallback metrics.
"""
import uuid
from datetime import datetime, timezone, timedelta
from typing import List, Dict, Any, Optional

from backend.app.db.mongo import get_database
from backend.app.schemas.monitoring import (
    MetricDataPoint,
    MetricsAggregationResponse,
    BatchMetricsIngestRequest,
    OverviewMetricsSummary,
)


class MetricsService:
    async def ingest_metrics(
        self, payload: BatchMetricsIngestRequest, owner_id: Optional[str] = None
    ) -> Dict[str, Any]:
        db = get_database()
        metrics_col = db.get_collection("metrics")
        now = datetime.now(timezone.utc)

        docs = []
        for m in payload.metrics:
            d = m.model_dump()
            d["_id"] = str(uuid.uuid4())
            if owner_id:
                d["owner_id"] = owner_id
            d["created_at"] = now
            if not d.get("timestamp"):
                d["timestamp"] = now
            docs.append(d)

        if docs:
            await metrics_col.insert_many(docs)

        if payload.server_id:
            servers_col = db.get_collection("servers")
            flt: Dict[str, Any] = {"$or": [{"_id": payload.server_id}, {"id": payload.server_id}]}
            if owner_id:
                flt = {"$and": [flt, {"owner_id": owner_id}]}
            await servers_col.update_one(
                flt,
                {
                    "$set": {
                        "last_heartbeat": now,
                        "agent_status": "ONLINE",
                        "agentStatus": "connected",
                        "collector_connected": True,
                        "is_stale": False,
                    }
                },
            )

        return {"status": "success", "ingested_count": len(docs)}

    async def get_overview_summary(self, owner_id: str) -> OverviewMetricsSummary:
        """
        Aggregate real KPIs exclusively for the authenticated owner_id.
        Returns zeros and None telemetry until real monitoring data arrives.
        """
        db = get_database()
        db_col = db.get_collection("databases")
        servers_col = db.get_collection("servers")
        alerts_col = db.get_collection("alerts")
        sec_col = db.get_collection("security_events")

        db_cursor = db_col.find({"owner_id": owner_id})
        db_docs = await db_cursor.to_list(length=1000) if hasattr(db_cursor, "to_list") else await db_cursor

        srv_cursor = servers_col.find({"owner_id": owner_id})
        srv_docs = await srv_cursor.to_list(length=1000) if hasattr(srv_cursor, "to_list") else await srv_cursor

        active_alerts = await alerts_col.count_documents({"owner_id": owner_id, "status": "ACTIVE"})
        sec_events_count = await sec_col.count_documents({"owner_id": owner_id})

        total_dbs = len(db_docs)
        healthy_dbs = sum(1 for d in db_docs if d.get("status") == "HEALTHY")
        warning_dbs = sum(1 for d in db_docs if d.get("status") == "WARNING")
        critical_dbs = sum(1 for d in db_docs if d.get("status") == "CRITICAL")
        pending_dbs = sum(
            1 for d in db_docs if d.get("monitoring_status") == "PENDING" or d.get("status") == "PENDING"
        )

        total_servers = len(srv_docs)
        online_servers = sum(
            1 for s in srv_docs if s.get("collector_connected") or s.get("agent_status") == "ONLINE"
        )
        pending_servers = sum(1 for s in srv_docs if s.get("agent_status") == "PENDING")
        disconnected_servers = sum(1 for s in srv_docs if s.get("agent_status") == "DISCONNECTED")

        conns = [d["active_connections"] for d in db_docs if d.get("active_connections") is not None]
        latencies = [d["p95_latency_ms"] for d in db_docs if d.get("p95_latency_ms") is not None]
        cpus = [
            x
            for x in ([d.get("cpu_usage_percent") for d in db_docs] + [s.get("cpu_usage_percent") for s in srv_docs])
            if x is not None
        ]
        mems = [
            x
            for x in ([d.get("memory_usage_percent") for d in db_docs] + [s.get("ram_usage_percent") for s in srv_docs])
            if x is not None
        ]
        disks = [
            x
            for x in ([d.get("storage_usage_percent") for d in db_docs] + [s.get("disk_usage_percent") for s in srv_docs])
            if x is not None
        ]

        has_data = bool(conns or latencies or cpus or mems or disks)
        is_stale = any(bool(d.get("is_stale")) for d in db_docs) or any(bool(s.get("is_stale")) for s in srv_docs)

        return OverviewMetricsSummary(
            total_instances=total_dbs,
            healthy_instances=healthy_dbs,
            warning_instances=warning_dbs,
            critical_instances=critical_dbs,
            pending_instances=pending_dbs,
            total_servers=total_servers,
            online_servers=online_servers,
            pending_servers=pending_servers,
            disconnected_servers=disconnected_servers,
            active_alerts=active_alerts,
            security_events_count=sec_events_count,
            has_data=has_data,
            is_stale=is_stale,
            active_connections=sum(conns) if conns else None,
            avg_query_latency_ms=round(sum(latencies) / len(latencies), 2) if latencies else None,
            database_cpu_percent=round(sum(cpus) / len(cpus), 1) if cpus else None,
            memory_usage_percent=round(sum(mems) / len(mems), 1) if mems else None,
            storage_usage_percent=round(sum(disks) / len(disks), 1) if disks else None,
        )

    async def get_historical_metrics(
        self,
        owner_id: str,
        target_id: str,
        target_type: str = "database",
        metric_names: Optional[List[str]] = None,
        time_range: str = "1h",
    ) -> MetricsAggregationResponse:
        now = datetime.now(timezone.utc)
        duration_minutes = {
            "15m": 15,
            "1h": 60,
            "6h": 360,
            "24h": 1440,
            "7d": 10080,
        }.get(time_range, 60)
        start_time = now - timedelta(minutes=duration_minutes)

        db = get_database()
        metrics_col = db.get_collection("metrics")

        query: Dict[str, Any] = {
            "owner_id": owner_id,
            "timestamp": {"$gte": start_time},
        }
        if target_id and target_id != "fleet":
            query["target_id"] = target_id

        cursor = metrics_col.find(query).sort("timestamp", 1)
        raw_points = await cursor.to_list(length=1000) if hasattr(cursor, "to_list") else await cursor

        data_points = [
            MetricDataPoint(
                timestamp=p["timestamp"],
                cpu_percent=p.get("cpu_percent"),
                memory_percent=p.get("memory_percent"),
                active_connections=p.get("active_connections"),
                qps=p.get("qps"),
                latency_ms=p.get("latency_ms"),
            )
            for p in raw_points
        ]

        return MetricsAggregationResponse(
            target_id=target_id,
            target_type=target_type,
            time_range=time_range,
            start_time=start_time,
            end_time=now,
            has_data=len(data_points) > 0,
            is_stale=False,
            points=data_points,
        )


metrics_service = MetricsService()
