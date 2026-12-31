import asyncio
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional, Set
from fastapi import WebSocket
from motor.motor_asyncio import AsyncIOMotorDatabase
from app.core.security import generate_id
from app.database.mongodb import utc_now
from app.models.domain import ConnectionStatus, RoomStatus


class ConnectionManager:
    """
    Manages room-isolated WebSocket connections with multi-worker event support
    via MongoDB `room_events` and host disconnect grace tracking.
    """

    def __init__(self) -> None:
        # room_code -> player_id -> set of WebSocket connections
        self._rooms: Dict[str, Dict[str, Set[WebSocket]]] = defaultdict(lambda: defaultdict(set))
        self._seen_event_ids: Set[str] = set()
        self._lock = asyncio.Lock()
        self._worker_id: str = generate_id("wrk")
        self._last_event_poll = utc_now()

    async def connect(
        self,
        websocket: WebSocket,
        room_code: str,
        player_id: str,
        db: AsyncIOMotorDatabase,
    ) -> None:
        await websocket.accept()
        code = room_code.upper()
        async with self._lock:
            self._rooms[code][player_id].add(websocket)

        await db.players.update_many(
            {"player_id": player_id},
            {
                "$set": {
                    "connection_status": ConnectionStatus.CONNECTED.value,
                    "disconnected_at": None,
                }
            },
        )

    async def disconnect(
        self,
        websocket: WebSocket,
        room_code: str,
        player_id: str,
        db: AsyncIOMotorDatabase,
    ) -> bool:
        """Returns True if player has zero remaining active sockets in this room."""
        code = room_code.upper()
        remaining_for_player = 0
        async with self._lock:
            player_sockets = self._rooms.get(code, {}).get(player_id)
            if player_sockets and websocket in player_sockets:
                player_sockets.discard(websocket)
            remaining_for_player = len(player_sockets) if player_sockets else 0
            if player_sockets is not None and remaining_for_player == 0:
                self._rooms[code].pop(player_id, None)
            if code in self._rooms and not self._rooms[code]:
                self._rooms.pop(code, None)

        if remaining_for_player == 0:
            room = await db.rooms.find_one({"room_code": code}, {"_id": 0})
            if room:
                await db.players.update_one(
                    {"room_id": room["room_id"], "player_id": player_id},
                    {
                        "$set": {
                            "connection_status": ConnectionStatus.DISCONNECTED.value,
                            "disconnected_at": utc_now(),
                        }
                    },
                )
            return True
        return False

    def is_player_connected(self, room_code: str, player_id: str) -> bool:
        code = room_code.upper()
        return bool(self._rooms.get(code, {}).get(player_id))

    async def emit_room_event(
        self,
        db: AsyncIOMotorDatabase,
        room_code: str,
        event_type: str,
        payload: Optional[dict] = None,
        target_player_id: Optional[str] = None,
        persist: bool = True,
    ) -> dict:
        code = room_code.upper()
        event_id = generate_id("evt")
        now = utc_now()
        message = {
            "event_id": event_id,
            "type": event_type,
            "room_code": code,
            "payload": payload or {},
            "timestamp": now.isoformat(),
        }

        if persist:
            try:
                await db.room_events.insert_one(
                    {
                        "event_id": event_id,
                        "room_code": code,
                        "type": event_type,
                        "payload": payload or {},
                        "target_player_id": target_player_id,
                        "origin_worker_id": self._worker_id,
                        "created_at": now,
                    }
                )
            except Exception:
                pass

        await self._deliver_local(code, message, target_player_id=target_player_id)
        return message

    async def _deliver_local(
        self,
        room_code: str,
        message: dict,
        target_player_id: Optional[str] = None,
    ) -> None:
        event_id = message.get("event_id")
        if event_id:
            if event_id in self._seen_event_ids:
                return
            self._seen_event_ids.add(event_id)
            if len(self._seen_event_ids) > 5000:
                self._seen_event_ids.clear()

        room_map = self._rooms.get(room_code, {})
        if not room_map:
            return

        targets: List[tuple[str, WebSocket]] = []
        if target_player_id:
            for ws in list(room_map.get(target_player_id, set())):
                targets.append((target_player_id, ws))
        else:
            for pid, sockets in list(room_map.items()):
                for ws in list(sockets):
                    targets.append((pid, ws))

        stale: List[tuple[str, WebSocket]] = []
        for pid, ws in targets:
            try:
                await ws.send_json(message)
            except Exception:
                stale.append((pid, ws))

        if stale:
            async with self._lock:
                for pid, ws in stale:
                    if room_code in self._rooms and pid in self._rooms[room_code]:
                        self._rooms[room_code][pid].discard(ws)

    async def check_host_disconnects(self, db: AsyncIOMotorDatabase, grace_seconds: int) -> None:
        """Migrates host if the host has been disconnected beyond the grace window."""
        cutoff = utc_now() - timedelta(seconds=grace_seconds)
        active_rooms = await db.rooms.find(
            {"status": {"$in": [RoomStatus.WAITING.value, RoomStatus.IN_GAME.value]}},
            {"_id": 0},
        ).to_list(length=200)

        for room in active_rooms:
            if not room.get("settings", {}).get("host_migration", True):
                continue
            host_id = room["host_player_id"]
            host_player = await db.players.find_one(
                {"room_id": room["room_id"], "player_id": host_id}, {"_id": 0}
            )
            if not host_player:
                continue
            disc_at = host_player.get("disconnected_at")
            if isinstance(disc_at, datetime) and disc_at.tzinfo is None:
                disc_at = disc_at.replace(tzinfo=timezone.utc)
            if (
                host_player.get("connection_status") == ConnectionStatus.DISCONNECTED.value
                and disc_at
                and disc_at <= cutoff
            ):
                from app.services.room_service import get_room_view, migrate_host_if_needed

                new_host = await migrate_host_if_needed(db, room)
                if new_host:
                    room_view = await get_room_view(db, room["room_code"])
                    await self.emit_room_event(
                        db,
                        room["room_code"],
                        "room_updated",
                        {
                            "reason": "host_migrated",
                            "new_host_player_id": new_host,
                            "room": room_view.model_dump(mode="json"),
                        },
                    )

    async def poll_cross_worker_events(self, db: AsyncIOMotorDatabase) -> None:
        """Delivers public room events emitted by other backend workers."""
        if not self._rooms:
            self._last_event_poll = utc_now()
            return
        since = self._last_event_poll - timedelta(seconds=1)
        self._last_event_poll = utc_now()
        events = (
            await db.room_events.find(
                {
                    "created_at": {"$gte": since},
                    "origin_worker_id": {"$ne": self._worker_id},
                    "target_player_id": None,
                    "room_code": {"$in": list(self._rooms.keys())},
                },
                {"_id": 0},
            )
            .sort("created_at", 1)
            .to_list(length=100)
        )
        for ev in events:
            message = {
                "event_id": ev["event_id"],
                "type": ev["type"],
                "room_code": ev["room_code"],
                "payload": ev.get("payload", {}),
                "timestamp": ev["created_at"].isoformat(),
            }
            await self._deliver_local(ev["room_code"], message)


ws_manager = ConnectionManager()
