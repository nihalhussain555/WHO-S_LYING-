import asyncio
import secrets
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional
from fastapi import HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from app.core.security import generate_id, sanitize_text
from app.database.mongodb import utc_now
from app.models.domain import (
    ClueSubmissionMode,
    GameMode,
    GamePhase,
    RoleType,
    RoomStatus,
    TieRule,
)
from app.schemas.api import (
    ChatMessageView,
    CluePublicView,
    GameStateResponse,
    PlayerPublicView,
    PrivateRoleView,
    RoomSettingsSchema,
)
from app.services.ai_player_service import (
    choose_ai_vote,
    generate_ai_chat_message,
    generate_ai_clue,
    generate_ai_final_guess,
)
from app.services.category_service import pick_word_for_round
from app.services.role_service import (
    assign_roles_for_round,
    get_all_roles_for_round,
    get_player_role_doc,
)
from app.services.room_service import get_room_by_code, get_room_players, get_room_view
from app.services.scoring_service import calculate_and_persist_game_scores
from app.services.voting_service import cast_vote, get_round_votes, resolve_votes
from app.websocket.manager import ws_manager

_rng = secrets.SystemRandom()


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


async def _post_system_message(db: AsyncIOMotorDatabase, room_id: str, room_code: str, text: str) -> None:
    msg_doc = {
        "message_id": generate_id("msg"),
        "room_id": room_id,
        "player_id": "system",
        "username": "GAME MASTER",
        "avatar": "cipher",
        "message": text,
        "is_system": True,
        "created_at": utc_now(),
    }
    await db.messages.insert_one(dict(msg_doc))
    await ws_manager.emit_room_event(
        db,
        room_code,
        "message_received",
        {
            "message": {
                **msg_doc,
                "created_at": msg_doc["created_at"].isoformat(),
            }
        },
    )


async def start_game(
    db: AsyncIOMotorDatabase,
    room_code: str,
    actor_id: str,
) -> dict:
    room = await get_room_by_code(db, room_code)
    if room["host_player_id"] != actor_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the host can start the game.",
        )
    if room["status"] == RoomStatus.IN_GAME.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A game is already active in this room.",
        )

    players = await get_room_players(db, room["room_id"])
    active_players = [p for p in players if not p.get("is_spectator")]
    if len(active_players) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least 2 players are required to start the game.",
        )

    unready = [
        p["username"]
        for p in active_players
        if p["player_id"] != room["host_player_id"]
        and not p.get("is_ai")
        and not p.get("is_ready")
    ]
    if unready:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Waiting for players to ready up: {', '.join(unready)}",
        )

    settings = RoomSettingsSchema(**room["settings"])
    now = utc_now()
    game_id = generate_id("game")
    round_id = generate_id("rnd")

    undercover_mode = settings.game_mode == GameMode.UNDERCOVER
    secret_word, word_pair, resolved_category = await pick_word_for_round(
        db, settings.category, undercover_mode=undercover_mode
    )

    turn_order = [p["player_id"] for p in active_players]
    _rng.shuffle(turn_order)

    phase_ends_at = now + timedelta(seconds=settings.role_reveal_seconds)
    game_doc = {
        "game_id": game_id,
        "room_id": room["room_id"],
        "room_code": room["room_code"],
        "game_mode": settings.game_mode.value,
        "category": resolved_category,
        "round_number": 1,
        "total_rounds": settings.num_rounds,
        "current_round_id": round_id,
        "phase": GamePhase.ROLE_REVEAL.value,
        "phase_ends_at": phase_ends_at,
        "status": "active",
        "settings": settings.model_dump(),
        "winner": None,
        "winner_reason": None,
        "final_guess_player_id": None,
        "final_guess_result": None,
        "scores_finalized": False,
        "score_summary": None,
        "used_words": [secret_word],
        "created_at": now,
        "finished_at": None,
    }
    await db.games.insert_one(dict(game_doc))

    round_doc = {
        "round_id": round_id,
        "game_id": game_id,
        "round_number": 1,
        "secret_word": secret_word,
        "word_pair": word_pair,
        "turn_order": turn_order,
        "current_turn_index": 0,
        "status": "active",
        "eliminated_player_id": None,
        "eliminated_player_role": None,
        "vote_counts": {},
        "vote_tie": False,
        "ai_chat_done": False,
        "started_at": now,
        "ended_at": None,
    }
    await db.rounds.insert_one(dict(round_doc))

    role_docs = await assign_roles_for_round(
        db,
        round_id,
        active_players,
        settings.game_mode,
        settings.imposter_count,
        secret_word,
        word_pair,
    )

    await db.rooms.update_one(
        {"room_id": room["room_id"]},
        {
            "$set": {
                "status": RoomStatus.IN_GAME.value,
                "active_game_id": game_id,
                "updated_at": now,
            }
        },
    )

    # Clear old chat messages for fresh game session
    await db.messages.delete_many({"room_id": room["room_id"]})

    await ws_manager.emit_room_event(
        db,
        room["room_code"],
        "game_started",
        {
            "game_id": game_id,
            "room_code": room["room_code"],
            "phase": GamePhase.ROLE_REVEAL.value,
            "round_number": 1,
        },
    )

    # Send each human player ONLY their own private role event
    for rdoc in role_docs:
        await ws_manager.emit_room_event(
            db,
            room["room_code"],
            "role_assigned",
            {
                "game_id": game_id,
                "role": rdoc["role"],
                "secret_word": rdoc["private_word"],
            },
            target_player_id=rdoc["player_id"],
            persist=False,
        )

    await _post_system_message(
        db,
        room["room_id"],
        room["room_code"],
        f"Match started ({settings.game_mode.value.replace('_', ' ').title()}) • Category: {resolved_category}",
    )

    return game_doc


