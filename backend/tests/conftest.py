"""
Pytest configuration and fixtures for DBSentinel backend test suite.
"""
import uuid
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport

from backend.app.core.config import settings
settings.ALLOW_PUBLIC_REGISTRATION = True

from backend.app.main import app
from backend.app.db.mongo import mongo_manager
from backend.app.db.indexes import init_indexes_and_bootstrap
from backend.app.core.security import create_access_token, hash_password


@pytest_asyncio.fixture(scope="session", autouse=True)
async def setup_test_db():
    await mongo_manager.connect()
    await init_indexes_and_bootstrap()
    yield
    await mongo_manager.close()


@pytest_asyncio.fixture
async def async_client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client


@pytest_asyncio.fixture
async def superadmin_token():
    users_col = mongo_manager.get_collection("users")
    email = "test-admin@example.internal"
    admin_user = await users_col.find_one({"email": email})
    if not admin_user:
        admin_id = f"test_admin_{uuid.uuid4().hex[:10]}"
        admin_user = {
            "_id": admin_id,
            "id": admin_id,
            "email": email,
            "full_name": "Test Super Admin",
            "organization_name": "Test Org",
            "hashed_password": hash_password("TestAdmin#2026!"),
            "role": "Super Admin",
            "is_active": True,
            "is_verified": True,
        }
        await users_col.insert_one(admin_user)

    admin_id = admin_user.get("id") or str(admin_user.get("_id"))
    admin_role = admin_user.get("role", "Super Admin")
    return create_access_token({
        "sub": admin_id,
        "email": admin_user.get("email"),
        "role": admin_role,
    })


@pytest_asyncio.fixture
async def auth_headers(superadmin_token):
    return {"Authorization": f"Bearer {superadmin_token}"}
