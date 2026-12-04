from typing import List, Optional
from fastapi import Depends, HTTPException, Header, status
from backend.app.db.mongo import mongo_manager
from backend.app.core.security import decode_token
from backend.app.core.exceptions import AuthenticationException, AuthorizationException

async def get_current_user(authorization: Optional[str] = Header(None)) -> dict:
    """Dependency to validate JWT Bearer token and retrieve user from MongoDB."""
    if not authorization or not authorization.startswith("Bearer "):
        raise AuthenticationException("Missing or malformed Authorization header with Bearer token.")

    token = authorization.split(" ")[1]
    try:
        payload = decode_token(token, expected_scope="access")
        user_id = payload.get("sub")
        if not user_id:
            raise AuthenticationException("Token missing user subject.")
    except Exception as e:
        raise AuthenticationException(f"Token invalid or expired: {str(e)}")

    users_col = mongo_manager.get_collection("users")
    user = await users_col.find_one({"id": user_id})
    if not user:
        # Also check _id
        user = await users_col.find_one({"_id": user_id})

    if not user:
        raise AuthenticationException("User account associated with token was not found.")

    if not user.get("is_active", True):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User account is deactivated.")

    # Remove sensitive hashed password from request context
    user.pop("hashed_password", None)
    return user

def require_role(allowed_roles: List[str]):
    """Role-based authorization dependency factory."""
    allowed_lower = {r.lower() for r in allowed_roles}

    async def role_checker(current_user: dict = Depends(get_current_user)) -> dict:
        user_role = (current_user.get("role") or "Viewer").lower()
        if user_role in ("superadmin", "super admin") or user_role in allowed_lower:
            return current_user
        if user_role not in allowed_lower:
            raise AuthorizationException(
                f"Action requires one of the following roles: {', '.join(allowed_roles)}. Current role: {current_user.get('role')}"
            )
        return current_user

    return role_checker
