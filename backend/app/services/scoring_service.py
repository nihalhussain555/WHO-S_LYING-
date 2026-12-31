from collections import defaultdict
from typing import Dict, List, Optional
from motor.motor_asyncio import AsyncIOMotorDatabase
from app.database.mongodb import utc_now
from app.models.domain import DEFAULT_SCORING, GameMode, RoleType


async def calculate_and_persist_game_scores(
    db: AsyncIOMotorDatabase,
    game: dict,
    players: List[dict],
    rounds: List[dict],
    winner: str,
    final_guess_winner_id: Optional[str] = None,
) -> dict:
    """
    Computes idempotent scores for a finished game, updates users and leaderboards,
    and returns the full breakdown + MVP.
    """
    # Idempotency check: if scores already finalized on game doc, return them
    if game.get("scores_finalized") and game.get("score_summary"):
        return game["score_summary"]

    game_id = game["game_id"]
    game_mode = game["game_mode"]
    is_timed = game_mode == GameMode.TIMED_CHALLENGE.value

    points_by_player: Dict[str, int] = defaultdict(int)
    breakdown_by_player: Dict[str, List[dict]] = defaultdict(list)
    awarded_events: set[tuple] = set()

    def award(pid: str, event_key: str, reason: str, pts: int) -> None:
        if pts <= 0:
            return
        dedup = (pid, event_key)
        if dedup in awarded_events:
            return
        awarded_events.add(dedup)
        points_by_player[pid] += pts
        breakdown_by_player[pid].append({"reason": reason, "points": pts})

    # Collect roles from the last round (or across all rounds)
    latest_roles: Dict[str, dict] = {}
    for rnd in rounds:
        rnd_id = rnd["round_id"]
        role_docs = await db.player_roles.find({"round_id": rnd_id}, {"_id": 0}).to_list(length=50)
        role_map = {r["player_id"]: r for r in role_docs}
        for pid, rdoc in role_map.items():
            latest_roles[pid] = rdoc

        votes = await db.votes.find({"round_id": rnd_id}, {"_id": 0}).to_list(length=50)
        eliminated_id = rnd.get("eliminated_player_id")
        eliminated_role = role_map.get(eliminated_id, {}).get("role") if eliminated_id else None

        # Award correct identification when an imposter/undercover is voted out
        if eliminated_id and eliminated_role in (RoleType.IMPOSTER.value, RoleType.UNDERCOVER.value):
            for v in votes:
                if v["target_player_id"] == eliminated_id:
                    voter_id = v["voter_id"]
                    voter_role = role_map.get(voter_id, {}).get("role")
                    if voter_role == RoleType.INNOCENT.value:
                        award(
                            voter_id,
                            f"identify:{rnd_id}",
                            f"Round {rnd['round_number']}: Correctly voted out {eliminated_role}",
                            DEFAULT_SCORING["identify_imposter"],
                        )
                        if is_timed:
                            award(
                                voter_id,
                                f"timed:{rnd_id}",
                                f"Round {rnd['round_number']}: Timed Challenge bonus",
                                DEFAULT_SCORING["timed_bonus"],
                            )

        # Award imposter/undercover surviving a vote
        if votes and not eliminated_id or (
            eliminated_id and eliminated_role == RoleType.INNOCENT.value
        ):
            for pid, rdoc in role_map.items():
                if (
                    rdoc["role"] in (RoleType.IMPOSTER.value, RoleType.UNDERCOVER.value)
                    and not rdoc.get("eliminated")
                ):
                    award(
                        pid,
                        f"survive_vote:{rnd_id}",
                        f"Round {rnd['round_number']}: Survived vote undetected",
                        DEFAULT_SCORING["imposter_survives_vote"],
                    )

    # Final game outcome awards
    active_players = [p for p in players if not p.get("is_spectator")]
    last_round = rounds[-1] if rounds else None
    last_round_votes = (
        await db.votes.find({"round_id": last_round["round_id"]}, {"_id": 0}).to_list(length=50)
        if last_round
        else []
    )
    last_elim_id = last_round.get("eliminated_player_id") if last_round else None

    for p in active_players:
        pid = p["player_id"]
        rdoc = latest_roles.get(pid, {})
        role = rdoc.get("role", RoleType.INNOCENT.value)
        is_eliminated = bool(rdoc.get("eliminated", False))

        if winner == "innocent" and role == RoleType.INNOCENT.value:
            # Never award survival points to players who were already eliminated
            if not is_eliminated:
                award(
                    pid,
                    f"innocent_survives:{game_id}",
                    "Innocent victory & survived",
                    DEFAULT_SCORING["innocent_survives"],
                )
            if last_elim_id:
                for v in last_round_votes:
                    if v["voter_id"] == pid and v["target_player_id"] == last_elim_id:
                        award(
                            pid,
                            f"correct_final_vote:{game_id}",
                            "Correct final vote",
                            DEFAULT_SCORING["correct_final_vote"],
                        )

        if winner == "imposter" and role == RoleType.IMPOSTER.value:
            if final_guess_winner_id == pid:
                award(
                    pid,
                    f"imposter_guess:{game_id}",
                    "Guessed the secret word!",
                    DEFAULT_SCORING["imposter_guesses_word"],
                )
            elif not is_eliminated:
                award(
                    pid,
                    f"imposter_win:{game_id}",
                    "Imposter victory",
                    DEFAULT_SCORING["imposter_survives_vote"],
                )

        if winner == "undercover" and role == RoleType.UNDERCOVER.value:
            award(
                pid,
                f"undercover_win:{game_id}",
                "Undercover victory",
                DEFAULT_SCORING["undercover_wins"],
            )

    # Determine MVP (highest points among active players, tie-break by winning team)
    mvp_player_id = None
    best_score = -1
    for p in active_players:
        pid = p["player_id"]
        pts = points_by_player.get(pid, 0)
        if pts > best_score:
            best_score = pts
            mvp_player_id = pid

    now = utc_now()
    for p in active_players:
        pid = p["player_id"]
        pts = points_by_player.get(pid, 0)
        role = latest_roles.get(pid, {}).get("role", RoleType.INNOCENT.value)
        won = (
            (winner == "innocent" and role == RoleType.INNOCENT.value)
            or (winner == "imposter" and role == RoleType.IMPOSTER.value)
            or (winner == "undercover" and role == RoleType.UNDERCOVER.value)
        )
        guessed_correct = final_guess_winner_id == pid
        is_mvp = mvp_player_id == pid and pts > 0

        if not p.get("is_ai"):
            await db.users.update_one(
                {"guest_id": pid},
                {
                    "$inc": {
                        "statistics.games_played": 1,
                        "statistics.total_wins": 1 if won else 0,
                        "statistics.innocent_wins": 1 if (won and role == RoleType.INNOCENT.value) else 0,
                        "statistics.imposter_wins": 1 if (won and role == RoleType.IMPOSTER.value) else 0,
                        "statistics.undercover_wins": 1 if (won and role == RoleType.UNDERCOVER.value) else 0,
                        "statistics.correct_guesses": 1 if guessed_correct else 0,
                        "statistics.mvp_count": 1 if is_mvp else 0,
                        "statistics.total_points": pts,
                    }
                },
            )
            await db.leaderboards.update_one(
                {"player_id": pid},
                {
                    "$set": {"username": p["username"], "avatar": p["avatar"], "updated_at": now},
                    "$inc": {
                        "total_points": pts,
                        "total_wins": 1 if won else 0,
                        "games_played": 1,
                    },
                },
                upsert=True,
            )

    summary = {
        "points_by_player": dict(points_by_player),
        "breakdown_by_player": dict(breakdown_by_player),
        "mvp_player_id": mvp_player_id,
    }
    await db.games.update_one(
        {"game_id": game_id},
        {"$set": {"scores_finalized": True, "score_summary": summary}},
    )
    return summary


async def get_leaderboard(db: AsyncIOMotorDatabase, limit: int = 50) -> List[dict]:
    return (
        await db.leaderboards.find({}, {"_id": 0})
        .sort([("total_points", -1), ("total_wins", -1)])
        .limit(limit)
        .to_list(length=limit)
    )
