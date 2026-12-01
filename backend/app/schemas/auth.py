"""
Authentication and User Pydantic Schemas for DBSentinel.
Matches both React frontend contract (UserProfileResponse / AuthTokenResponse)
and TokenResponse / UserResponse conventions.
"""
from pydantic import BaseModel, EmailStr, Field
from typing import Optional, Any
from datetime import datetime


class UserRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    username: Optional[str] = None
    organization_name: Optional[str] = None
    organization: Optional[str] = None
    password: str = Field(..., min_length=8)
    confirm_password: str = Field(..., min_length=8)
    terms_accepted: bool = True


class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(..., min_length=8)
    confirm_password: str = Field(..., min_length=8)


class UserResponse(BaseModel):
    id: str
    email: str
    full_name: str
    organization_name: Optional[str] = None
    role: str = "viewer"
    is_active: bool = True
    is_verified: bool = True
    created_at: Optional[Any] = None

    # Frontend aliases
    @property
    def fullName(self) -> str:
        return self.full_name


class UserProfileResponse(BaseModel):
    id: str
    full_name: str
    email: str
    organization: Optional[str] = None
    organization_id: Optional[str] = None
    role: str = "DBA"
    is_active: bool = True
    is_verified: bool = True
    created_at: Optional[Any] = None


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str = "Bearer"
    expires_in: Optional[int] = 3600
    user: Optional[UserResponse] = None


class AuthTokenResponse(BaseModel):
    success: bool = True
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str = "Bearer"
    user: UserProfileResponse
    message: Optional[str] = None