async def get_game_by_id(db: AsyncIOMotorDatabase, game_id: str) -> dict:
    game = await db.games.find_one({"game_id": game_id}, {"_id": 0})
    if not game:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game not found.")
    return game


async def get_game_state_for_player(
    db: AsyncIOMotorDatabase,
    game_id: str,
    player_id: str,
) -> GameStateResponse:
    game = await get_game_by_id(db, game_id)
    room = await get_room_by_code(db, game["room_code"])
    players = await get_room_players(db, room["room_id"])
    rnd = await db.rounds.find_one({"round_id": game["current_round_id"]}, {"_id": 0})
    role_map = await get_all_roles_for_round(db, rnd["round_id"])

    my_role_doc = role_map.get(player_id)
    my_role_view: Optional[PrivateRoleView] = None
    if my_role_doc:
        teammate_names: List[str] = []
        if my_role_doc["role"] == RoleType.IMPOSTER.value:
            teammate_names = [
                p["username"]
                for p in players
                if p["player_id"] != player_id
                and role_map.get(p["player_id"], {}).get("role") == RoleType.IMPOSTER.value
            ]
        my_role_view = PrivateRoleView(
            role=my_role_doc["role"],
            secret_word=my_role_doc.get("private_word"),
            has_acknowledged=bool(my_role_doc.get("has_acknowledged", False)),
            teammate_names=teammate_names,
        )

    settings = RoomSettingsSchema(**game["settings"])
    raw_clues = (
        await db.clues.find({"round_id": rnd["round_id"]}, {"_id": 0})
        .sort("submitted_at", 1)
        .to_list(length=50)
    )
    player_lookup = {p["player_id"]: p for p in players}
    clue_views: List[CluePublicView] = []
    submitted_ids = [c["player_id"] for c in raw_clues]

    # In anonymous mode, hide clue author during clue/discussion/voting until game over
    hide_authors = settings.anonymous_clues and game["phase"] not in (
        GamePhase.GAME_OVER.value,
    )
    for c in raw_clues:
        p = player_lookup.get(c["player_id"], {})
        clue_views.append(
            CluePublicView(
                clue_id=c["clue_id"],
                player_id=None if hide_authors else c["player_id"],
                username="Anonymous" if hide_authors else p.get("username", "Player"),
                avatar="cipher" if hide_authors else p.get("avatar", "phantom"),
                clue=c["clue"],
                submitted_at=c["submitted_at"],
            )
        )

    current_turn_player_id = None
    if (
        game["phase"] == GamePhase.CLUE_SUBMISSION.value
        and settings.clue_submission_mode == ClueSubmissionMode.TURN_BASED
    ):
        alive_order = [
            pid
            for pid in rnd.get("turn_order", [])
            if not role_map.get(pid, {}).get("eliminated", False) and pid not in submitted_ids
        ]
        if alive_order:
            current_turn_player_id = alive_order[0]

    votes = await get_round_votes(db, rnd["round_id"])
    voted_player_ids = [v["voter_id"] for v in votes]
    my_vote_target_id = next(
        (v["target_player_id"] for v in votes if v["voter_id"] == player_id),
        None,
    )

    messages_raw = (
        await db.messages.find({"room_id": room["room_id"]}, {"_id": 0})
        .sort("created_at", 1)
        .to_list(length=100)
    )
    messages = [ChatMessageView(**m) for m in messages_raw]

    player_views = [
        PlayerPublicView(
            player_id=p["player_id"],
            username=p["username"],
            avatar=p["avatar"],
            is_ai=bool(p.get("is_ai", False)),
            ai_personality=p.get("ai_personality"),
            is_host=p["player_id"] == room["host_player_id"],
            is_ready=bool(p.get("is_ready", False)),
            is_spectator=bool(p.get("is_spectator", False)),
            eliminated=bool(role_map.get(p["player_id"], {}).get("eliminated", False)),
            connection_status=p.get("connection_status", "connected"),
            joined_at=p.get("joined_at"),
        )
        for p in players
    ]

    return GameStateResponse(
        game_id=game["game_id"],
        room_code=game["room_code"],
        game_mode=GameMode(game["game_mode"]),
        category=game["category"],
        phase=GamePhase(game["phase"]),
        round_number=game["round_number"],
        total_rounds=game["total_rounds"],
        phase_ends_at=game.get("phase_ends_at"),
        server_time=utc_now(),
        players=player_views,
        my_role=my_role_view,
        clues=clue_views,
        clue_submitted_player_ids=submitted_ids,
        current_turn_player_id=current_turn_player_id,
        voted_player_ids=voted_player_ids,
        my_vote_target_id=my_vote_target_id,
        eliminated_player_id=rnd.get("eliminated_player_id"),
        eliminated_player_role=rnd.get("eliminated_player_role"),
        vote_counts=rnd.get("vote_counts", {})
        if game["phase"] in (GamePhase.VOTE_RESULT.value, GamePhase.FINAL_GUESS.value, GamePhase.GAME_OVER.value)
        else {},
        vote_tie=bool(rnd.get("vote_tie", False)),
        final_guess_player_id=game.get("final_guess_player_id"),
        final_guess_result=game.get("final_guess_result"),
        winner=game.get("winner"),
        winner_reason=game.get("winner_reason"),
        messages=messages,
        settings=settings,
    )


