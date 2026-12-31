import secrets
from typing import List, Optional, Tuple
from fastapi import HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from app.core.security import (
    create_player_token,
    generate_id,
    generate_room_code,
    sanitize_text,
)
from app.database.mongodb import utc_now
from app.models.domain import (
    AVATAR_IDS,
    AIPersonality,
    ConnectionStatus,
    GameMode,
    RoomStatus,
)
from app.schemas.api import (
    CreateRoomRequest,
    JoinRoomRequest,
    PlayerPublicView,
    PublicRoomSummary,
    RoomPublicView,
    RoomSettingsSchema,
)

_rng = secrets.SystemRandom()

AI_ROSTER = {
    AIPersonality.DETECTIVE: ("SherlockBot", "owl"),
    AIPersonality.CONFIDENT: ("ViperAce", "viper"),
    AIPersonality.QUIET: ("GhostByte", "specter"),
    AIPersonality.FUNNY: ("JesterFox", "fox"),
    AIPersonality.BLUFFER: ("MirageX", "raven"),
    AIPersonality.RANDOM: ("ChaosNova", "nova"),
}


def _serialize_player(doc: dict, host_player_id: str) -> PlayerPublicView:
    return PlayerPublicView(
        player_id=doc["player_id"],
        username=doc["username"],
        avatar=doc["avatar"],
        is_ai=bool(doc.get("is_ai", False)),
        ai_personality=doc.get("ai_personality"),
        is_host=doc["player_id"] == host_player_id,
        is_ready=bool(doc.get("is_ready", False)),
        is_spectator=bool(doc.get("is_spectator", False)),
        eliminated=bool(doc.get("eliminated", False)),
        connection_status=doc.get("connection_status", ConnectionStatus.CONNECTED.value),
        joined_at=doc.get("joined_at"),
    )


async def upsert_guest_user(
    db: AsyncIOMotorDatabase,
    guest_id: Optional[str],
    username: str,
    avatar: str,
) -> dict:
    gid = sanitize_text(guest_id or "", 64) or generate_id("guest")
    clean_name = sanitize_text(username, 24)
    clean_avatar = avatar if avatar in AVATAR_IDS else "phantom"
    now = utc_now()

    existing = await db.users.find_one({"guest_id": gid}, {"_id": 0})
    if existing:
        await db.users.update_one(
            {"guest_id": gid},
            {"$set": {"username": clean_name, "avatar": clean_avatar}},
        )
        existing["username"] = clean_name
        existing["avatar"] = clean_avatar
        return existing

    user_doc = {
        "guest_id": gid,
        "username": clean_name,
        "avatar": clean_avatar,
        "created_at": now,
        "statistics": {
            "total_wins": 0,
            "games_played": 0,
            "innocent_wins": 0,
            "imposter_wins": 0,
            "undercover_wins": 0,
            "correct_guesses": 0,
            "mvp_count": 0,
            "total_points": 0,
        },
    }
    await db.users.insert_one(dict(user_doc))
    return user_doc


def _normalize_settings(settings: RoomSettingsSchema) -> dict:
    data = settings.model_dump()
    if data["game_mode"] == GameMode.DOUBLE_IMPOSTER.value:
        data["imposter_count"] = max(2, data["imposter_count"])
    if data["game_mode"] == GameMode.TIMED_CHALLENGE.value:
        data["clue_seconds"] = min(data["clue_seconds"], 25)
        data["discussion_seconds"] = min(data["discussion_seconds"], 35)
        data["voting_seconds"] = min(data["voting_seconds"], 20)
    return data


