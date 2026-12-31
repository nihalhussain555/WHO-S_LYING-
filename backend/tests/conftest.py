import asyncio
import pytest
from httpx import ASGITransport, AsyncClient
from mongomock_motor import AsyncMongoMockClient
from app.core.rate_limit import rate_limiter
from app.database.mongodb import db_manager
from app.main import create_app
from app.services.category_service import seed_builtin_categories


@pytest.fixture
async def test_db():
    client = AsyncMongoMockClient()
    db = client["whos_lying_test"]
    db_manager.set_database(db, client)
    await db_manager.ensure_indexes()
    await seed_builtin_categories(db)
    rate_limiter.reset()
    yield db
    db_manager.set_database(None, None)


@pytest.fixture
async def api_client(test_db):
    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client