async def acknowledge_role_reveal(
    db: AsyncIOMotorDatabase,
    game_id: str,
    player_id: str,
) -> dict:
    game = await get_game_by_id(db, game_id)
    if game["phase"] != GamePhase.ROLE_REVEAL.value:
        return game
    rnd_id = game["current_round_id"]
    await db.player_roles.update_one(
        {"round_id": rnd_id, "player_id": player_id},
        {"$set": {"has_acknowledged": True}},
    )
    await ws_manager.emit_room_event(
        db,
        game["room_code"],
        "role_revealed",
        {"game_id": game_id, "player_id": player_id},
    )

    unacked = await db.player_roles.count_documents(
        {"round_id": rnd_id, "eliminated": False, "has_acknowledged": False}
    )
    if unacked == 0:
        await _transition_to_clue_submission(db, game)
    return await get_game_by_id(db, game_id)


async def _transition_to_clue_submission(db: AsyncIOMotorDatabase, game: dict) -> None:
    settings = RoomSettingsSchema(**game["settings"])
    now = utc_now()
    res = await db.games.update_one(
        {
            "game_id": game["game_id"],
            "phase": {"$in": [GamePhase.ROLE_REVEAL.value, GamePhase.VOTE_RESULT.value]},
        },
        {
            "$set": {
                "phase": GamePhase.CLUE_SUBMISSION.value,
                "phase_ends_at": now + timedelta(seconds=settings.clue_seconds),
            }
        },
    )
    if res.modified_count == 0:
        return

    await ws_manager.emit_room_event(
        db,
        game["room_code"],
        "round_started",
        {
            "game_id": game["game_id"],
            "round_number": game["round_number"],
            "phase": GamePhase.CLUE_SUBMISSION.value,
        },
    )
    await _run_ai_clues_if_ready(db, game["game_id"])


async def _run_ai_clues_if_ready(db: AsyncIOMotorDatabase, game_id: str) -> None:
    game = await db.games.find_one({"game_id": game_id}, {"_id": 0})
    if not game or game["phase"] != GamePhase.CLUE_SUBMISSION.value:
        return
    rnd = await db.rounds.find_one({"round_id": game["current_round_id"]}, {"_id": 0})
    room = await db.rooms.find_one({"room_id": game["room_id"]}, {"_id": 0})
    players = await get_room_players(db, room["room_id"])
    role_map = await get_all_roles_for_round(db, rnd["round_id"])
    existing_clues = await db.clues.find({"round_id": rnd["round_id"]}, {"_id": 0}).to_list(length=50)
    submitted_ids = {c["player_id"] for c in existing_clues}
    clue_texts = [c["clue"] for c in existing_clues]
    settings = RoomSettingsSchema(**game["settings"])

    ai_players = [
        p
        for p in players
        if p.get("is_ai")
        and not p.get("is_spectator")
        and not role_map.get(p["player_id"], {}).get("eliminated", False)
        and p["player_id"] not in submitted_ids
    ]

    if settings.clue_submission_mode == ClueSubmissionMode.TURN_BASED:
        alive_order = [
            pid
            for pid in rnd.get("turn_order", [])
            if not role_map.get(pid, {}).get("eliminated", False) and pid not in submitted_ids
        ]
        if not alive_order:
            await _transition_to_discussion(db, game_id)
            return
        next_pid = alive_order[0]
        next_ai = next((p for p in ai_players if p["player_id"] == next_pid), None)
        if not next_ai:
            return
        ai_targets = [next_ai]
    else:
        ai_targets = ai_players

    for ai in ai_targets:
        rdoc = role_map.get(ai["player_id"], {})
        role = rdoc.get("role", RoleType.INNOCENT.value)
        private_word = None if role == RoleType.IMPOSTER.value else rdoc.get("private_word")
        clue_text = await generate_ai_clue(
            ai, role, private_word, game["category"], clue_texts
        )
        clue_texts.append(clue_text)
        await _save_clue(db, game, rnd, ai, clue_text)

    # Check if all alive players have submitted
    await _check_all_clues_submitted(db, game_id)


async def _save_clue(
    db: AsyncIOMotorDatabase,
    game: dict,
    rnd: dict,
    player: dict,
    clue_text: str,
) -> None:
    now = utc_now()
    clue_doc = {
        "clue_id": generate_id("clue"),
        "round_id": rnd["round_id"],
        "game_id": game["game_id"],
        "player_id": player["player_id"],
        "clue": clue_text,
        "submitted_at": now,
    }
    try:
        await db.clues.insert_one(dict(clue_doc))
    except Exception:
        return
    await ws_manager.emit_room_event(
        db,
        game["room_code"],
        "clue_submitted",
        {
            "game_id": game["game_id"],
            "player_id": player["player_id"],
            "clue_id": clue_doc["clue_id"],
        },
    )