async def create_room(
    db: AsyncIOMotorDatabase,
    payload: CreateRoomRequest,
) -> Tuple[RoomPublicView, str, str]:
    now = utc_now()
    room_code = generate_room_code(6)
    for _ in range(10):
        if not await db.rooms.find_one({"room_code": room_code}):
            break
        room_code = generate_room_code(6)

    room_id = generate_id("room")
    host_name = sanitize_text(payload.host_username, 24)
    if len(host_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Host username must be at least 2 characters.",
        )

    guest = await upsert_guest_user(
        db, payload.guest_id, host_name, payload.host_avatar
    )
    host_player_id = guest["guest_id"]
    settings_dict = _normalize_settings(payload.settings)
    settings_dict["room_name"] = sanitize_text(settings_dict["room_name"], 40) or "Secret Lounge"

    room_doc = {
        "room_id": room_id,
        "room_code": room_code,
        "host_player_id": host_player_id,
        "settings": settings_dict,
        "status": RoomStatus.WAITING.value,
        "active_game_id": None,
        "created_at": now,
        "updated_at": now,
    }
    await db.rooms.insert_one(dict(room_doc))

    player_doc = {
        "room_id": room_id,
        "player_id": host_player_id,
        "username": host_name,
        "username_lower": host_name.lower(),
        "avatar": guest["avatar"],
        "is_ai": False,
        "ai_personality": None,
        "is_ready": True,
        "is_spectator": False,
        "connection_status": ConnectionStatus.CONNECTED.value,
        "disconnected_at": None,
        "joined_at": now,
    }
    await db.players.insert_one(dict(player_doc))

    token = create_player_token(host_player_id, room_id)
    room_view = await get_room_view(db, room_code)
    return room_view, host_player_id, token


async def get_room_by_code(db: AsyncIOMotorDatabase, room_code: str) -> dict:
    code = sanitize_text(room_code, 10).upper()
    room = await db.rooms.find_one({"room_code": code}, {"_id": 0})
    if not room or room["status"] == RoomStatus.CLOSED.value:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Room '{code}' not found or has been closed.",
        )
    return room


async def get_room_players(db: AsyncIOMotorDatabase, room_id: str) -> List[dict]:
    return (
        await db.players.find({"room_id": room_id}, {"_id": 0})
        .sort("joined_at", 1)
        .to_list(length=30)
    )


async def get_room_view(db: AsyncIOMotorDatabase, room_code: str) -> RoomPublicView:
    room = await get_room_by_code(db, room_code)
    players = await get_room_players(db, room["room_id"])
    return RoomPublicView(
        room_id=room["room_id"],
        room_code=room["room_code"],
        host_player_id=room["host_player_id"],
        status=RoomStatus(room["status"]),
        settings=RoomSettingsSchema(**room["settings"]),
        players=[_serialize_player(p, room["host_player_id"]) for p in players],
        active_game_id=room.get("active_game_id"),
        created_at=room.get("created_at"),
    )


async def list_public_rooms(db: AsyncIOMotorDatabase) -> List[PublicRoomSummary]:
    rooms = (
        await db.rooms.find(
            {"settings.is_public": True, "status": RoomStatus.WAITING.value},
            {"_id": 0},
        )
        .sort("created_at", -1)
        .to_list(length=30)
    )
    summaries: List[PublicRoomSummary] = []
    for r in rooms:
        count = await db.players.count_documents({"room_id": r["room_id"], "is_spectator": False})
        summaries.append(
            PublicRoomSummary(
                room_code=r["room_code"],
                room_name=r["settings"]["room_name"],
                game_mode=GameMode(r["settings"]["game_mode"]),
                category=r["settings"]["category"],
                player_count=count,
                max_players=r["settings"]["max_players"],
                status=RoomStatus(r["status"]),
            )
        )
    return summaries


