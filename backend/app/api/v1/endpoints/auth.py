"""
Authentication Endpoints for DBSentinel API v1.
Registration, login, refresh token, forgot/reset password, and current authenticated user.
"""
from typing import Dict, Any
from fastapi import APIRouter, Depends, status

from backend.app.core.config import settings
from backend.app.core.exceptions import AuthorizationException
from backend.app.schemas.auth import (
    UserRegisterRequest,
    UserLoginRequest,
    TokenResponse,
    RefreshTokenRequest,
    ForgotPasswordRequest,
    ResetPasswordRequest,
    UserResponse,
)
from backend.app.services.auth_service import auth_service
from backend.app.core.dependencies import get_current_user

router = APIRouter()


@router.get("/config")
async def get_auth_config() -> Dict[str, Any]:
    """Return non-sensitive authentication policy flags for the console UI."""
    return {
        "allow_public_registration": bool(settings.ALLOW_PUBLIC_REGISTRATION),
    }


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: UserRegisterRequest):
    if not settings.ALLOW_PUBLIC_REGISTRATION:
        raise AuthorizationException(
            "Public self-registration is disabled for this organization deployment. Contact your administrator."
        )
    return await auth_service.register_user(payload)


@router.post("/login", response_model=TokenResponse)
async def login(payload: UserLoginRequest):
    return await auth_service.login_user(payload)


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(payload: RefreshTokenRequest):
    return await auth_service.refresh_access_token(payload)


@router.post("/forgot-password")
async def forgot_password(payload: ForgotPasswordRequest):
    return await auth_service.request_password_reset(payload)


@router.post("/reset-password")
async def reset_password(payload: ResetPasswordRequest):
    return await auth_service.reset_password(payload)


@router.get("/me", response_model=UserResponse)
async def get_current_profile(current_user: Dict[str, Any] = Depends(get_current_user)):
    return UserResponse(
        id=str(current_user.get("id") or current_user.get("_id")),
        email=current_user.get("email"),
        full_name=current_user.get("full_name", current_user.get("fullName", "")),
        organization_name=current_user.get("organization_name", "Default Org"),
        role=current_user.get("role", "viewer"),
        is_active=current_user.get("is_active", True),
        is_verified=current_user.get("is_verified", True),
        created_at=current_user.get("created_at"),
    )