async def _check_all_clues_submitted(db: AsyncIOMotorDatabase, game_id: str) -> None:
    game = await db.games.find_one({"game_id": game_id}, {"_id": 0})
    if not game or game["phase"] != GamePhase.CLUE_SUBMISSION.value:
        return
    rnd_id = game["current_round_id"]
    alive_count = await db.player_roles.count_documents({"round_id": rnd_id, "eliminated": False})
    clue_count = await db.clues.count_documents({"round_id": rnd_id})
    if clue_count >= alive_count:
        await _transition_to_discussion(db, game_id)


async def submit_clue(
    db: AsyncIOMotorDatabase,
    game_id: str,
    player_id: str,
    clue_raw: str,
) -> GameStateResponse:
    game = await get_game_by_id(db, game_id)
    if game["phase"] != GamePhase.CLUE_SUBMISSION.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Clue submission phase is not active.",
        )

    rnd = await db.rounds.find_one({"round_id": game["current_round_id"]}, {"_id": 0})
    role_doc = await get_player_role_doc(db, rnd["round_id"], player_id)
    if not role_doc or role_doc.get("eliminated"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only active non-eliminated players can submit clues.",
        )

    existing = await db.clues.find_one({"round_id": rnd["round_id"], "player_id": player_id})
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already submitted your clue and cannot edit it.",
        )

    settings = RoomSettingsSchema(**game["settings"])
    if settings.clue_submission_mode == ClueSubmissionMode.TURN_BASED:
        role_map = await get_all_roles_for_round(db, rnd["round_id"])
        existing_clues = await db.clues.find({"round_id": rnd["round_id"]}, {"_id": 0}).to_list(length=50)
        submitted_ids = {c["player_id"] for c in existing_clues}
        alive_order = [
            pid
            for pid in rnd.get("turn_order", [])
            if not role_map.get(pid, {}).get("eliminated", False) and pid not in submitted_ids
        ]
        if alive_order and alive_order[0] != player_id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Wait for your turn to submit a clue.",
            )

    clean_clue = sanitize_text(clue_raw, 80)
    if not clean_clue:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Clue cannot be empty.")

    # Prevent accidental typing of exact secret word for non-imposters
    if role_doc.get("private_word") and clean_clue.lower() == role_doc["private_word"].lower():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Your clue cannot be the exact secret word!",
        )

    player = await db.players.find_one({"room_id": game["room_id"], "player_id": player_id}, {"_id": 0})
    await _save_clue(db, game, rnd, player, clean_clue)

    if settings.clue_submission_mode == ClueSubmissionMode.TURN_BASED:
        await _run_ai_clues_if_ready(db, game_id)
    else:
        await _check_all_clues_submitted(db, game_id)

    return await get_game_state_for_player(db, game_id, player_id)


async def _transition_to_discussion(db: AsyncIOMotorDatabase, game_id: str) -> None:
    game = await db.games.find_one({"game_id": game_id}, {"_id": 0})
    if not game:
        return
    settings = RoomSettingsSchema(**game["settings"])
    now = utc_now()
    res = await db.games.update_one(
        {"game_id": game_id, "phase": GamePhase.CLUE_SUBMISSION.value},
        {
            "$set": {
                "phase": GamePhase.DISCUSSION.value,
                "phase_ends_at": now + timedelta(seconds=settings.discussion_seconds),
            }
        },
    )
    if res.modified_count == 0:
        return

    await ws_manager.emit_room_event(
        db,
        game["room_code"],
        "discussion_started",
        {"game_id": game_id, "phase": GamePhase.DISCUSSION.value},
    )
    await _run_ai_discussion(db, game_id)


async def _run_ai_discussion(db: AsyncIOMotorDatabase, game_id: str) -> None:
    game = await db.games.find_one({"game_id": game_id}, {"_id": 0})
    if not game or game["phase"] != GamePhase.DISCUSSION.value:
        return
    rnd = await db.rounds.find_one({"round_id": game["current_round_id"]}, {"_id": 0})
    if rnd.get("ai_chat_done"):
        return
    await db.rounds.update_one({"round_id": rnd["round_id"]}, {"$set": {"ai_chat_done": True}})

    players = await get_room_players(db, game["room_id"])
    role_map = await get_all_roles_for_round(db, rnd["round_id"])
    clues = await db.clues.find({"round_id": rnd["round_id"]}, {"_id": 0}).to_list(length=50)
    alive_players = [
        p
        for p in players
        if not p.get("is_spectator") and not role_map.get(p["player_id"], {}).get("eliminated", False)
    ]
    ai_alive = [p for p in alive_players if p.get("is_ai")]
    for ai in ai_alive[:3]:
        rdoc = role_map.get(ai["player_id"], {})
        role = rdoc.get("role", RoleType.INNOCENT.value)
        private_word = None if role == RoleType.IMPOSTER.value else rdoc.get("private_word")
        text = await generate_ai_chat_message(ai, role, private_word, clues, alive_players)
        if text:
            msg_doc = {
                "message_id": generate_id("msg"),
                "room_id": game["room_id"],
                "player_id": ai["player_id"],
                "username": ai["username"],
                "avatar": ai["avatar"],
                "message": text,
                "is_system": False,
                "created_at": utc_now(),
            }
            await db.messages.insert_one(dict(msg_doc))
            await ws_manager.emit_room_event(
                db,
                game["room_code"],
                "message_received",
                {"message": {**msg_doc, "created_at": msg_doc["created_at"].isoformat()}},
            )


