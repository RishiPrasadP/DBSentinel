"""
Users Management Endpoints for DBSentinel API v1.
RBAC administration for organization users, role assignments, and account status toggles.
"""
from typing import List, Dict, Any
from fastapi import APIRouter, Depends, status

from backend.app.schemas.auth import UserResponse
from backend.app.core.dependencies import get_current_user, require_role
from backend.app.db.mongo import get_database

router = APIRouter()


@router.get("", response_model=List[UserResponse])
async def list_users(
    current_user: Dict[str, Any] = Depends(require_role(["superadmin", "admin"])),
):
    db = get_database()
    users_col = db.get_collection("users")
    uid = str(current_user.get("id") or current_user.get("_id"))
    role = (current_user.get("role") or "").lower()
    query = {} if role in ("superadmin", "super admin") else {"$or": [{"_id": uid}, {"id": uid}]}
    cursor = users_col.find(query)
    docs = await cursor.to_list(length=200) if hasattr(cursor, "to_list") else await cursor

    return [
        UserResponse(
            id=str(d.get("id") or d.get("_id")),
            email=d.get("email"),
            full_name=d.get("full_name", d.get("fullName", "")),
            organization_name=d.get("organization_name", "Default Org"),
            role=d.get("role", "viewer"),
            is_active=d.get("is_active", True),
            is_verified=d.get("is_verified", True),
            created_at=d.get("created_at"),
        )
        for d in docs
    ]
