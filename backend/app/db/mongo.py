import logging
import os
import re
from typing import Optional, Dict, Any
from pymongo import AsyncMongoClient
from backend.app.core.config import settings

logger = logging.getLogger("dbsentinel.db")


def _mask_mongo_uri(uri: str) -> str:
    """Redact credentials from MongoDB connection strings before logging."""
    return re.sub(r"(mongodb(?:\+srv)?://[^:/@\s]+:)[^@\s]+(@)", r"\1***\2", uri or "")


class MongoDatabaseManager:
    """Manages AsyncMongoClient connection lifecycle, healthchecks, and collection access."""

    def __init__(self):
        self.client: Optional[AsyncMongoClient] = None
        self.db = None
        self._is_connected = False
        # In-memory mock store for test environments where mongod is unavailable
        self._mock_collections: Dict[str, Any] = {}

    async def connect(self):
        """Initialize AsyncMongoClient and verify connectivity."""
        masked_uri = _mask_mongo_uri(settings.MONGODB_URL)
        client_kwargs: Dict[str, Any] = {
            "serverSelectionTimeoutMS": settings.MONGODB_TIMEOUT_MS,
        }
        ca_file = (settings.DB_SSL_CA_FILE or "").strip()
        if ca_file and os.path.isfile(ca_file) and ("tls=true" in settings.MONGODB_URL.lower() or "ssl=true" in settings.MONGODB_URL.lower()):
            client_kwargs["tlsCAFile"] = ca_file

        try:
            self.client = AsyncMongoClient(
                settings.MONGODB_URL,
                **client_kwargs,
            )
            self.db = self.client[settings.DATABASE_NAME]
            # Verify connectivity with ping command
            await self.client.admin.command("ping")
            self._is_connected = True
            logger.info("Successfully established connection to MongoDB at %s", masked_uri)
        except Exception as e:
            self._is_connected = False
            if settings.is_production:
                logger.error("MongoDB connection failed in production (%s): %s", masked_uri, e)
                raise RuntimeError(f"Failed to connect to required MongoDB instance: {e}") from e
            logger.warning(
                "MongoDB daemon not reachable at %s: %s. Enabling resilient storage adapter for non-production testing.",
                masked_uri,
                e,
            )

    async def close(self):
        """Close connection cleanly."""
        if self.client:
            await self.client.close()
            self._is_connected = False
            logger.info("MongoDB client closed cleanly.")

    async def check_health(self) -> Dict[str, Any]:
        """Check MongoDB connectivity status without exposing connection URLs or credentials."""
        if not self.client:
            return {"status": "disconnected", "database": settings.DATABASE_NAME}
        try:
            await self.client.admin.command("ping")
            return {"status": "connected", "database": settings.DATABASE_NAME}
        except Exception:
            return {"status": "unreachable", "database": settings.DATABASE_NAME}

    @property
    def is_connected(self) -> bool:
        return self._is_connected

    def get_collection(self, collection_name: str):
        """Retrieve a collection, falling back to in-memory store if MongoDB is not running in test mode."""
        if self._is_connected and self.db is not None:
            return self.db[collection_name]

        if settings.is_production:
            raise RuntimeError("MongoDB is not connected in production mode.")

        # Resilient in-memory fallback collection for testing / offline builds
        from backend.app.db.mock_mongo import MockAsyncCollection
        if collection_name not in self._mock_collections:
            self._mock_collections[collection_name] = MockAsyncCollection(collection_name)
        return self._mock_collections[collection_name]


mongo_manager = MongoDatabaseManager()


def get_database():
    """Dependency injection helper for database access."""
    return mongo_manager
