"""
Authentication Service for DBSentinel.
Handles user registration, login, token refresh, password resets, and session validation.
"""
import uuid
from datetime import datetime, timezone
from typing import Optional, Dict, Any

from backend.app.core.config import settings
from backend.app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    create_refresh_token,
    decode_token,
)
from backend.app.core.exceptions import (
    AuthenticationException,
    EntityAlreadyExistsException,
    EntityNotFoundException,
)
from backend.app.db.mongo import get_database
from backend.app.schemas.auth import (
    UserRegisterRequest,
    UserLoginRequest,
    TokenResponse,
    RefreshTokenRequest,
    ForgotPasswordRequest,
    ResetPasswordRequest,
    UserResponse,
)


class AuthService:
    def __init__(self):
        pass

    async def register_user(self, payload: UserRegisterRequest) -> TokenResponse:
        db = get_database()
        users_col = db.get_collection("users")

        # Check existing user
        existing = await users_col.find_one({"email": payload.email.lower()})
        if existing:
            raise EntityAlreadyExistsException("A user with this email address already exists")

        # Password matching check
        if payload.password != payload.confirm_password:
            raise AuthenticationException("Password and confirmation password do not match")

        user_id = str(uuid.uuid4())
        hashed_pw = hash_password(payload.password)
        now = datetime.now(timezone.utc)

        user_doc = {
            "_id": user_id,
            "id": user_id,
            "email": payload.email.lower(),
            "full_name": payload.full_name,
            "organization_name": payload.organization_name or "Default Org",
            "hashed_password": hashed_pw,
            "role": "admin",  # Self-registered tenant gets admin role in their organization
            "is_active": True,
            "is_verified": True,  # Auto-verify in development / can be hooked to email workflow
            "created_at": now,
            "updated_at": now,
        }

        await users_col.insert_one(user_doc)

        token_data = {"sub": user_id, "email": user_doc["email"], "role": user_doc["role"]}
        access_token = create_access_token(token_data)
        refresh_token = create_refresh_token(token_data)

        user_resp = UserResponse(
            id=user_id,
            email=user_doc["email"],
            full_name=user_doc["full_name"],
            organization_name=user_doc["organization_name"],
            role=user_doc["role"],
            is_active=user_doc["is_active"],
            is_verified=user_doc["is_verified"],
            created_at=user_doc["created_at"],
        )

        return TokenResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            expires_in=settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            user=user_resp,
        )

    async def login_user(self, payload: UserLoginRequest) -> TokenResponse:
        db = get_database()
        users_col = db.get_collection("users")

        user_doc = await users_col.find_one({"email": payload.email.lower()})
        if not user_doc:
            raise AuthenticationException("Invalid email or password")

        if not user_doc.get("is_active", True):
            raise AuthenticationException("User account is inactive or disabled")

        if not verify_password(payload.password, user_doc.get("hashed_password", "")):
            raise AuthenticationException("Invalid email or password")

        user_id = user_doc.get("id") or str(user_doc.get("_id"))
        token_data = {"sub": user_id, "email": user_doc["email"], "role": user_doc.get("role", "viewer")}
        access_token = create_access_token(token_data)
        refresh_token = create_refresh_token(token_data)

        user_resp = UserResponse(
            id=user_id,
            email=user_doc["email"],
            full_name=user_doc.get("full_name", user_doc.get("fullName", "")),
            organization_name=user_doc.get("organization_name", "Default Org"),
            role=user_doc.get("role", "viewer"),
            is_active=user_doc.get("is_active", True),
            is_verified=user_doc.get("is_verified", True),
            created_at=user_doc.get("created_at", datetime.now(timezone.utc)),
        )

        return TokenResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            expires_in=settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            user=user_resp,
        )

    async def refresh_access_token(self, payload: RefreshTokenRequest) -> TokenResponse:
        payload_data = decode_token(payload.refresh_token)
        if not payload_data or payload_data.get("type") != "refresh":
            raise AuthenticationException("Invalid or expired refresh token")

        user_id = payload_data.get("sub")
        db = get_database()
        users_col = db.get_collection("users")
        user_doc = await users_col.find_one({"$or": [{"_id": user_id}, {"id": user_id}]})

        if not user_doc or not user_doc.get("is_active", True):
            raise AuthenticationException("User no longer exists or is disabled")

        token_data = {"sub": user_id, "email": user_doc["email"], "role": user_doc.get("role", "viewer")}
        new_access_token = create_access_token(token_data)
        new_refresh_token = create_refresh_token(token_data)

        user_resp = UserResponse(
            id=user_id,
            email=user_doc["email"],
            full_name=user_doc.get("full_name", user_doc.get("fullName", "")),
            organization_name=user_doc.get("organization_name", "Default Org"),
            role=user_doc.get("role", "viewer"),
            is_active=user_doc.get("is_active", True),
            is_verified=user_doc.get("is_verified", True),
            created_at=user_doc.get("created_at", datetime.now(timezone.utc)),
        )

        return TokenResponse(
            access_token=new_access_token,
            refresh_token=new_refresh_token,
            token_type="bearer",
            expires_in=settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            user=user_resp,
        )

    async def request_password_reset(self, payload: ForgotPasswordRequest) -> Dict[str, str]:
        db = get_database()
        users_col = db.get_collection("users")
        user_doc = await users_col.find_one({"email": payload.email.lower()})
        if not user_doc:
            # Return uniform message to prevent user enumeration
            return {"message": "If this email is registered, password reset instructions have been sent."}

        reset_token = str(uuid.uuid4())
        await users_col.update_one(
            {"_id": user_doc["_id"]},
            {"$set": {"reset_token": reset_token, "reset_token_expires_at": datetime.now(timezone.utc)}}
        )
        return {"message": "If this email is registered, password reset instructions have been sent."}

    async def reset_password(self, payload: ResetPasswordRequest) -> Dict[str, str]:
        if payload.new_password != payload.confirm_password:
            raise AuthenticationException("New password and confirm password do not match")

        db = get_database()
        users_col = db.get_collection("users")
        user_doc = await users_col.find_one({"reset_token": payload.token})
        if not user_doc:
            raise AuthenticationException("Invalid or expired password reset token")

        hashed_pw = hash_password(payload.new_password)
        await users_col.update_one(
            {"_id": user_doc["_id"]},
            {
                "$set": {"hashed_password": hashed_pw, "updated_at": datetime.now(timezone.utc)},
                "$unset": {"reset_token": "", "reset_token_expires_at": ""},
            }
        )
        return {"message": "Password has been successfully reset. Please log in with your new password."}


auth_service = AuthService()
