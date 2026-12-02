import time
import base64
import json
import hmac
import hashlib
import secrets
from typing import Dict, Any, Optional
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, InvalidHashError
from cryptography.fernet import Fernet
from backend.app.core.config import settings


_pwd_hasher = PasswordHasher(
    time_cost=3,
    memory_cost=65536,
    parallelism=4,
    hash_len=32,
    salt_len=16
)

# Initialize Fernet Symmetric Encryption Suite for credentials
def _get_cipher_suite() -> Fernet:
    key = settings.CREDENTIAL_ENCRYPTION_KEY.encode("utf-8")
    try:
        return Fernet(key)
    except Exception:
        # Fallback to key derived from JWT_SECRET_KEY if not valid 32-byte base64
        derived = base64.urlsafe_b64encode(hashlib.sha256(settings.JWT_SECRET_KEY.encode("utf-8")).digest())
        return Fernet(derived)

_cipher = _get_cipher_suite()

def hash_password(password: str) -> str:
    """Hash a password securely using Argon2id."""
    return _pwd_hasher.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plain password against an Argon2 hash. Supports legacy hash gracefully if needed."""
    if not plain_password or not hashed_password:
        return False
    try:
        return _pwd_hasher.verify(hashed_password, plain_password)
    except (VerifyMismatchError, InvalidHashError):
        # Fallback check for legacy PBKDF2 hash (salt$hex)
        if '$' in hashed_password and not hashed_password.startswith('$argon2'):
            try:
                parts = hashed_password.split('$')
                if len(parts) == 2:
                    salt, stored_hex = parts
                    computed = hashlib.pbkdf2_hmac('sha256', plain_password.encode(), salt.encode(), 100000).hex()
                    return hmac.compare_digest(stored_hex, computed)
            except Exception:
                return False
        return False
    except Exception:
        return False

def encrypt_credential(secret: str) -> str:
    """Encrypt sensitive database passwords/keys with authenticated AES-128-CBC (Fernet)."""
    if not secret:
        return ""
    return _cipher.encrypt(secret.encode("utf-8")).decode("utf-8")

def decrypt_credential(encrypted_secret: str) -> str:
    """Decrypt sensitive stored credentials."""
    if not encrypted_secret:
        return ""
    try:
        return _cipher.decrypt(encrypted_secret.encode("utf-8")).decode("utf-8")
    except Exception:
        return ""

def create_jwt_token(data: Dict[str, Any], expires_seconds: int) -> str:
    """Generate standard RFC 7519 HMAC-SHA256 JWT token."""
    to_encode = data.copy()
    now = time.time()
    to_encode.update({"exp": now + expires_seconds, "iat": now})

    header = {"alg": "HS256", "typ": "JWT"}
    b64_header = base64.urlsafe_b64encode(json.dumps(header).encode("utf-8")).decode("utf-8").rstrip("=")
    b64_payload = base64.urlsafe_b64encode(json.dumps(to_encode).encode("utf-8")).decode("utf-8").rstrip("=")

    signature = hmac.new(
        settings.JWT_SECRET_KEY.encode("utf-8"),
        f"{b64_header}.{b64_payload}".encode("utf-8"),
        hashlib.sha256
    ).digest()
    b64_sig = base64.urlsafe_b64encode(signature).decode("utf-8").rstrip("=")

    return f"{b64_header}.{b64_payload}.{b64_sig}"

def create_access_token(data: Dict[str, Any]) -> str:
    """Generate short-lived access token."""
    return create_jwt_token(data, settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60)

def create_refresh_token(data: Dict[str, Any]) -> str:
    """Generate longer-lived refresh token."""
    return create_jwt_token({**data, "scope": "refresh_token"}, settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400)

def decode_token(token: str, expected_scope: Optional[str] = None) -> Dict[str, Any]:
    """Validate and decode a JWT token."""
    parts = token.split(".")
    if len(parts) != 3:
        raise ValueError("Invalid JWT token format")

    b64_header, b64_payload, b64_sig = parts
    expected_sig = base64.urlsafe_b64encode(
        hmac.new(
            settings.JWT_SECRET_KEY.encode("utf-8"),
            f"{b64_header}.{b64_payload}".encode("utf-8"),
            hashlib.sha256
        ).digest()
    ).decode("utf-8").rstrip("=")

    if not hmac.compare_digest(b64_sig, expected_sig):
        raise ValueError("Invalid token signature")

    rem = len(b64_payload) % 4
    if rem:
        b64_payload += "=" * (4 - rem)

    payload = json.loads(base64.urlsafe_b64decode(b64_payload.encode("utf-8")).decode("utf-8"))
    if "exp" in payload and payload["exp"] < time.time():
        raise ValueError("Token has expired")

    if expected_scope == "access":
        if payload.get("scope") == "refresh_token" or payload.get("type") == "refresh":
            raise ValueError("Refresh token cannot be used for API access")
    elif expected_scope is not None:
        token_scope = payload.get("scope") or payload.get("type")
        if token_scope != expected_scope:
            raise ValueError(f"Invalid token scope: expected {expected_scope}")

    return payload

def generate_random_token(prefix: str = "tok") -> str:
    """Generate high-entropy cryptographically secure random token."""
    return f"{prefix}_{secrets.token_urlsafe(32)}"
