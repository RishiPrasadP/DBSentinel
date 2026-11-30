"""
Real-time WebSocket Connection Manager for DBSentinel.
Broadcasts live metrics, server status changes, security events, and alert notifications to UI clients.
"""
import json
import logging
from typing import List, Dict, Any
from fastapi import WebSocket, WebSocketDisconnect

logger = logging.getLogger(__name__)


class WebSocketConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
        logger.info(f"WebSocket client connected. Total clients: {len(self.active_connections)}")

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
            logger.info(f"WebSocket client disconnected. Total clients: {len(self.active_connections)}")

    async def broadcast(self, message: Dict[str, Any]):
        """
        Send JSON message to all active WebSocket subscribers.
        Automatically cleans up dropped client connections.
        """
        payload = json.dumps(message, default=str)
        dead_connections = []
        for connection in self.active_connections:
            try:
                await connection.send_text(payload)
            except Exception:
                dead_connections.append(connection)

        for dead in dead_connections:
            self.disconnect(dead)

    async def broadcast_metric_update(self, target_id: str, metric_data: Dict[str, Any]):
        await self.broadcast({
            "type": "METRIC_UPDATE",
            "target_id": target_id,
            "data": metric_data,
        })

    async def broadcast_alert(self, alert_data: Dict[str, Any]):
        await self.broadcast({
            "type": "ALERT_TRIGGERED",
            "data": alert_data,
        })


ws_manager = WebSocketConnectionManager()