async def send_chat_message(
    db: AsyncIOMotorDatabase,
    game_id: str,
    player_id: str,
    text_raw: str,
) -> ChatMessageView:
    game = await get_game_by_id(db, game_id)
    player = await db.players.find_one({"room_id": game["room_id"], "player_id": player_id}, {"_id": 0})
    if not player:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Player not in this room.")
    clean = sanitize_text(text_raw, 300)
    if not clean:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Message cannot be empty.")

    msg_doc = {
        "message_id": generate_id("msg"),
        "room_id": game["room_id"],
        "player_id": player["player_id"],
        "username": player["username"],
        "avatar": player["avatar"],
        "message": clean,
        "is_system": False,
        "created_at": utc_now(),
    }
    await db.messages.insert_one(dict(msg_doc))
    await ws_manager.emit_room_event(
        db,
        game["room_code"],
        "message_received",
        {"message": {**msg_doc, "created_at": msg_doc["created_at"].isoformat()}},
    )
    return ChatMessageView(**msg_doc)


async def advance_to_voting_by_host(
    db: AsyncIOMotorDatabase,
    game_id: str,
    actor_id: str,
) -> GameStateResponse:
    game = await get_game_by_id(db, game_id)
    room = await get_room_by_code(db, game["room_code"])
    if room["host_player_id"] != actor_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only host can skip discussion.")
    if game["phase"] == GamePhase.DISCUSSION.value:
        await _transition_to_voting(db, game_id)
    return await get_game_state_for_player(db, game_id, actor_id)


async def _transition_to_voting(db: AsyncIOMotorDatabase, game_id: str) -> None:
    game = await db.games.find_one({"game_id": game_id}, {"_id": 0})
    if not game:
        return
    settings = RoomSettingsSchema(**game["settings"])
    now = utc_now()
    res = await db.games.update_one(
        {"game_id": game_id, "phase": GamePhase.DISCUSSION.value},
        {
            "$set": {
                "phase": GamePhase.VOTING.value,
                "phase_ends_at": now + timedelta(seconds=settings.voting_seconds),
            }
        },
    )
    if res.modified_count == 0:
        return

    await ws_manager.emit_room_event(
        db,
        game["room_code"],
        "voting_started",
        {"game_id": game_id, "phase": GamePhase.VOTING.value},
    )
    await _run_ai_votes(db, game_id)


async def _run_ai_votes(db: AsyncIOMotorDatabase, game_id: str) -> None:
    game = await db.games.find_one({"game_id": game_id}, {"_id": 0})
    if not game or game["phase"] != GamePhase.VOTING.value:
        return
    rnd = await db.rounds.find_one({"round_id": game["current_round_id"]}, {"_id": 0})
    players = await get_room_players(db, game["room_id"])
    role_map = await get_all_roles_for_round(db, rnd["round_id"])
    clues = await db.clues.find({"round_id": rnd["round_id"]}, {"_id": 0}).to_list(length=50)

    alive_players = [
        p
        for p in players
        if not p.get("is_spectator") and not role_map.get(p["player_id"], {}).get("eliminated", False)
    ]
    eligible_ids = [p["player_id"] for p in alive_players]
    ai_alive = [p for p in alive_players if p.get("is_ai")]

    for ai in ai_alive:
        rdoc = role_map.get(ai["player_id"], {})
        role = rdoc.get("role", RoleType.INNOCENT.value)
        private_word = None if role == RoleType.IMPOSTER.value else rdoc.get("private_word")
        target_id = await choose_ai_vote(ai, role, private_word, clues, alive_players)
        if target_id:
            await cast_vote(db, rnd["round_id"], ai["player_id"], target_id, eligible_ids)
            await ws_manager.emit_room_event(
                db,
                game["room_code"],
                "player_voted",
                {"game_id": game_id, "voter_id": ai["player_id"]},
            )

    await _check_all_votes_cast(db, game_id)


async def submit_vote(
    db: AsyncIOMotorDatabase,
    game_id: str,
    voter_id: str,
    target_player_id: str,
) -> GameStateResponse:
    game = await get_game_by_id(db, game_id)
    if game["phase"] != GamePhase.VOTING.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Voting phase is not active.",
        )

    rnd_id = game["current_round_id"]
    role_map = await get_all_roles_for_round(db, rnd_id)
    eligible_ids = [
        pid for pid, rdoc in role_map.items() if not rdoc.get("eliminated", False)
    ]
    await cast_vote(db, rnd_id, voter_id, target_player_id, eligible_ids)

    await ws_manager.emit_room_event(
        db,
        game["room_code"],
        "player_voted",
        {"game_id": game_id, "voter_id": voter_id},
    )

    await _check_all_votes_cast(db, game_id)
    return await get_game_state_for_player(db, game_id, voter_id)


async def _check_all_votes_cast(db: AsyncIOMotorDatabase, game_id: str) -> None:
    game = await db.games.find_one({"game_id": game_id}, {"_id": 0})
    if not game or game["phase"] != GamePhase.VOTING.value:
        return
    rnd_id = game["current_round_id"]
    alive_count = await db.player_roles.count_documents({"round_id": rnd_id, "eliminated": False})
    vote_count = await db.votes.count_documents({"round_id": rnd_id})
    if vote_count >= alive_count:
        await _finalize_voting(db, game_id)


