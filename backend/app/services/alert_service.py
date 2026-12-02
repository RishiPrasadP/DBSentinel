"""
Alerts & Incident Management Service for DBSentinel.
Multi-user isolated alert rules and incident lifecycle.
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
    async def list_rules(self, owner_id: str) -> List[AlertRuleResponse]:
        db = get_database()
        rules_col = db.get_collection("alert_rules")
        cursor = rules_col.find({"owner_id": owner_id})
        docs = await cursor.to_list(length=200) if hasattr(cursor, "to_list") else await cursor
        return [self._to_rule_response(d) for d in docs]

    async def create_rule(
        self, payload: AlertRuleCreateRequest, owner_id: str
    ) -> AlertRuleResponse:
        db = get_database()
        rules_col = db.get_collection("alert_rules")

        rule_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc)
        doc = {
            "_id": rule_id,
            "id": rule_id,
            "owner_id": owner_id,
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
        owner_id: str,
        status: Optional[str] = None,
        severity: Optional[str] = None,
        target_id: Optional[str] = None,
    ) -> List[AlertResponse]:
        db = get_database()
        alerts_col = db.get_collection("alerts")
        query: Dict[str, Any] = {"owner_id": owner_id}
        if status:
            query["status"] = status.upper()
        if severity:
            query["severity"] = severity.upper()
        if target_id:
            query["target_id"] = target_id

        cursor = alerts_col.find(query).sort("triggered_at", -1)
        docs = await cursor.to_list(length=500) if hasattr(cursor, "to_list") else await cursor
        return [self._to_alert_response(d) for d in docs]

    async def update_alert_status(
        self, alert_id: str, payload: AlertStatusUpdateRequest, owner_id: str
    ) -> AlertResponse:
        db = get_database()
        alerts_col = db.get_collection("alerts")
        existing = await alerts_col.find_one(
            {"$and": [{"$or": [{"_id": alert_id}, {"id": alert_id}]}, {"owner_id": owner_id}]}
        )
        if not existing:
            raise EntityNotFoundException(f"Alert with id '{alert_id}' not found")

        now = datetime.now(timezone.utc)
        norm_status = payload.status.upper()
        update_fields: Dict[str, Any] = {"status": norm_status}
        if norm_status == "ACKNOWLEDGED":
            update_fields["acknowledged_at"] = now
        elif norm_status == "RESOLVED":
            update_fields["resolved_at"] = now

        await alerts_col.update_one({"_id": existing["_id"]}, {"$set": update_fields})
        doc = await alerts_col.find_one({"_id": existing["_id"]})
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
            rule_name=doc.get("rule_name", ""),
            title=doc.get("title") or doc.get("rule_name"),
            description=doc.get("description") or doc.get("message"),
            target_id=doc.get("target_id", ""),
            target_name=doc.get("target_name", ""),
            target_type=doc.get("target_type", "database"),
            severity=doc.get("severity", "MEDIUM"),
            metric_name=doc.get("metric_name"),
            current_value=doc.get("current_value"),
            threshold_value=doc.get("threshold_value"),
            status=doc.get("status", "ACTIVE"),
            message=doc.get("message", ""),
            triggered_at=doc.get("triggered_at", datetime.now(timezone.utc)),
            acknowledged_at=doc.get("acknowledged_at"),
            resolved_at=doc.get("resolved_at"),
            recommended_action=doc.get("recommended_action"),
        )


alert_service = AlertService()
