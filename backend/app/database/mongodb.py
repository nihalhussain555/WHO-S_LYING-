from datetime import datetime, timezone
from typing import Any, Optional
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo import ASCENDING, DESCENDING
from app.core.config import get_settings


class DatabaseManager:
    client: Optional[AsyncIOMotorClient] = None
    db: Optional[AsyncIOMotorDatabase] = None

    async def connect(self) -> AsyncIOMotorDatabase:
        if self.db is not None:
            return self.db
        settings = get_settings()
        self.client = AsyncIOMotorClient(
            settings.mongodb_url,
            serverSelectionTimeoutMS=5000,
        )
        self.db = self.client[settings.database_name]
        await self.ensure_indexes()
        return self.db

    def set_database(self, db: Any, client: Any = None) -> None:
        """Inject a database instance (e.g. mongomock_motor during tests)."""
        self.client = client
        self.db = db

    async def close(self) -> None:
        if self.client is not None:
            self.client.close()
        self.client = None
        self.db = None

    async def ensure_indexes(self) -> None:
        if self.db is None:
            return
        db = self.db
        await db.users.create_index([("guest_id", ASCENDING)], unique=True)
        await db.rooms.create_index([("room_code", ASCENDING)], unique=True)
        await db.rooms.create_index([("status", ASCENDING), ("is_public", ASCENDING)])
        await db.players.create_index([("room_id", ASCENDING), ("player_id", ASCENDING)], unique=True)
        await db.players.create_index([("room_id", ASCENDING), ("username_lower", ASCENDING)])
        await db.games.create_index([("room_id", ASCENDING), ("created_at", DESCENDING)])
        await db.games.create_index([("game_id", ASCENDING)], unique=True)
        await db.rounds.create_index([("game_id", ASCENDING), ("round_number", ASCENDING)], unique=True)
        await db.rounds.create_index([("round_id", ASCENDING)], unique=True)
        await db.player_roles.create_index([("round_id", ASCENDING), ("player_id", ASCENDING)], unique=True)
        await db.clues.create_index([("round_id", ASCENDING), ("player_id", ASCENDING)], unique=True)
        await db.votes.create_index([("round_id", ASCENDING), ("voter_id", ASCENDING)], unique=True)
        await db.messages.create_index([("room_id", ASCENDING), ("created_at", ASCENDING)])
        await db.word_categories.create_index([("name_lower", ASCENDING)], unique=True)
        await db.leaderboards.create_index([("player_id", ASCENDING)], unique=True)
        await db.leaderboards.create_index([("total_points", DESCENDING)])
        # Event log / cross-worker pubsub table (TTL 2 hours)
        await db.room_events.create_index([("room_code", ASCENDING), ("seq", ASCENDING)])
        try:
            await db.room_events.create_index(
                [("created_at", ASCENDING)], expireAfterSeconds=7200
            )
        except Exception:
            pass


db_manager = DatabaseManager()


async def get_db() -> AsyncIOMotorDatabase:
    if db_manager.db is None:
        return await db_manager.connect()
    return db_manager.db


def utc_now() -> datetime:
    return datetime.now(timezone.utc)
