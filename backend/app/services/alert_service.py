"""
Alerts & Incident Management Service for DBSentinel.
Manages threshold alert rules, incident triggering, acknowledgement, and resolution workflows.
"""
import uuid
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any

from backend.app.core.exceptions import EntityNotFoundException
from backend.app.db.mongo import get_database
from backend.app.schemas.alerts import (
    AlertRuleCreateRequest,
    AlertRuleResponse,
    AlertResponse,
    AlertStatusUpdateRequest,
)


class AlertService:
    async def list_rules(self) -> List[AlertRuleResponse]:
        db = get_database()
        rules_col = db.get_collection("alert_rules")
        cursor = rules_col.find({})
        docs = await cursor.to_list(length=200) if hasattr(cursor, "to_list") else await cursor
        results: List[AlertRuleResponse] = []
        for d in docs:
            results.append(self._to_rule_response(d))
        return results

    async def create_rule(self, payload: AlertRuleCreateRequest) -> AlertRuleResponse:
        db = get_database()
        rules_col = db.get_collection("alert_rules")

        rule_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc)
        doc = {
            "_id": rule_id,
            "id": rule_id,
            "name": payload.name,
            "metric_name": payload.metric_name,
            "comparison_operator": payload.comparison_operator,
            "threshold_value": payload.threshold_value,
            "duration_seconds": payload.duration_seconds,
            "severity": payload.severity,
            "engine": payload.engine,
            "target_id": payload.target_id,
            "notification_channels": payload.notification_channels,
            "is_enabled": payload.is_enabled,
            "created_at": now,
            "updated_at": now,
        }

        await rules_col.insert_one(doc)
        return self._to_rule_response(doc)

    async def list_alerts(
        self,
        status: Optional[str] = None,
        severity: Optional[str] = None,
        target_id: Optional[str] = None,
    ) -> List[AlertResponse]:
        db = get_database()
        alerts_col = db.get_collection("alerts")
        query: Dict[str, Any] = {}
        if status:
            query["status"] = status.upper()
        if severity:
            query["severity"] = severity.upper()
        if target_id:
            query["target_id"] = target_id

        cursor = alerts_col.find(query).sort("triggered_at", -1)
        docs = await cursor.to_list(length=500) if hasattr(cursor, "to_list") else await cursor
        results: List[AlertResponse] = []
        for d in docs:
            results.append(self._to_alert_response(d))
        return results

    async def update_alert_status(self, alert_id: str, payload: AlertStatusUpdateRequest) -> AlertResponse:
        db = get_database()
        alerts_col = db.get_collection("alerts")
        now = datetime.now(timezone.utc)

        update_fields: Dict[str, Any] = {"status": payload.status}
        if payload.status == "ACKNOWLEDGED":
            update_fields["acknowledged_at"] = now
        elif payload.status == "RESOLVED":
            update_fields["resolved_at"] = now

        await alerts_col.update_one(
            {"$or": [{"_id": alert_id}, {"id": alert_id}]},
            {"$set": update_fields}
        )

        doc = await alerts_col.find_one({"$or": [{"_id": alert_id}, {"id": alert_id}]})
        if not doc:
            raise EntityNotFoundException(f"Alert with id '{alert_id}' not found")

        return self._to_alert_response(doc)

    def _to_rule_response(self, doc: Dict[str, Any]) -> AlertRuleResponse:
        return AlertRuleResponse(
            id=str(doc.get("id") or doc.get("_id")),
            name=doc.get("name", ""),
            metric_name=doc.get("metric_name", ""),
            comparison_operator=doc.get("comparison_operator", ">"),
            threshold_value=doc.get("threshold_value", 0.0),
            duration_seconds=doc.get("duration_seconds", 60),
            severity=doc.get("severity", "MEDIUM"),
            engine=doc.get("engine"),
            target_id=doc.get("target_id"),
            notification_channels=doc.get("notification_channels", ["in-app"]),
            is_enabled=doc.get("is_enabled", True),
            created_at=doc.get("created_at"),
            updated_at=doc.get("updated_at"),
        )

    def _to_alert_response(self, doc: Dict[str, Any]) -> AlertResponse:
        return AlertResponse(
            id=str(doc.get("id") or doc.get("_id")),
            rule_id=doc.get("rule_id", ""),
            rule_name=doc.get("rule_name", "High Threshold Alert"),
            target_id=doc.get("target_id", ""),
            target_name=doc.get("target_name", "Production Database"),
            target_type=doc.get("target_type", "database"),
            severity=doc.get("severity", "HIGH"),
            metric_name=doc.get("metric_name", "cpu_percent"),
            current_value=doc.get("current_value", 92.5),
            threshold_value=doc.get("threshold_value", 85.0),
            status=doc.get("status", "ACTIVE"),
            message=doc.get("message", "Metric exceeded defined operational threshold"),
            triggered_at=doc.get("triggered_at", datetime.now(timezone.utc)),
            acknowledged_at=doc.get("acknowledged_at"),
            resolved_at=doc.get("resolved_at"),
        )


alert_service = AlertService()