async def _finalize_voting(db: AsyncIOMotorDatabase, game_id: str) -> None:
    game = await db.games.find_one({"game_id": game_id}, {"_id": 0})
    if not game:
        return
    settings = RoomSettingsSchema(**game["settings"])
    # Atomic phase lock so concurrent deadline + last-vote don't double resolve
    now = utc_now()
    lock_res = await db.games.update_one(
        {"game_id": game_id, "phase": GamePhase.VOTING.value},
        {
            "$set": {
                "phase": GamePhase.VOTE_RESULT.value,
                "phase_ends_at": now + timedelta(seconds=6),
            }
        },
    )
    if lock_res.modified_count == 0:
        return

    rnd_id = game["current_round_id"]
    eliminated_id, vote_counts, is_tie, _ = await resolve_votes(
        db, rnd_id, settings.tie_rule
    )
    role_map = await get_all_roles_for_round(db, rnd_id)
    eliminated_role = None

    if eliminated_id:
        eliminated_role = role_map.get(eliminated_id, {}).get("role")
        await db.player_roles.update_one(
            {"round_id": rnd_id, "player_id": eliminated_id},
            {"$set": {"eliminated": True}},
        )
        role_map[eliminated_id]["eliminated"] = True

    await db.rounds.update_one(
        {"round_id": rnd_id},
        {
            "$set": {
                "eliminated_player_id": eliminated_id,
                "eliminated_player_role": eliminated_role,
                "vote_counts": vote_counts,
                "vote_tie": is_tie,
                "status": "completed",
                "ended_at": now,
            }
        },
    )

    await ws_manager.emit_room_event(
        db,
        game["room_code"],
        "voting_completed",
        {
            "game_id": game_id,
            "vote_counts": vote_counts,
            "vote_tie": is_tie,
            "eliminated_player_id": eliminated_id,
        },
    )

    if eliminated_id:
        await ws_manager.emit_room_event(
            db,
            game["room_code"],
            "player_eliminated",
            {
                "game_id": game_id,
                "player_id": eliminated_id,
                "role": eliminated_role,
            },
        )

    # Evaluate post-elimination win / final guess conditions
    alive_roles = [r for r in role_map.values() if not r.get("eliminated", False)]
    alive_imposters = [
        r for r in alive_roles if r["role"] in (RoleType.IMPOSTER.value, RoleType.UNDERCOVER.value)
    ]
    alive_innocents = [r for r in alive_roles if r["role"] == RoleType.INNOCENT.value]

    # Case 1: All imposters/undercovers eliminated!
    if len(alive_imposters) == 0:
        if (
            eliminated_role == RoleType.IMPOSTER.value
            and settings.allow_imposter_final_guess
            and game["game_mode"] != GameMode.UNDERCOVER.value
        ):
            # Transition to FINAL_GUESS
            await db.games.update_one(
                {"game_id": game_id},
                {
                    "$set": {
                        "phase": GamePhase.FINAL_GUESS.value,
                        "phase_ends_at": now + timedelta(seconds=settings.final_guess_seconds),
                        "final_guess_player_id": eliminated_id,
                    }
                },
            )
            elim_player = await db.players.find_one(
                {"room_id": game["room_id"], "player_id": eliminated_id}, {"_id": 0}
            )
            if elim_player and elim_player.get("is_ai"):
                clues = await db.clues.find({"round_id": rnd_id}, {"_id": 0}).to_list(length=50)
                ai_guess = await generate_ai_final_guess(
                    game["category"], [c["clue"] for c in clues]
                )
                await _resolve_final_guess(db, game_id, eliminated_id, ai_guess)
            return

        # Innocents win immediately
        await _finish_game(
            db,
            game_id,
            winner="innocent",
            reason="All imposters were eliminated!"
            if game["game_mode"] != GameMode.UNDERCOVER.value
            else "All undercover players were eliminated!",
        )
        return

    # Case 2: Parity / outnumber win for remaining imposters/undercovers
    if len(alive_imposters) >= len(alive_innocents):
        win_side = (
            "undercover"
            if game["game_mode"] == GameMode.UNDERCOVER.value
            else "imposter"
        )
        await _finish_game(
            db,
            game_id,
            winner=win_side,
            reason="The deceivers reached parity with the innocent players!",
        )
        return

    # Case 3: Game continues if more rounds remain, otherwise imposters survive and win
    if game["round_number"] >= game["total_rounds"]:
        win_side = (
            "undercover"
            if game["game_mode"] == GameMode.UNDERCOVER.value
            else "imposter"
        )
        await _finish_game(
            db,
            game_id,
            winner=win_side,
            reason="The deceivers survived until the final round!",
        )
        return
    # Otherwise VOTE_RESULT stays briefly (~6s) and advances to next round in tick or immediately


async def submit_final_guess(
    db: AsyncIOMotorDatabase,
    game_id: str,
    player_id: str,
    guess_raw: str,
) -> GameStateResponse:
    game = await get_game_by_id(db, game_id)
    if game["phase"] != GamePhase.FINAL_GUESS.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Final guess phase is not active.",
        )
    if game.get("final_guess_player_id") != player_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the eliminated imposter may submit the final guess.",
        )
    clean_guess = sanitize_text(guess_raw, 60)
    if not clean_guess:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Guess cannot be empty.")

    await _resolve_final_guess(db, game_id, player_id, clean_guess)
    return await get_game_state_for_player(db, game_id, player_id)


