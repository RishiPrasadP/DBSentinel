"""
Authentication Service for DBSentinel.
Handles user registration, login, token refresh, password resets, and session validation.
"""
import logging
import uuid
from datetime import datetime, timezone
from typing import Optional, Dict, Any
from pymongo.errors import DuplicateKeyError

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
    DBSentinelException,
    EntityAlreadyExistsException,
    EntityNotFoundException,
)
from backend.app.db.mongo import get_database
from backend.app.services.security_service import security_service
from backend.app.schemas.auth import (
    UserRegisterRequest,
    UserLoginRequest,
    TokenResponse,
    RefreshTokenRequest,
    ForgotPasswordRequest,
    ResetPasswordRequest,
    UserResponse,
)

logger = logging.getLogger("dbsentinel.auth")


def _mask_email(email: str) -> str:
    if "@" not in email:
        return "***"
    local, domain = email.split("@", 1)
    prefix = local[:2] if len(local) >= 2 else local[:1]
    return f"{prefix}***@{domain}"


async def _record_auth_audit(
    user_id: str,
    user_email: str,
    action: str,
    details: Optional[Dict[str, Any]] = None,
) -> None:
    """Best-effort audit log insert compatible with SecurityService.log_audit_event."""
    try:
        await security_service.log_audit_event(
            owner_id=user_id,
            user_email=user_email,
            action=action,
            target_resource=f"user:{user_id}",
            details=details or {},
        )
    except Exception as exc:
        logger.warning("Failed to record auth audit event action=%s: %s", action, exc)


class AuthService:
    def __init__(self):
        pass

    async def register_user(self, payload: UserRegisterRequest) -> TokenResponse:
        db = get_database()
        users_col = db.get_collection("users")

        email_norm = payload.email.strip().lower()
        username_norm = payload.username.strip().lower() if payload.username and payload.username.strip() else email_norm

        if not payload.terms_accepted:
            raise DBSentinelException(
                status_code=400,
                detail="Terms and conditions must be accepted to create an account.",
            )

        # Password matching check (HTTP 400 validation error)
        if payload.password != payload.confirm_password:
            raise DBSentinelException(
                status_code=400,
                detail="Password and confirmation password do not match.",
            )

        # Check existing email (never delete existing records)
        existing_email = await users_col.find_one({"email": email_norm})
        if existing_email:
            logger.info("Registration conflict for duplicate email=%s", _mask_email(email_norm))
            raise EntityAlreadyExistsException(
                f"An account with email '{email_norm}' already exists. Please sign in instead."
            )

        # Check explicit username conflict if username was provided separately
        if payload.username and payload.username.strip():
            existing_username = await users_col.find_one({"username": username_norm})
            if existing_username:
                logger.info("Registration conflict for duplicate username")
                raise EntityAlreadyExistsException(
                    f"The username '{username_norm}' is already registered."
                )

        user_id = str(uuid.uuid4())
        hashed_pw = hash_password(payload.password)
        now = datetime.now(timezone.utc)
        org_name = (payload.organization_name or payload.organization or "Default Org").strip()

        user_doc = {
            "_id": user_id,
            "id": user_id,
            "email": email_norm,
            "username": username_norm,
            "full_name": payload.full_name.strip(),
            "organization_name": org_name,
            "hashed_password": hashed_pw,
            "role": "admin",
            "is_active": True,
            "is_verified": True,
            "created_at": now,
            "updated_at": now,
        }

        try:
            await users_col.insert_one(user_doc)
        except DuplicateKeyError as exc:
            err_lower = str(exc).lower()
            logger.warning("MongoDB DuplicateKeyError during registration for email=%s", _mask_email(email_norm))
            if "username" in err_lower and "email" not in err_lower:
                raise EntityAlreadyExistsException(
                    "An account with this username already exists."
                )
            raise EntityAlreadyExistsException(
                f"An account with email '{email_norm}' already exists. Please sign in instead."
            )

        logger.info("Registered new user id=%s email=%s", user_id, _mask_email(email_norm))
        await _record_auth_audit(
            user_id=user_id,
            user_email=user_doc["email"],
            action="USER_REGISTER",
            details={"organization": org_name, "role": user_doc["role"]},
        )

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

        email_norm = payload.email.strip().lower()
        user_doc = await users_col.find_one({"email": email_norm})
        if not user_doc:
            logger.info("Login failed (user not found) email=%s", _mask_email(email_norm))
            raise AuthenticationException("Invalid email or password")

        if not user_doc.get("is_active", True):
            logger.info("Login rejected (inactive user) email=%s", _mask_email(email_norm))
            raise AuthenticationException("User account is inactive or disabled")

        if not verify_password(payload.password, user_doc.get("hashed_password", "")):
            logger.info("Login failed (invalid password) email=%s", _mask_email(email_norm))
            raise AuthenticationException("Invalid email or password")

        user_id = user_doc.get("id") or str(user_doc.get("_id"))
        token_data = {"sub": user_id, "email": user_doc["email"], "role": user_doc.get("role", "viewer")}
        access_token = create_access_token(token_data)
        refresh_token = create_refresh_token(token_data)

        await _record_auth_audit(
            user_id=user_id,
            user_email=user_doc["email"],
            action="USER_LOGIN",
            details={"role": user_doc.get("role", "viewer")},
        )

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
        try:
            payload_data = decode_token(payload.refresh_token)
        except Exception:
            raise AuthenticationException("Invalid or expired refresh token")
        if not payload_data or (
            payload_data.get("scope") != "refresh_token"
            and payload_data.get("type") != "refresh"
        ):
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
