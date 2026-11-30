"""
Pytest configuration and fixtures for DBSentinel backend test suite.
"""
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport

from backend.app.main import app
from backend.app.db.mongo import mongo_manager
from backend.app.db.indexes import init_indexes_and_bootstrap
from backend.app.core.security import create_access_token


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
    admin_user = await users_col.find_one({"email": "admin@sentinel.internal"})
    if not admin_user:
        admin_user = await users_col.find_one({})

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