async def _resolve_final_guess(
    db: AsyncIOMotorDatabase,
    game_id: str,
    player_id: str,
    guess_text: str,
) -> None:
    game = await db.games.find_one({"game_id": game_id}, {"_id": 0})
    if not game or game["phase"] != GamePhase.FINAL_GUESS.value:
        return
    rnd = await db.rounds.find_one({"round_id": game["current_round_id"]}, {"_id": 0})
    secret_word = (rnd.get("secret_word") or "").strip()
    is_correct = guess_text.strip().lower() == secret_word.lower()

    result = {
        "player_id": player_id,
        "guess": guess_text,
        "correct": is_correct,
        "secret_word": secret_word,
    }
    await db.games.update_one(
        {"game_id": game_id},
        {"$set": {"final_guess_result": result}},
    )
    await ws_manager.emit_room_event(
        db,
        game["room_code"],
        "final_guess_submitted",
        {"game_id": game_id, **result},
    )

    if is_correct:
        await _finish_game(
            db,
            game_id,
            winner="imposter",
            reason=f"The imposter correctly guessed the secret word '{secret_word}'!",
            final_guess_winner_id=player_id,
        )
    else:
        await _finish_game(
            db,
            game_id,
            winner="innocent",
            reason=f"The imposter guessed '{guess_text}' — wrong! Secret word was '{secret_word}'.",
        )


async def _advance_to_next_round(db: AsyncIOMotorDatabase, game_id: str) -> None:
    game = await db.games.find_one({"game_id": game_id}, {"_id": 0})
    if not game or game["phase"] != GamePhase.VOTE_RESULT.value:
        return
    if game["round_number"] >= game["total_rounds"]:
        return

    settings = RoomSettingsSchema(**game["settings"])
    prev_rnd = await db.rounds.find_one({"round_id": game["current_round_id"]}, {"_id": 0})
    prev_roles = await db.player_roles.find({"round_id": prev_rnd["round_id"]}, {"_id": 0}).to_list(length=50)

    next_round_num = game["round_number"] + 1
    next_round_id = generate_id("rnd")
    now = utc_now()

    # Keep the same secret word across rounds of the same match so clues carry over,
    # while surviving players keep their roles & eliminated status.
    next_round_doc = {
        "round_id": next_round_id,
        "game_id": game_id,
        "round_number": next_round_num,
        "secret_word": prev_rnd["secret_word"],
        "word_pair": prev_rnd.get("word_pair"),
        "turn_order": prev_rnd.get("turn_order", []),
        "current_turn_index": 0,
        "status": "active",
        "eliminated_player_id": None,
        "eliminated_player_role": None,
        "vote_counts": {},
        "vote_tie": False,
        "ai_chat_done": False,
        "started_at": now,
        "ended_at": None,
    }
    await db.rounds.insert_one(dict(next_round_doc))

    new_role_docs = []
    for pr in prev_roles:
        new_role_docs.append(
            {
                "round_id": next_round_id,
                "player_id": pr["player_id"],
                "role": pr["role"],
                "private_word": pr.get("private_word"),
                "eliminated": bool(pr.get("eliminated", False)),
                "has_acknowledged": True,
            }
        )
    if new_role_docs:
        await db.player_roles.insert_many(new_role_docs)

    res = await db.games.update_one(
        {"game_id": game_id, "phase": GamePhase.VOTE_RESULT.value},
        {
            "$set": {
                "round_number": next_round_num,
                "current_round_id": next_round_id,
                "phase": GamePhase.CLUE_SUBMISSION.value,
                "phase_ends_at": now + timedelta(seconds=settings.clue_seconds),
            }
        },
    )
    if res.modified_count == 0:
        return

    await ws_manager.emit_room_event(
        db,
        game["room_code"],
        "round_started",
        {
            "game_id": game_id,
            "round_number": next_round_num,
            "phase": GamePhase.CLUE_SUBMISSION.value,
        },
    )
    await _run_ai_clues_if_ready(db, game_id)


async def _finish_game(
    db: AsyncIOMotorDatabase,
    game_id: str,
    winner: str,
    reason: str,
    final_guess_winner_id: Optional[str] = None,
) -> None:
    now = utc_now()
    res = await db.games.update_one(
        {"game_id": game_id, "status": "active"},
        {
            "$set": {
                "status": "finished",
                "phase": GamePhase.GAME_OVER.value,
                "phase_ends_at": None,
                "winner": winner,
                "winner_reason": reason,
                "finished_at": now,
            }
        },
    )
    if res.modified_count == 0:
        return

    game = await db.games.find_one({"game_id": game_id}, {"_id": 0})
    players = await get_room_players(db, game["room_id"])
    rounds = (
        await db.rounds.find({"game_id": game_id}, {"_id": 0})
        .sort("round_number", 1)
        .to_list(length=20)
    )
    score_summary = await calculate_and_persist_game_scores(
        db, game, players, rounds, winner, final_guess_winner_id=final_guess_winner_id
    )

    await db.rooms.update_one(
        {"room_id": game["room_id"]},
        {"$set": {"status": RoomStatus.FINISHED.value, "updated_at": now}},
    )

    await ws_manager.emit_room_event(
        db,
        game["room_code"],
        "game_finished",
        {
            "game_id": game_id,
            "winner": winner,
            "winner_reason": reason,
            "mvp_player_id": score_summary.get("mvp_player_id"),
        },
    )


