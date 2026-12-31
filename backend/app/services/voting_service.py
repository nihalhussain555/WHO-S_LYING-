import secrets
from collections import Counter
from typing import Dict, List, Optional, Tuple
from fastapi import HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from app.database.mongodb import utc_now
from app.models.domain import TieRule

_rng = secrets.SystemRandom()


async def cast_vote(
    db: AsyncIOMotorDatabase,
    round_id: str,
    voter_id: str,
    target_player_id: str,
    eligible_player_ids: List[str],
) -> None:
    if voter_id not in eligible_player_ids:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only active, non-eliminated players can vote.",
        )
    if voter_id == target_player_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot vote for yourself.",
        )
    if target_player_id not in eligible_player_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected target is not an eligible player.",
        )

    now = utc_now()
    # Allow changing vote before voting ends without creating duplicate votes
    await db.votes.update_one(
        {"round_id": round_id, "voter_id": voter_id},
        {
            "$set": {
                "target_player_id": target_player_id,
                "submitted_at": now,
            }
        },
        upsert=True,
    )


async def get_round_votes(db: AsyncIOMotorDatabase, round_id: str) -> List[dict]:
    return await db.votes.find({"round_id": round_id}, {"_id": 0}).to_list(length=50)


async def resolve_votes(
    db: AsyncIOMotorDatabase,
    round_id: str,
    tie_rule: TieRule,
) -> Tuple[Optional[str], Dict[str, int], bool, List[dict]]:
    """
    Tallies votes for a round.
    Returns (eliminated_player_id_or_none, vote_counts, is_tie, raw_votes).
    """
    votes = await get_round_votes(db, round_id)
    if not votes:
        return None, {}, False, []

    counts = Counter(v["target_player_id"] for v in votes)
    vote_counts = dict(counts)
    max_votes = max(counts.values())
    top_candidates = [pid for pid, c in counts.items() if c == max_votes]

    if len(top_candidates) > 1:
        if tie_rule == TieRule.RANDOM_TIED:
            chosen = _rng.choice(top_candidates)
            return chosen, vote_counts, True, votes
        return None, vote_counts, True, votes

    return top_candidates[0], vote_counts, False, votes