async def join_room(
    db: AsyncIOMotorDatabase,
    payload: JoinRoomRequest,
) -> Tuple[RoomPublicView, str, str]:
    room = await get_room_by_code(db, payload.room_code)
    room_id = room["room_id"]
    clean_name = sanitize_text(payload.username, 24)
    if len(clean_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username must be at least 2 characters.",
        )

    guest = await upsert_guest_user(db, payload.guest_id, clean_name, payload.avatar)
    player_id = guest["guest_id"]

    existing_self = await db.players.find_one(
        {"room_id": room_id, "player_id": player_id}, {"_id": 0}
    )
    if existing_self:
        # Rejoin existing player seat
        await db.players.update_one(
            {"room_id": room_id, "player_id": player_id},
            {
                "$set": {
                    "connection_status": ConnectionStatus.CONNECTED.value,
                    "disconnected_at": None,
                }
            },
        )
        token = create_player_token(player_id, room_id)
        return await get_room_view(db, room["room_code"]), player_id, token

    # Check active game late-join / spectator policy
    is_spectator = payload.spectator
    if room["status"] == RoomStatus.IN_GAME.value:
        if not room["settings"].get("allow_late_joining", False) and not is_spectator:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Game already in progress and late joining is disabled.",
            )
        if not room["settings"].get("allow_late_joining", False):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Game already in progress.",
            )
        is_spectator = True

    # Prevent duplicate usernames in the same room
    dup = await db.players.find_one(
        {"room_id": room_id, "username_lower": clean_name.lower()}, {"_id": 0}
    )
    if dup:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Username '{clean_name}' is already taken in this room.",
        )

    active_count = await db.players.count_documents(
        {"room_id": room_id, "is_spectator": False}
    )
    if not is_spectator and active_count >= room["settings"]["max_players"]:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Room is full.",
        )

    player_doc = {
        "room_id": room_id,
        "player_id": player_id,
        "username": clean_name,
        "username_lower": clean_name.lower(),
        "avatar": guest["avatar"],
        "is_ai": False,
        "ai_personality": None,
        "is_ready": False,
        "is_spectator": is_spectator,
        "connection_status": ConnectionStatus.CONNECTED.value,
        "disconnected_at": None,
        "joined_at": utc_now(),
    }
    await db.players.insert_one(dict(player_doc))
    await db.rooms.update_one({"room_id": room_id}, {"$set": {"updated_at": utc_now()}})

    token = create_player_token(player_id, room_id)
    return await get_room_view(db, room["room_code"]), player_id, token


async def update_player_profile_in_room(
    db: AsyncIOMotorDatabase,
    room_code: str,
    player_id: str,
    username: Optional[str],
    avatar: Optional[str],
) -> RoomPublicView:
    room = await get_room_by_code(db, room_code)
    if room["status"] != RoomStatus.WAITING.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot change username or avatar while a game is active.",
        )
    updates: dict = {}
    if username is not None:
        clean = sanitize_text(username, 24)
        if len(clean) < 2:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username must be at least 2 characters.",
            )
        dup = await db.players.find_one(
            {
                "room_id": room["room_id"],
                "username_lower": clean.lower(),
                "player_id": {"$ne": player_id},
            }
        )
        if dup:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Username '{clean}' is already taken in this room.",
            )
        updates["username"] = clean
        updates["username_lower"] = clean.lower()
    if avatar is not None:
        updates["avatar"] = avatar if avatar in AVATAR_IDS else "phantom"

    if updates:
        await db.players.update_one(
            {"room_id": room["room_id"], "player_id": player_id},
            {"$set": updates},
        )
    return await get_room_view(db, room_code)


async def set_player_ready(
    db: AsyncIOMotorDatabase,
    room_code: str,
    player_id: str,
    is_ready: bool,
) -> RoomPublicView:
    room = await get_room_by_code(db, room_code)
    res = await db.players.update_one(
        {"room_id": room["room_id"], "player_id": player_id},
        {"$set": {"is_ready": bool(is_ready)}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Player not in room.")
    return await get_room_view(db, room_code)


async def update_room_settings(
    db: AsyncIOMotorDatabase,
    room_code: str,
    actor_id: str,
    settings: RoomSettingsSchema,
) -> RoomPublicView:
    room = await get_room_by_code(db, room_code)
    if room["host_player_id"] != actor_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the host can edit settings.")
    if room["status"] == RoomStatus.IN_GAME.value:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cannot edit settings mid-game.")

    active_count = await db.players.count_documents({"room_id": room["room_id"], "is_spectator": False})
    if settings.max_players < active_count:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Max players cannot be lower than current player count ({active_count}).",
        )
    normalized = _normalize_settings(settings)
    normalized["room_name"] = sanitize_text(normalized["room_name"], 40) or "Secret Lounge"
    await db.rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {"settings": normalized, "updated_at": utc_now()}},
    )
    return await get_room_view(db, room_code)


