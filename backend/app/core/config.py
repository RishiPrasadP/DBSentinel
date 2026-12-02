import os
from pathlib import Path
from typing import List, Union
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_ENV_FILE = str(Path(__file__).resolve().parent.parent.parent / ".env")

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

    # MongoDB Configuration (Only central app DB)
    MONGODB_URL: str = Field(default="mongodb://localhost:27017")
    DATABASE_NAME: str = Field(default="dbsentinel")
    MONGODB_TIMEOUT_MS: int = 3000

    # Authentication & Security
    JWT_SECRET_KEY: str = Field(default="dbsentinel_super_secret_master_key_2026_enterprise_observability_jwt")
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    JWT_REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Credential Encryption Key (Fernet 32-byte base64-encoded key)
    CREDENTIAL_ENCRYPTION_KEY: str = Field(
        default="uK2Hl9XqB7zN4vR8tY1wP3mE5jS0aF6cD8gI2oU4kLw="
    )

    # CORS Frontend Origins
    FRONTEND_ORIGINS: Union[str, List[str]] = Field(
        default="http://localhost:5173,http://localhost:3000,http://127.0.0.1:3000,http://127.0.0.1:5173"
    )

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
        return ["*"]

settings = Settings()
