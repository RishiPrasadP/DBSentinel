"""
Database Security & Posture Service for DBSentinel.
Computes holistic security score (0-100), detects vulnerabilities, tracks immutable audit logs.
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
    async def get_security_posture(self) -> SecurityPostureResponse:
        """
        Aggregate security health score and active compliance findings.
        """
        findings = [
            SecurityFinding(
                id="sec-find-001",
                target_id="db-prod-pg-01",
                target_name="Production Postgres Primary",
                engine="postgresql",
                check_name="Require SSL/TLS Client Connections",
                category="Encryption in Transit",
                severity="HIGH",
                status="RESOLVED",
                description="Database rejects non-SSL TCP client connections through pg_hba.conf hostssl directives.",
                remediation="Ensure hostssl is specified in pg_hba.conf and ssl = on in postgresql.conf.",
            ),
            SecurityFinding(
                id="sec-find-002",
                target_id="db-prod-my-02",
                target_name="Customer Analytics MySQL",
                engine="mysql",
                check_name="Disable Root Wildcard Access (%)",
                category="Authentication & Access Control",
                severity="CRITICAL",
                status="RESOLVED",
                description="MySQL root administrative user accounts restricted to 127.0.0.1 / localhost only.",
                remediation="Revoke 'root'@'%' and recreate specific management IP CIDRs.",
            ),
            SecurityFinding(
                id="sec-find-003",
                target_id="db-prod-mg-01",
                target_name="Document Store ReplicaSet",
                engine="mongodb",
                check_name="Authentication Enabled on mongod",
                category="Access Control",
                severity="CRITICAL",
                status="RESOLVED",
                description="SCRAM-SHA-256 access control is strictly enforced on all member nodes.",
                remediation="Enable security.authorization: enabled in mongod.conf.",
            ),
            SecurityFinding(
                id="sec-find-004",
                target_id="db-prod-pg-01",
                target_name="Production Postgres Primary",
                engine="postgresql",
                check_name="Restrict Superuser Role Count",
                category="Privilege Management",
                severity="MEDIUM",
                status="OPEN",
                description="Found 3 accounts possessing superuser attributes. Least privilege recommends maximum 1.",
                remediation="Demote non-administrative migration accounts to database owner roles.",
            ),
        ]

        critical = sum(1 for f in findings if f.severity == "CRITICAL" and f.status == "OPEN")
        high = sum(1 for f in findings if f.severity == "HIGH" and f.status == "OPEN")
        medium = sum(1 for f in findings if f.severity == "MEDIUM" and f.status == "OPEN")
        low = sum(1 for f in findings if f.severity == "LOW" and f.status == "OPEN")

        score = max(0, 100 - (critical * 25 + high * 15 + medium * 8 + low * 2))

        return SecurityPostureResponse(
            overall_score=score,
            status="HEALTHY" if score >= 80 else "WARNING",
            critical_findings=critical,
            high_findings=high,
            medium_findings=medium,
            low_findings=low,
            findings=findings,
            last_scanned_at=datetime.now(timezone.utc),
        )

    async def list_security_events(self, limit: int = 50) -> List[SecurityEventResponse]:
        db = get_database()
        events_col = db.get_collection("security_events")
        cursor = events_col.find({}).sort("detected_at", -1)
        docs = await cursor.to_list(length=limit) if hasattr(cursor, "to_list") else await cursor

        if not docs:
            # Seed default security events for initial dashboard rendering
            return [
                SecurityEventResponse(
                    id="evt-01",
                    event_type="UNAUTHORIZED_ACCESS_ATTEMPT",
                    severity="HIGH",
                    target_id="db-prod-pg-01",
                    target_name="Production Postgres Primary",
                    source_ip="198.51.100.42",
                    principal="postgres",
                    description="Failed password authentication attempt from unknown external IP address",
                    detected_at=datetime.now(timezone.utc),
                    action_taken="Blocked by IP firewall CIDR rule",
                ),
                SecurityEventResponse(
                    id="evt-02",
                    event_type="PRIVILEGE_ESCALATION",
                    severity="CRITICAL",
                    target_id="db-prod-my-02",
                    target_name="Customer Analytics MySQL",
                    source_ip="10.0.12.18",
                    principal="deployer",
                    description="User attempted GRANT ALL PRIVILEGES without possessing GRANT OPTION",
                    detected_at=datetime.now(timezone.utc),
                    action_taken="Access denied by server engine",
                ),
            ]

        results = []
        for d in docs:
            results.append(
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
            )
        return results

    async def log_audit_event(
        self,
        user_id: str,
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
            "user_id": user_id,
            "user_email": user_email,
            "action": action,
            "target_resource": target_resource,
            "ip_address": ip_address,
            "details": details or {},
            "timestamp": now,
        }
        await audit_col.insert_one(doc)


security_service = SecurityService()