async def add_ai_player(
    db: AsyncIOMotorDatabase,
    room_code: str,
    actor_id: str,
    personality: Optional[AIPersonality] = None,
    username: Optional[str] = None,
) -> RoomPublicView:
    room = await get_room_by_code(db, room_code)
    if room["host_player_id"] != actor_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the host can add AI players.")
    if not room["settings"].get("allow_ai_players", True):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="AI players are disabled in room settings.")
    if room["status"] == RoomStatus.IN_GAME.value:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cannot add AI players mid-game.")

    players = await get_room_players(db, room["room_id"])
    active_players = [p for p in players if not p.get("is_spectator")]
    if len(active_players) >= room["settings"]["max_players"]:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Room is full.")

    used_names = {p["username"].lower() for p in players}
    used_personalities = {p.get("ai_personality") for p in players if p.get("is_ai")}
    if personality is None:
        unused = [p for p in AIPersonality if p.value not in used_personalities]
        personality = _rng.choice(unused or list(AIPersonality))

    default_name, default_avatar = AI_ROSTER[personality]
    candidate_name = sanitize_text(username, 24) if username else default_name
    final_name = candidate_name
    suffix = 2
    while final_name.lower() in used_names:
        final_name = f"{candidate_name[:20]}{suffix}"
        suffix += 1

    ai_doc = {
        "room_id": room["room_id"],
        "player_id": generate_id("ai"),
        "username": final_name,
        "username_lower": final_name.lower(),
        "avatar": default_avatar,
        "is_ai": True,
        "ai_personality": personality.value,
        "is_ready": True,
        "is_spectator": False,
        "connection_status": ConnectionStatus.CONNECTED.value,
        "disconnected_at": None,
        "joined_at": utc_now(),
    }
    await db.players.insert_one(ai_doc)
    await db.rooms.update_one({"room_id": room["room_id"]}, {"$set": {"updated_at": utc_now()}})
    return await get_room_view(db, room_code)


async def remove_player(
    db: AsyncIOMotorDatabase,
    room_code: str,
    actor_id: str,
    target_player_id: str,
) -> RoomPublicView:
    room = await get_room_by_code(db, room_code)
    if room["host_player_id"] != actor_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the host can remove players.")
    if target_player_id == actor_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Host cannot kick themselves.")
    res = await db.players.delete_one({"room_id": room["room_id"], "player_id": target_player_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Player not found in room.")
    return await get_room_view(db, room_code)


async def migrate_host_if_needed(
    db: AsyncIOMotorDatabase,
    room: dict,
) -> Optional[str]:
    if not room["settings"].get("host_migration", True):
        return None
    players = await get_room_players(db, room["room_id"])
    candidates = [
        p
        for p in players
        if not p.get("is_ai")
        and p["player_id"] != room["host_player_id"]
        and p.get("connection_status") == ConnectionStatus.CONNECTED.value
    ]
    if not candidates:
        candidates = [
            p for p in players if not p.get("is_ai") and p["player_id"] != room["host_player_id"]
        ]
    if not candidates:
        return None
    new_host_id = candidates[0]["player_id"]
    await db.rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {"host_player_id": new_host_id, "updated_at": utc_now()}},
    )
    return new_host_id


async def leave_room(
    db: AsyncIOMotorDatabase,
    room_code: str,
    player_id: str,
) -> Optional[RoomPublicView]:
    room = await get_room_by_code(db, room_code)
    await db.players.delete_one({"room_id": room["room_id"], "player_id": player_id})
    remaining = await get_room_players(db, room["room_id"])
    human_remaining = [p for p in remaining if not p.get("is_ai")]
    if not human_remaining:
        await db.rooms.update_one(
            {"room_id": room["room_id"]},
            {"$set": {"status": RoomStatus.CLOSED.value, "updated_at": utc_now()}},
        )
        return None

    if room["host_player_id"] == player_id:
        new_host = await migrate_host_if_needed(db, room)
        if not new_host:
            await db.rooms.update_one(
                {"room_id": room["room_id"]},
                {"$set": {"status": RoomStatus.CLOSED.value, "updated_at": utc_now()}},
            )
            return None

    return await get_room_view(db, room_code)


async def close_room(
    db: AsyncIOMotorDatabase,
    room_code: str,
    actor_id: str,
) -> None:
    room = await get_room_by_code(db, room_code)
    if room["host_player_id"] != actor_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the host can close the room.")
    await db.rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {"status": RoomStatus.CLOSED.value, "updated_at": utc_now()}},
    )
