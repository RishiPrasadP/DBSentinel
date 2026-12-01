"""
Compliance & Telemetry Reports Endpoints for DBSentinel API v1.
Multi-user isolated persistence in MongoDB reports collection (zero fake pre-populated reports).
"""
import uuid
from datetime import datetime, timezone
from typing import List, Dict, Any
from fastapi import APIRouter, Depends

from backend.app.schemas.reports import ReportGenerateRequest, ReportResponse
from backend.app.core.dependencies import get_current_user, require_role
from backend.app.db.mongo import get_database

router = APIRouter()


def _owner(current_user: Dict[str, Any]) -> str:
    return str(current_user.get("id") or current_user.get("_id"))


@router.get("", response_model=List[ReportResponse])
async def list_reports(current_user: Dict[str, Any] = Depends(get_current_user)):
    db = get_database()
    reports_col = db.get_collection("reports")
    cursor = reports_col.find({"owner_id": _owner(current_user)})
    docs = await cursor.to_list(length=200) if hasattr(cursor, "to_list") else await cursor
    return [
        ReportResponse(
            id=str(d.get("id") or d.get("_id")),
            owner_id=d.get("owner_id"),
            title=d.get("title", "Report"),
            category=d.get("category", "Audit"),
            report_type=d.get("report_type", "audit"),
            description=d.get("description", ""),
            format=d.get("format", "PDF"),
            status=d.get("status", "READY"),
            download_url=d.get("download_url", ""),
            generated_at=d.get("generated_at"),
            created_at=d.get("created_at"),
        )
        for d in docs
    ]


@router.post("/generate", response_model=ReportResponse)
async def generate_report(
    payload: ReportGenerateRequest,
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin", "dba"])),
):
    owner_id = _owner(current_user)
    db = get_database()
    reports_col = db.get_collection("reports")

    rep_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    doc = {
        "_id": rep_id,
        "id": rep_id,
        "owner_id": owner_id,
        "title": payload.title,
        "category": payload.category or "Audit",
        "report_type": payload.report_type or (payload.category or "audit").lower(),
        "description": f"Generated {payload.category or payload.report_type or 'workspace'} report ({payload.date_range or 'Current'}).",
        "format": payload.format,
        "status": "READY",
        "download_url": f"/api/v1/reports/{rep_id}/download",
        "generated_at": now,
        "created_at": now,
    }
    await reports_col.insert_one(doc)
    return ReportResponse(**{k: v for k, v in doc.items() if k != "_id"})
