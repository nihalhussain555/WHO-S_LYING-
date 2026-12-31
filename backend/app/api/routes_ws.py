from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status
from app.core.security import sanitize_text, verify_ws_token
from app.database.mongodb import get_db
from app.models.domain import RoomStatus
from app.services import game_service, room_service
from app.websocket.manager import ws_manager

router = APIRouter(tags=["websocket"])


@router.websocket("/ws/rooms/{room_code}")
async def room_websocket(websocket: WebSocket, room_code: str):
    token = websocket.query_params.get("token", "")
    db = await get_db()

    code = sanitize_text(room_code, 10).upper()
    room = await db.rooms.find_one({"room_code": code}, {"_id": 0})
    if not room or room["status"] == RoomStatus.CLOSED.value:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    payload = verify_ws_token(token, room["room_id"])
    if not payload:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    player_id = payload["sub"]
    player = await db.players.find_one(
        {"room_id": room["room_id"], "player_id": player_id}, {"_id": 0}
    )
    if not player:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await ws_manager.connect(websocket, code, player_id, db)

    # Send initial synchronized snapshot on connect / reconnect
    room_view = await room_service.get_room_view(db, code)
    await ws_manager.emit_room_event(
        db,
        code,
        "room_updated",
        {"reason": "player_reconnected", "player_id": player_id, "room": room_view.model_dump(mode="json")},
    )

    if room.get("active_game_id"):
        try:
            state = await game_service.get_game_state_for_player(
                db, room["active_game_id"], player_id
            )
            await websocket.send_json(
                {
                    "type": "state_sync",
                    "room_code": code,
                    "payload": state.model_dump(mode="json"),
                }
            )
        except Exception:
            pass

    try:
        while True:
            data = await websocket.receive_json()
            if not isinstance(data, dict):
                continue
            msg_type = data.get("type")
            if msg_type == "ping":
                await websocket.send_json({"type": "pong"})
            elif msg_type == "typing":
                is_typing = bool(data.get("is_typing", False))
                await ws_manager.emit_room_event(
                    db,
                    code,
                    "typing_indicator",
                    {
                        "player_id": player_id,
                        "username": player["username"],
                        "is_typing": is_typing,
                    },
                    persist=False,
                )
            elif msg_type == "reaction":
                emoji = sanitize_text(str(data.get("emoji", "")), 8)
                if emoji:
                    await ws_manager.emit_room_event(
                        db,
                        code,
                        "emoji_reaction",
                        {
                            "player_id": player_id,
                            "username": player["username"],
                            "emoji": emoji,
                        },
                        persist=False,
                    )
    except WebSocketDisconnect:
        fully_disconnected = await ws_manager.disconnect(websocket, code, player_id, db)
        if fully_disconnected:
            try:
                updated_room = await room_service.get_room_view(db, code)
                await ws_manager.emit_room_event(
                    db,
                    code,
                    "room_updated",
                    {"reason": "player_disconnected", "player_id": player_id, "room": updated_room.model_dump(mode="json")},
                )
            except Exception:
                pass
    except Exception:
        await ws_manager.disconnect(websocket, code, player_id, db)
