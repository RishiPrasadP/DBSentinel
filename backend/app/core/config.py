import ipaddress
import os
from pathlib import Path
from typing import List, Optional, Union
from cryptography.fernet import Fernet
from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_ENV_FILE = str(Path(__file__).resolve().parent.parent.parent / ".env")

_INSECURE_DEFAULT_JWT = "dbsentinel_super_secret_master_key_2026_enterprise_observability_jwt"
_INSECURE_DEFAULT_FERNET = "uK2Hl9XqB7zN4vR8tY1wP3mE5jS0aF6cD8gI2oU4kLw="


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=_BACKEND_ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore"
    )

    APP_NAME: str = "DBSentinel"
    PROJECT_NAME: str = "DBSentinel"
    APP_ENV: str = "development"
    ENV: str = "development"
    API_V1_PREFIX: str = "/api/v1"

    # Organization Network & Reverse Proxy Configuration
    DBSENTINEL_HOST: str = Field(default="127.0.0.1")
    DBSENTINEL_PORT: int = Field(default=8443)
    DBSENTINEL_HTTP_PORT: int = Field(default=8080)
    ALLOWED_NETWORKS: str = Field(default="127.0.0.1/32")
    BACKEND_INTERNAL_URL: str = Field(default="http://backend:8000")
    HTTPS_ENABLED: bool = Field(default=True)

    # MongoDB Configuration (Central application DB)
    MONGODB_URL: str = Field(default="mongodb://localhost:27017")
    DATABASE_NAME: str = Field(default="dbsentinel")
    MONGODB_TIMEOUT_MS: int = 3000

    # Authentication & Security
    JWT_SECRET_KEY: str = Field(default=_INSECURE_DEFAULT_JWT)
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    JWT_REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    ALLOW_PUBLIC_REGISTRATION: bool = Field(default=False)
    ENABLE_API_DOCS: Optional[bool] = Field(default=None)

    # Credential Encryption Key (Fernet 32-byte base64-encoded key)
    CREDENTIAL_ENCRYPTION_KEY: str = Field(default=_INSECURE_DEFAULT_FERNET)

    # Optional internal CA bundle path for TLS verification to organization target DBs
    DB_SSL_CA_FILE: str = Field(default="")

    # CORS Frontend Origins
    FRONTEND_ORIGINS: Union[str, List[str]] = Field(
        default="http://localhost:5173,http://localhost:3000,http://127.0.0.1:3000,http://127.0.0.1:5173"
    )

    @property
    def is_production(self) -> bool:
        return (self.APP_ENV or "").lower() == "production" or (self.ENV or "").lower() == "production"

    @property
    def api_docs_enabled(self) -> bool:
        if self.ENABLE_API_DOCS is not None:
            return bool(self.ENABLE_API_DOCS)
        return not self.is_production

    @property
    def allowed_network_cidrs(self) -> List[str]:
        return [item.strip() for item in (self.ALLOWED_NETWORKS or "").split(",") if item.strip()]

    @property
    def FRONTEND_ORIGINS_LIST(self) -> List[str]:
        return self.cors_origins

    # First SuperAdmin Bootstrap defaults (disabled unless explicitly configured via env)
    FIRST_SUPERADMIN_EMAIL: str = ""
    FIRST_SUPERADMIN_PASSWORD: str = ""
    FIRST_SUPERADMIN_NAME: str = ""

    @property
    def cors_origins(self) -> List[str]:
        if isinstance(self.FRONTEND_ORIGINS, list):
            return self.FRONTEND_ORIGINS
        if isinstance(self.FRONTEND_ORIGINS, str):
            return [origin.strip() for origin in self.FRONTEND_ORIGINS.split(",") if origin.strip()]
        return []

    @model_validator(mode="after")
    def validate_security_settings(self) -> "Settings":
        if not (1 <= int(self.DBSENTINEL_PORT) <= 65535):
            raise ValueError("DBSENTINEL_PORT must be between 1 and 65535.")
        if not (1 <= int(self.DBSENTINEL_HTTP_PORT) <= 65535):
            raise ValueError("DBSENTINEL_HTTP_PORT must be between 1 and 65535.")

        for cidr in self.allowed_network_cidrs:
            try:
                ipaddress.ip_network(cidr, strict=False)
            except ValueError as exc:
                raise ValueError(f"Invalid CIDR entry in ALLOWED_NETWORKS ('{cidr}'): {exc}") from exc

        if self.is_production:
            jwt_val = (self.JWT_SECRET_KEY or "").strip()
            if (
                not jwt_val
                or jwt_val == _INSECURE_DEFAULT_JWT
                or jwt_val.startswith("CHANGE_ME")
                or len(jwt_val) < 32
            ):
                raise ValueError(
                    "Production startup blocked: JWT_SECRET_KEY must be set to a strong unique secret (>= 32 chars)."
                )

            enc_val = (self.CREDENTIAL_ENCRYPTION_KEY or "").strip()
            if not enc_val or enc_val == _INSECURE_DEFAULT_FERNET or enc_val.startswith("CHANGE_ME"):
                raise ValueError(
                    "Production startup blocked: CREDENTIAL_ENCRYPTION_KEY must be set to a unique Fernet key."
                )
            try:
                Fernet(enc_val.encode("utf-8"))
            except Exception as exc:
                raise ValueError(
                    "Production startup blocked: CREDENTIAL_ENCRYPTION_KEY is not a valid 32-byte urlsafe base64 Fernet key."
                ) from exc

        return self


settings = Settings()
