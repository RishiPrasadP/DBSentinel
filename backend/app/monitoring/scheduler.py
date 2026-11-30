"""
Background Telemetry Scheduler for DBSentinel.
Orchestrates periodic polling of registered target databases using their corresponding engine adapters.
Dispatches WebSocket notifications when thresholds are crossed.
"""
import asyncio
import logging
from typing import Optional

from backend.app.db.mongo import get_database
from backend.app.services.database_service import database_service
from backend.app.services.metrics_service import metrics_service
from backend.app.realtime.websocket import ws_manager

logger = logging.getLogger("dbsentinel_scheduler")


class TelemetryScheduler:
    def __init__(self, poll_interval_seconds: int = 15):
        self.poll_interval = poll_interval_seconds
        self._running = False
        self._task: Optional[asyncio.Task] = None

    async def start(self):
        if self._running:
            return
        self._running = True
        self._task = asyncio.create_task(self._poll_loop())
        logger.info("DBSentinel Telemetry Scheduler started")

    async def stop(self):
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        logger.info("DBSentinel Telemetry Scheduler stopped")

    async def _poll_loop(self):
        while self._running:
            try:
                await self._collect_all_targets()
            except Exception as e:
                logger.error(f"Error during periodic telemetry collection: {e}")
            await asyncio.sleep(self.poll_interval)

    async def _collect_all_targets(self):
        db = get_database()
        databases_col = db.get_collection("databases")
        cursor = databases_col.find({})
        databases = await cursor.to_list(length=100) if hasattr(cursor, "to_list") else await cursor

        for db_doc in databases:
            db_id = str(db_doc.get("id") or db_doc.get("_id"))
            engine = db_doc.get("engine", "postgresql")
            adapter = database_service.get_adapter(engine)

            try:
                metrics = await adapter.collect_metrics(
                    host=db_doc.get("host", "localhost"),
                    port=db_doc.get("port", 5432),
                    database=db_doc.get("database_name", "postgres"),
                    username=db_doc.get("username", "postgres"),
                )

                # Broadcast live telemetry update over WebSockets
                await ws_manager.broadcast_metric_update(
                    target_id=db_id,
                    metric_data=metrics.model_dump(),
                )
            except Exception as e:
                logger.debug(f"Telemetry collect skipped for {db_id}: {e}")


telemetry_scheduler = TelemetryScheduler()