async def get_game_results(db: AsyncIOMotorDatabase, game_id: str) -> dict:
    game = await get_game_by_id(db, game_id)
    if game["phase"] != GamePhase.GAME_OVER.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Results are only available once the game has finished.",
        )
    players = await get_room_players(db, game["room_id"])
    rounds = (
        await db.rounds.find({"game_id": game_id}, {"_id": 0})
        .sort("round_number", 1)
        .to_list(length=20)
    )
    last_round = rounds[-1]
    role_map = await get_all_roles_for_round(db, last_round["round_id"])
    player_lookup = {p["player_id"]: p for p in players}

    round_details = []
    for rnd in rounds:
        clues = (
            await db.clues.find({"round_id": rnd["round_id"]}, {"_id": 0})
            .sort("submitted_at", 1)
            .to_list(length=50)
        )
        votes = await db.votes.find({"round_id": rnd["round_id"]}, {"_id": 0}).to_list(length=50)
        round_details.append(
            {
                "round_number": rnd["round_number"],
                "secret_word": rnd["secret_word"],
                "word_pair": rnd.get("word_pair"),
                "eliminated_player_id": rnd.get("eliminated_player_id"),
                "eliminated_player_role": rnd.get("eliminated_player_role"),
                "vote_counts": rnd.get("vote_counts", {}),
                "vote_tie": rnd.get("vote_tie", False),
                "clues": [
                    {
                        "player_id": c["player_id"],
                        "username": player_lookup.get(c["player_id"], {}).get("username", "Unknown"),
                        "avatar": player_lookup.get(c["player_id"], {}).get("avatar", "phantom"),
                        "clue": c["clue"],
                    }
                    for c in clues
                ],
                "votes": [
                    {
                        "voter_id": v["voter_id"],
                        "voter_name": player_lookup.get(v["voter_id"], {}).get("username", "Unknown"),
                        "target_player_id": v["target_player_id"],
                        "target_name": player_lookup.get(v["target_player_id"], {}).get("username", "Unknown"),
                    }
                    for v in votes
                ],
            }
        )

    score_summary = game.get("score_summary") or {}
    points_map = score_summary.get("points_by_player", {})
    breakdown_map = score_summary.get("breakdown_by_player", {})

    player_results = []
    for p in players:
        if p.get("is_spectator"):
            continue
        pid = p["player_id"]
        rdoc = role_map.get(pid, {})
        player_results.append(
            {
                "player_id": pid,
                "username": p["username"],
                "avatar": p["avatar"],
                "is_ai": bool(p.get("is_ai", False)),
                "role": rdoc.get("role", RoleType.INNOCENT.value),
                "private_word": rdoc.get("private_word"),
                "eliminated": bool(rdoc.get("eliminated", False)),
                "points_earned": points_map.get(pid, 0),
                "points_breakdown": breakdown_map.get(pid, []),
            }
        )

    return {
        "game_id": game["game_id"],
        "room_code": game["room_code"],
        "game_mode": game["game_mode"],
        "category": game["category"],
        "winner": game["winner"],
        "winner_reason": game["winner_reason"],
        "secret_word": last_round["secret_word"],
        "word_pair": last_round.get("word_pair"),
        "mvp_player_id": score_summary.get("mvp_player_id"),
        "final_guess_result": game.get("final_guess_result"),
        "players": player_results,
        "rounds": round_details,
    }


async def return_room_to_lobby(
    db: AsyncIOMotorDatabase,
    room_code: str,
    actor_id: str,
) -> dict:
    room = await get_room_by_code(db, room_code)
    if room["host_player_id"] != actor_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only host can return to lobby.")
    await db.rooms.update_one(
        {"room_id": room["room_id"]},
        {"$set": {"status": RoomStatus.WAITING.value, "active_game_id": None, "updated_at": utc_now()}},
    )
    # Keep host & AI ready, reset human non-host ready flags
    await db.players.update_many(
        {"room_id": room["room_id"], "is_ai": False, "player_id": {"$ne": room["host_player_id"]}},
        {"$set": {"is_ready": False}},
    )
    room_view = await get_room_view(db, room_code)
    await ws_manager.emit_room_event(
        db,
        room["room_code"],
        "game_restarted",
        {"room_code": room["room_code"], "room": room_view.model_dump(mode="json")},
    )
    return room_view.model_dump(mode="json")


async def process_expired_phases(db: AsyncIOMotorDatabase) -> None:
    """Authoritative backend timer loop: transitions expired game phases."""
    now = utc_now()
    active_games = await db.games.find(
        {"status": "active", "phase_ends_at": {"$ne": None}},
        {"_id": 0},
    ).to_list(length=200)

    for game in active_games:
        deadline = _as_utc(game.get("phase_ends_at"))
        if not deadline or deadline > now:
            continue

        phase = game["phase"]
        gid = game["game_id"]
        if phase == GamePhase.ROLE_REVEAL.value:
            await _transition_to_clue_submission(db, game)
        elif phase == GamePhase.CLUE_SUBMISSION.value:
            await _transition_to_discussion(db, gid)
        elif phase == GamePhase.DISCUSSION.value:
            await _transition_to_voting(db, gid)
        elif phase == GamePhase.VOTING.value:
            await _finalize_voting(db, gid)
        elif phase == GamePhase.VOTE_RESULT.value:
            await _advance_to_next_round(db, gid)
        elif phase == GamePhase.FINAL_GUESS.value:
            await _finish_game(
                db,
                gid,
                winner="innocent",
                reason="Imposter ran out of time on the final guess!",
            )
