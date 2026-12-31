from fastapi import APIRouter, Depends, HTTPException, Request, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from app.api.deps import get_current_player
from app.core.rate_limit import client_rate_limit
from app.database.mongodb import get_db
from app.schemas.api import (
    AddAIRequest,
    CreateRoomRequest,
    JoinRoomRequest,
    ReadyRequest,
    RemovePlayerRequest,
    RoomSettingsSchema,
    UpdatePlayerRequest,
)
from app.services import game_service, room_service
from app.websocket.manager import ws_manager

router = APIRouter(prefix="/api/rooms", tags=["rooms"])


@router.get("/public")
async def get_public_rooms(
    request: Request,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    client_rate_limit(request, "public_rooms")
    return {"rooms": await room_service.list_public_rooms(db)}


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_room(
    payload: CreateRoomRequest,
    request: Request,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    client_rate_limit(request, "create_room", limit=30)
    room_view, player_id, token = await room_service.create_room(db, payload)
    return {
        "room": room_view.model_dump(mode="json"),
        "player_id": player_id,
        "token": token,
    }


@router.post("/join")
async def join_room(
    payload: JoinRoomRequest,
    request: Request,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    client_rate_limit(request, "join_room", limit=45)
    room_view, player_id, token = await room_service.join_room(db, payload)
    await ws_manager.emit_room_event(
        db,
        room_view.room_code,
        "player_joined",
        {"player_id": player_id, "room": room_view.model_dump(mode="json")},
    )
    return {
        "room": room_view.model_dump(mode="json"),
        "player_id": player_id,
        "token": token,
    }


@router.get("/{room_code}")
async def get_room(
    room_code: str,
    request: Request,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    client_rate_limit(request, "get_room")
    room_view = await room_service.get_room_view(db, room_code)
    return {"room": room_view.model_dump(mode="json")}


@router.patch("/{room_code}/settings")
async def update_settings(
    room_code: str,
    payload: RoomSettingsSchema,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    room = await room_service.get_room_by_code(db, room_code)
    if auth.get("room_id") != room["room_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this room.")
    room_view = await room_service.update_room_settings(db, room_code, auth["sub"], payload)
    await ws_manager.emit_room_event(
        db,
        room_view.room_code,
        "room_updated",
        {"reason": "settings_updated", "room": room_view.model_dump(mode="json")},
    )
    return {"room": room_view.model_dump(mode="json")}


@router.patch("/{room_code}/player")
async def update_player_profile(
    room_code: str,
    payload: UpdatePlayerRequest,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    room = await room_service.get_room_by_code(db, room_code)
    if auth.get("room_id") != room["room_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this room.")
    room_view = await room_service.update_player_profile_in_room(
        db, room_code, auth["sub"], payload.username, payload.avatar
    )
    await ws_manager.emit_room_event(
        db,
        room_view.room_code,
        "room_updated",
        {"reason": "player_updated", "room": room_view.model_dump(mode="json")},
    )
    return {"room": room_view.model_dump(mode="json")}


@router.post("/{room_code}/ready")
async def toggle_ready(
    room_code: str,
    payload: ReadyRequest,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    room = await room_service.get_room_by_code(db, room_code)
    if auth.get("room_id") != room["room_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this room.")
    room_view = await room_service.set_player_ready(db, room_code, auth["sub"], payload.is_ready)
    await ws_manager.emit_room_event(
        db,
        room_view.room_code,
        "player_ready",
        {"player_id": auth["sub"], "is_ready": payload.is_ready, "room": room_view.model_dump(mode="json")},
    )
    return {"room": room_view.model_dump(mode="json")}


@router.post("/{room_code}/ai/add")
async def add_ai(
    room_code: str,
    payload: AddAIRequest,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    room = await room_service.get_room_by_code(db, room_code)
    if auth.get("room_id") != room["room_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this room.")
    room_view = await room_service.add_ai_player(
        db, room_code, auth["sub"], payload.personality, payload.username
    )
    await ws_manager.emit_room_event(
        db,
        room_view.room_code,
        "player_joined",
        {"room": room_view.model_dump(mode="json")},
    )
    return {"room": room_view.model_dump(mode="json")}


@router.post("/{room_code}/players/remove")
async def remove_player(
    room_code: str,
    payload: RemovePlayerRequest,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    room = await room_service.get_room_by_code(db, room_code)
    if auth.get("room_id") != room["room_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this room.")
    room_view = await room_service.remove_player(db, room_code, auth["sub"], payload.target_player_id)
    await ws_manager.emit_room_event(
        db,
        room_view.room_code,
        "player_left",
        {"player_id": payload.target_player_id, "kicked": True, "room": room_view.model_dump(mode="json")},
    )
    return {"room": room_view.model_dump(mode="json")}


@router.post("/{room_code}/start")
async def start_room_game(
    room_code: str,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    room = await room_service.get_room_by_code(db, room_code)
    if auth.get("room_id") != room["room_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this room.")
    game = await game_service.start_game(db, room_code, auth["sub"])
    return {"game_id": game["game_id"], "room_code": room_code.upper()}


@router.post("/{room_code}/play-again")
async def play_again(
    room_code: str,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    room = await room_service.get_room_by_code(db, room_code)
    if auth.get("room_id") != room["room_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this room.")
    await game_service.return_room_to_lobby(db, room_code, auth["sub"])
    game = await game_service.start_game(db, room_code, auth["sub"])
    return {"game_id": game["game_id"], "room_code": room_code.upper()}


@router.post("/{room_code}/return-lobby")
async def return_to_lobby(
    room_code: str,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    room = await room_service.get_room_by_code(db, room_code)
    if auth.get("room_id") != room["room_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this room.")
    room_dict = await game_service.return_room_to_lobby(db, room_code, auth["sub"])
    return {"room": room_dict}


@router.post("/{room_code}/leave")
async def leave_room(
    room_code: str,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    room = await room_service.get_room_by_code(db, room_code)
    if auth.get("room_id") != room["room_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this room.")
    updated = await room_service.leave_room(db, room_code, auth["sub"])
    if updated:
        await ws_manager.emit_room_event(
            db,
            updated.room_code,
            "player_left",
            {"player_id": auth["sub"], "room": updated.model_dump(mode="json")},
        )
        return {"closed": False, "room": updated.model_dump(mode="json")}
    return {"closed": True, "room": None}


@router.post("/{room_code}/close")
async def close_room(
    room_code: str,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    room = await room_service.get_room_by_code(db, room_code)
    if auth.get("room_id") != room["room_id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this room.")
    await room_service.close_room(db, room_code, auth["sub"])
    await ws_manager.emit_room_event(
        db,
        room["room_code"],
        "room_updated",
        {"reason": "room_closed", "closed": True},
    )
    return {"closed": True}
