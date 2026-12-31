from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from app.api.deps import get_current_player
from app.database.mongodb import get_db
from app.schemas.api import (
    ChatMessageRequest,
    ClueSubmitRequest,
    FinalGuessRequest,
    VoteSubmitRequest,
)
from app.services import game_service

router = APIRouter(prefix="/api/games", tags=["games"])


async def _verify_game_membership(db: AsyncIOMotorDatabase, game_id: str, auth: dict) -> dict:
    game = await game_service.get_game_by_id(db, game_id)
    if auth.get("room_id") != game["room_id"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a member of this game's room.",
        )
    return game


@router.get("/{game_id}/state")
async def get_state(
    game_id: str,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    await _verify_game_membership(db, game_id, auth)
    state = await game_service.get_game_state_for_player(db, game_id, auth["sub"])
    return state.model_dump(mode="json")


@router.post("/{game_id}/ack-role")
async def acknowledge_role(
    game_id: str,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    await _verify_game_membership(db, game_id, auth)
    await game_service.acknowledge_role_reveal(db, game_id, auth["sub"])
    state = await game_service.get_game_state_for_player(db, game_id, auth["sub"])
    return state.model_dump(mode="json")


@router.post("/{game_id}/clue")
async def submit_clue(
    game_id: str,
    payload: ClueSubmitRequest,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    await _verify_game_membership(db, game_id, auth)
    state = await game_service.submit_clue(db, game_id, auth["sub"], payload.clue)
    return state.model_dump(mode="json")


@router.post("/{game_id}/chat")
async def post_chat(
    game_id: str,
    payload: ChatMessageRequest,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    await _verify_game_membership(db, game_id, auth)
    msg = await game_service.send_chat_message(db, game_id, auth["sub"], payload.message)
    return {"message": msg.model_dump(mode="json")}


@router.post("/{game_id}/advance-voting")
async def advance_voting(
    game_id: str,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    await _verify_game_membership(db, game_id, auth)
    state = await game_service.advance_to_voting_by_host(db, game_id, auth["sub"])
    return state.model_dump(mode="json")


@router.post("/{game_id}/vote")
async def submit_vote(
    game_id: str,
    payload: VoteSubmitRequest,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    await _verify_game_membership(db, game_id, auth)
    state = await game_service.submit_vote(db, game_id, auth["sub"], payload.target_player_id)
    return state.model_dump(mode="json")


@router.post("/{game_id}/final-guess")
async def submit_final_guess(
    game_id: str,
    payload: FinalGuessRequest,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    await _verify_game_membership(db, game_id, auth)
    state = await game_service.submit_final_guess(db, game_id, auth["sub"], payload.guess)
    return state.model_dump(mode="json")


@router.get("/{game_id}/results")
async def get_results(
    game_id: str,
    auth: dict = Depends(get_current_player),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    await _verify_game_membership(db, game_id, auth)
    return await game_service.get_game_results(db, game_id)
