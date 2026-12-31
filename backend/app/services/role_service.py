import secrets
from typing import Dict, List, Optional
from motor.motor_asyncio import AsyncIOMotorDatabase
from app.models.domain import GameMode, RoleType

_rng = secrets.SystemRandom()


def compute_effective_imposter_count(
    player_count: int,
    requested_imposters: int,
    game_mode: GameMode,
) -> int:
    if player_count <= 2:
        return 1
    if game_mode == GameMode.DOUBLE_IMPOSTER:
        desired = max(2, requested_imposters)
    else:
        desired = max(1, requested_imposters)
    max_allowed = max(1, (player_count - 1) // 2)
    return min(desired, max_allowed)


async def assign_roles_for_round(
    db: AsyncIOMotorDatabase,
    round_id: str,
    players: List[dict],
    game_mode: GameMode,
    imposter_count: int,
    secret_word: str,
    word_pair: Optional[dict],
) -> List[dict]:
    """Securely assigns server-side roles and persists them in player_roles."""
    active_players = [p for p in players if not p.get("is_spectator")]
    shuffled = list(active_players)
    _rng.shuffle(shuffled)

    count = compute_effective_imposter_count(
        len(shuffled), imposter_count, game_mode
    )
    special_ids = {p["player_id"] for p in shuffled[:count]}

    is_undercover = game_mode == GameMode.UNDERCOVER and word_pair is not None
    role_docs: List[dict] = []

    for player in active_players:
        pid = player["player_id"]
        if pid in special_ids:
            if is_undercover:
                role = RoleType.UNDERCOVER.value
                private_word = word_pair["undercover"]
            else:
                role = RoleType.IMPOSTER.value
                private_word = None  # NEVER give secret word to an imposter!
        else:
            role = RoleType.INNOCENT.value
            private_word = secret_word

        doc = {
            "round_id": round_id,
            "player_id": pid,
            "role": role,
            "private_word": private_word,
            "eliminated": False,
            "has_acknowledged": bool(player.get("is_ai")),
        }
        role_docs.append(doc)

    if role_docs:
        await db.player_roles.insert_many([dict(d) for d in role_docs])
    return role_docs


async def get_player_role_doc(
    db: AsyncIOMotorDatabase,
    round_id: str,
    player_id: str,
) -> Optional[dict]:
    return await db.player_roles.find_one(
        {"round_id": round_id, "player_id": player_id},
        {"_id": 0},
    )


async def get_all_roles_for_round(
    db: AsyncIOMotorDatabase,
    round_id: str,
) -> Dict[str, dict]:
    docs = await db.player_roles.find({"round_id": round_id}, {"_id": 0}).to_list(length=50)
    return {d["player_id"]: d for d in docs}
