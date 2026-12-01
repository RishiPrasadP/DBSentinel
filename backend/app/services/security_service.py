"""
Database Security & Posture Service for DBSentinel.
Multi-user isolated posture computation, security events, and audit logs (zero hardcoded demo data).
"""
import uuid
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional

from backend.app.db.mongo import get_database
from backend.app.schemas.security import (
    SecurityPostureResponse,
    SecurityFinding,
    SecurityEventResponse,
    AuditLogEntry,
)


class SecurityService:
    async def get_security_posture(self, owner_id: str) -> SecurityPostureResponse:
        db = get_database()
        db_col = db.get_collection("databases")
        srv_col = db.get_collection("servers")
        findings_col = db.get_collection("security_findings")

        evaluated_databases = await db_col.count_documents({"owner_id": owner_id})
        evaluated_servers = await srv_col.count_documents({"owner_id": owner_id})

        cursor = findings_col.find({"owner_id": owner_id})
        raw_findings = await cursor.to_list(length=500) if hasattr(cursor, "to_list") else await cursor

        findings = [
            SecurityFinding(
                id=str(f.get("id") or f.get("_id")),
                target_id=f.get("target_id"),
                target_name=f.get("target_name"),
                engine=f.get("engine"),
                check_name=f.get("check_name"),
                title=f.get("title"),
                category=f.get("category", "Configuration"),
                severity=f.get("severity", "MEDIUM"),
                status=f.get("status", "OPEN"),
                description=f.get("description", ""),
                remediation=f.get("remediation"),
                detected_at=f.get("detected_at"),
            )
            for f in raw_findings
        ]

        if evaluated_databases == 0 and not findings:
            return SecurityPostureResponse(
                overall_score=None,
                risk_level=None,
                status="NO_TARGETS",
                has_data=False,
                evaluated_databases=0,
                evaluated_servers=evaluated_servers,
                findings=[],
            )

        critical = sum(1 for f in findings if f.severity == "CRITICAL" and f.status == "OPEN")
        high = sum(1 for f in findings if f.severity == "HIGH" and f.status == "OPEN")
        medium = sum(1 for f in findings if f.severity == "MEDIUM" and f.status == "OPEN")
        low = sum(1 for f in findings if f.severity == "LOW" and f.status == "OPEN")

        score = max(0, 100 - (critical * 25 + high * 15 + medium * 8 + low * 2))

        return SecurityPostureResponse(
            overall_score=score,
            risk_level="LOW" if score >= 80 else "MEDIUM" if score >= 60 else "HIGH",
            status="HEALTHY" if score >= 80 else "WARNING",
            has_data=True,
            evaluated_databases=evaluated_databases,
            evaluated_servers=evaluated_servers,
            critical_findings=critical,
            high_findings=high,
            medium_findings=medium,
            low_findings=low,
            findings=findings,
            last_scanned_at=datetime.now(timezone.utc),
        )

    async def list_security_events(
        self, owner_id: str, limit: int = 50
    ) -> List[SecurityEventResponse]:
        db = get_database()
        events_col = db.get_collection("security_events")
        cursor = events_col.find({"owner_id": owner_id}).sort("detected_at", -1)
        docs = await cursor.to_list(length=limit) if hasattr(cursor, "to_list") else await cursor

        return [
            SecurityEventResponse(
                id=str(d.get("id") or d.get("_id")),
                event_type=d.get("event_type", "SECURITY_ALERT"),
                severity=d.get("severity", "MEDIUM"),
                target_id=d.get("target_id", ""),
                target_name=d.get("target_name", ""),
                source_ip=d.get("source_ip", ""),
                principal=d.get("principal", ""),
                description=d.get("description", ""),
                detected_at=d.get("detected_at", datetime.now(timezone.utc)),
                action_taken=d.get("action_taken"),
            )
            for d in docs
        ]

    async def list_audit_logs(
        self, owner_id: str, limit: int = 100
    ) -> List[AuditLogEntry]:
        db = get_database()
        audit_col = db.get_collection("audit_logs")
        cursor = audit_col.find({"owner_id": owner_id}).sort("timestamp", -1)
        docs = await cursor.to_list(length=limit) if hasattr(cursor, "to_list") else await cursor

        return [
            AuditLogEntry(
                id=str(d.get("id") or d.get("_id")),
                user_id=d.get("user_id"),
                user_email=d.get("user_email"),
                actor=d.get("actor") or d.get("user_email"),
                action=d.get("action", ""),
                category=d.get("category", "EVENT"),
                target_resource=d.get("target_resource"),
                database_name=d.get("database_name"),
                database_id=d.get("database_id"),
                ip_address=d.get("ip_address"),
                result=d.get("result", "SUCCESS"),
                severity=d.get("severity", "low"),
                details=d.get("details", {}),
                timestamp=d.get("timestamp"),
            )
            for d in docs
        ]

    async def log_audit_event(
        self,
        owner_id: str,
        user_email: str,
        action: str,
        target_resource: str,
        ip_address: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None,
    ) -> None:
        db = get_database()
        audit_col = db.get_collection("audit_logs")
        now = datetime.now(timezone.utc)
        doc = {
            "_id": str(uuid.uuid4()),
            "owner_id": owner_id,
            "user_id": owner_id,
            "user_email": user_email,
            "actor": user_email,
            "action": action,
            "target_resource": target_resource,
            "ip_address": ip_address,
            "details": details or {},
            "timestamp": now,
        }
        await audit_col.insert_one(doc)


security_service = SecurityService()
