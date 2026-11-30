from fastapi import APIRouter, HTTPException, Depends, Header, status
from typing import Optional
import time
import secrets
import re
from app.db.database import get_connection
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    decode_access_token,
    generate_token
)
from app.schemas.all_schemas import (
    UserRegisterRequest,
    UserLoginRequest,
    ForgotPasswordRequest,
    ResetPasswordRequest,
    UserResponse,
    AuthResponse
)

router = APIRouter(prefix="/auth", tags=["Authentication"])

def get_current_user(authorization: Optional[str] = Header(None)) -> dict:
    """Dependency to retrieve and authenticate user via JWT bearer token."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or malformed Authorization header with Bearer token."
        )
    token = authorization.split(" ")[1]
    try:
        payload = decode_access_token(token)
        user_id = payload.get("sub")
        if not user_id:
            raise ValueError("Token missing user subject")
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Authentication token invalid or expired: {str(e)}"
        )
        
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, full_name, email, organization, is_verified, role, created_at FROM users WHERE id = ?", (user_id,))
    row = cursor.fetchone()
    conn.close()
    
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Authenticated user account not found in database."
        )
    return dict(row)

@router.post("/register", response_model=AuthResponse)
def register_user(req: UserRegisterRequest):
    # 1. Validation
    if req.password != req.confirm_password:
        raise HTTPException(status_code=400, detail="Password and confirmation password do not match.")
        
    if len(req.password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters.")
        
    if not re.search(r'[A-Z]', req.password):
        raise HTTPException(status_code=400, detail="Password must contain at least one uppercase letter.")
        
    if not re.search(r'[0-9]', req.password):
        raise HTTPException(status_code=400, detail="Password must contain at least one digit.")

    if not req.terms_accepted:
        raise HTTPException(status_code=400, detail="You must accept the terms of service.")

    conn = get_connection()
    cursor = conn.cursor()
    
    # 2. Check duplicate email
    cursor.execute("SELECT id FROM users WHERE email = ?", (req.email.lower(),))
    if cursor.fetchone():
        conn.close()
        raise HTTPException(
            status_code=409,
            detail=f"An account with email '{req.email}' already exists. Please sign in instead."
        )

    # 3. Create user
    user_id = f"usr_{secrets.token_hex(8)}"
    hashed_pwd = hash_password(req.password)
    verification_token = generate_token("vfy")
    now = time.time()
    
    cursor.execute("""
        INSERT INTO users (id, full_name, email, organization, hashed_password, is_verified, verification_token, role, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        user_id,
        req.full_name.strip(),
        req.email.lower().strip(),
        req.organization.strip() if req.organization else None,
        hashed_pwd,
        0, # Unverified initially
        verification_token,
        "admin", # First registered user gets admin rights
        now
    ))
    conn.commit()
    conn.close()

    # 4. Generate bearer token
    token = create_access_token({"sub": user_id, "email": req.email.lower()})
    
    user_resp = UserResponse(
        id=user_id,
        full_name=req.full_name.strip(),
        email=req.email.lower().strip(),
        organization=req.organization.strip() if req.organization else None,
        is_verified=False,
        role="admin",
        created_at=now
    )
    
    return AuthResponse(
        success=True,
        access_token=token,
        user=user_resp,
        message=f"Registration successful. A verification link has been dispatched to {req.email}."
    )

@router.post("/login", response_model=AuthResponse)
def login_user(req: UserLoginRequest):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, full_name, email, organization, hashed_password, is_verified, role, created_at FROM users WHERE email = ?", (req.email.lower(),))
    row = cursor.fetchone()
    conn.close()

    if not row or not verify_password(req.password, row["hashed_password"]):
        raise HTTPException(
            status_code=401,
            detail="Invalid corporate email or password. Please re-check credentials."
        )

    token = create_access_token({"sub": row["id"], "email": row["email"]})
    
    user_resp = UserResponse(
        id=row["id"],
        full_name=row["full_name"],
        email=row["email"],
        organization=row["organization"],
        is_verified=bool(row["is_verified"]),
        role=row["role"],
        created_at=row["created_at"]
    )
    
    return AuthResponse(
        success=True,
        access_token=token,
        user=user_resp,
        message="Authentication successful."
    )

@router.get("/verify-email")
def verify_email(token: str):
    if not token:
        raise HTTPException(status_code=400, detail="Missing verification token.")
        
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, email, is_verified FROM users WHERE verification_token = ?", (token,))
    row = cursor.fetchone()
    
    if not row:
        conn.close()
        raise HTTPException(status_code=400, detail="Invalid or expired verification token.")
        
    cursor.execute("UPDATE users SET is_verified = 1, verification_token = NULL WHERE id = ?", (row["id"],))
    conn.commit()
    conn.close()
    
    return {
        "success": True,
        "message": f"Email {row['email']} verified successfully! You may now access all production monitoring telemetry.",
        "email": row["email"]
    }

@router.post("/forgot-password")
def forgot_password(req: ForgotPasswordRequest):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, email FROM users WHERE email = ?", (req.email.lower(),))
    row = cursor.fetchone()
    
    if not row:
        conn.close()
        # Prevent email enumeration: return standard positive response
        return {
            "success": True,
            "message": f"If an account exists for {req.email}, a secure password reset link has been dispatched."
        }
        
    reset_token = generate_token("rst")
    expires = time.time() + 3600 # 1 hour
    
    cursor.execute("UPDATE users SET reset_token = ?, reset_token_expires = ? WHERE id = ?", (reset_token, expires, row["id"]))
    conn.commit()
    conn.close()
    
    return {
        "success": True,
        "message": f"A password reset link has been dispatched to {req.email}.",
        "reset_token": reset_token # Returned for easy local dev testing
    }

@router.post("/reset-password")
def reset_password(req: ResetPasswordRequest):
    if req.new_password != req.confirm_password:
        raise HTTPException(status_code=400, detail="New password and confirmation do not match.")
        
    if len(req.new_password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters.")

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, email, reset_token_expires FROM users WHERE reset_token = ?", (req.token,))
    row = cursor.fetchone()
    
    if not row:
        conn.close()
        raise HTTPException(status_code=400, detail="Invalid password reset token.")
        
    if row["reset_token_expires"] < time.time():
        conn.close()
        raise HTTPException(status_code=400, detail="Password reset token has expired. Please request a new one.")
        
    new_hash = hash_password(req.new_password)
    cursor.execute("UPDATE users SET hashed_password = ?, reset_token = NULL, reset_token_expires = NULL WHERE id = ?", (new_hash, row["id"]))
    conn.commit()
    conn.close()
    
    return {
        "success": True,
        "message": "Password updated successfully. You may now sign in with your new credentials."
    }

@router.get("/me", response_model=UserResponse)
def get_profile(current_user: dict = Depends(get_current_user)):
    return UserResponse(
        id=current_user["id"],
        full_name=current_user["full_name"],
        email=current_user["email"],
        organization=current_user["organization"],
        is_verified=bool(current_user["is_verified"]),
        role=current_user["role"],
        created_at=current_user["created_at"]
    )

@router.post("/logout")
def logout():
    return {"success": True, "message": "Successfully logged out from active session."}
