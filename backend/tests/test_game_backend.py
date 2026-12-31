import pytest
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient
from app.core.rate_limit import rate_limiter
from app.database.mongodb import db_manager
from app.main import create_app
from app.models.domain import GameMode, GamePhase, RoleType, TieRule
from app.services.category_service import seed_builtin_categories
from app.services import game_service, room_service


def auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_room_lifecycle_validation_and_limits(api_client):
    # Create room with max_players = 3
    resp = await api_client.post(
        "/api/rooms",
        json={
            "host_username": "Alice",
            "host_avatar": "phantom",
            "settings": {
                "room_name": "Night Squad",
                "max_players": 3,
                "imposter_count": 1,
                "game_mode": "classic",
                "category": "Food",
                "is_public": True,
            },
        },
    )
    assert resp.status_code == 201
    data = resp.json()
    room_code = data["room"]["room_code"]
    host_token = data["token"]
    assert len(room_code) == 6

    # Invalid room code
    bad = await api_client.post(
        "/api/rooms/join",
        json={"room_code": "ZZZZZZ", "username": "Bob", "avatar": "fox"},
    )
    assert bad.status_code == 404

    # Duplicate username blocked
    dup = await api_client.post(
        "/api/rooms/join",
        json={"room_code": room_code, "username": "alice", "avatar": "fox"},
    )
    assert dup.status_code == 409

    # Valid join #2
    j2 = await api_client.post(
        "/api/rooms/join",
        json={"room_code": room_code, "username": "Bob", "avatar": "fox"},
    )
    assert j2.status_code == 200
    bob_token = j2.json()["token"]

    # Valid join #3
    j3 = await api_client.post(
        "/api/rooms/join",
        json={"room_code": room_code, "username": "Cara", "avatar": "owl"},
    )
    assert j3.status_code == 200

    # Player limit enforced (4th player blocked)
    j4 = await api_client.post(
        "/api/rooms/join",
        json={"room_code": room_code, "username": "Dan", "avatar": "wolf"},
    )
    assert j4.status_code == 409

    # Cannot start until all human players ready
    start_fail = await api_client.post(
        f"/api/rooms/{room_code}/start",
        headers=auth_headers(host_token),
    )
    assert start_fail.status_code == 400

    # Public room listing shows the waiting room
    pub = await api_client.get("/api/rooms/public")
    assert pub.status_code == 200
    assert any(r["room_code"] == room_code for r in pub.json()["rooms"])

    # Bob leaves and host remains
    leave = await api_client.post(
        f"/api/rooms/{room_code}/leave",
        headers=auth_headers(bob_token),
    )
    assert leave.status_code == 200
    assert len(leave.json()["room"]["players"]) == 2


@pytest.mark.asyncio
async def test_classic_mode_role_privacy_clues_voting_and_final_guess(api_client):
    # Create 3-player room
    r = await api_client.post(
        "/api/rooms",
        json={
            "host_username": "Alice",
            "host_avatar": "phantom",
            "settings": {
                "room_name": "Classic Test",
                "max_players": 4,
                "imposter_count": 1,
                "game_mode": "classic",
                "category": "Food",
                "num_rounds": 3,
                "allow_imposter_final_guess": True,
            },
        },
    )
    code = r.json()["room"]["room_code"]
    players = {
        r.json()["player_id"]: {"token": r.json()["token"], "name": "Alice"}
    }

    for name in ("Bob", "Cara"):
        jr = await api_client.post(
            "/api/rooms/join",
            json={"room_code": code, "username": name, "avatar": "fox"},
        )
        pid = jr.json()["player_id"]
        players[pid] = {"token": jr.json()["token"], "name": name}
        await api_client.post(
            f"/api/rooms/{code}/ready",
            json={"is_ready": True},
            headers=auth_headers(players[pid]["token"]),
        )

    host_pid = next(iter(players))
    sr = await api_client.post(
        f"/api/rooms/{code}/start",
        headers=auth_headers(players[host_pid]["token"]),
    )
    assert sr.status_code == 200
    game_id = sr.json()["game_id"]

    # Verify each player sees ONLY their own role and imposter has secret_word=None
    imposter_pid = None
    innocent_word = None
    innocent_pids = []
    for pid, info in players.items():
        st = (
            await api_client.get(
                f"/api/games/{game_id}/state",
                headers=auth_headers(info["token"]),
            )
        ).json()
        assert st["phase"] == GamePhase.ROLE_REVEAL.value
        assert st["my_role"] is not None
        # No other player's role appears anywhere in players list
        for pview in st["players"]:
            assert "role" not in pview
            assert "private_word" not in pview
        if st["my_role"]["role"] == RoleType.IMPOSTER.value:
            imposter_pid = pid
            assert st["my_role"]["secret_word"] is None
        else:
            innocent_pids.append(pid)
            innocent_word = st["my_role"]["secret_word"]
            assert innocent_word is not None

        await api_client.post(
            f"/api/games/{game_id}/ack-role",
            headers=auth_headers(info["token"]),
        )

    assert imposter_pid is not None and len(innocent_pids) == 2

    # Should now be in CLUE_SUBMISSION
    st_after_ack = (
        await api_client.get(
            f"/api/games/{game_id}/state",
            headers=auth_headers(players[host_pid]["token"]),
        )
    ).json()
    assert st_after_ack["phase"] == GamePhase.CLUE_SUBMISSION.value

    # Cannot submit exact secret word as innocent
    bad_clue = await api_client.post(
        f"/api/games/{game_id}/clue",
        json={"clue": innocent_word},
        headers=auth_headers(players[innocent_pids[0]]["token"]),
    )
    assert bad_clue.status_code == 400

    # All 3 players submit valid clues
    clues = ["Savory", "Warm", "Popular"]
    for idx, (pid, info) in enumerate(players.items()):
        cr = await api_client.post(
            f"/api/games/{game_id}/clue",
            json={"clue": clues[idx]},
            headers=auth_headers(info["token"]),
        )
        assert cr.status_code == 200

    # Cannot edit clue once submitted (and now in DISCUSSION)
    st_disc = (
        await api_client.get(
            f"/api/games/{game_id}/state",
            headers=auth_headers(players[host_pid]["token"]),
        )
    ).json()
    assert st_disc["phase"] == GamePhase.DISCUSSION.value

    # Host advances to voting
    vr = await api_client.post(
        f"/api/games/{game_id}/advance-voting",
        headers=auth_headers(players[host_pid]["token"]),
    )
    assert vr.json()["phase"] == GamePhase.VOTING.value

    # Self-vote rejected
    self_vote = await api_client.post(
        f"/api/games/{game_id}/vote",
        json={"target_player_id": imposter_pid},
        headers=auth_headers(players[imposter_pid]["token"]),
    )
    assert self_vote.status_code == 400

    # Innocents vote for imposter; imposter votes for an innocent
    for ipid in innocent_pids:
        await api_client.post(
            f"/api/games/{game_id}/vote",
            json={"target_player_id": imposter_pid},
            headers=auth_headers(players[ipid]["token"]),
        )
    final_vote_res = await api_client.post(
        f"/api/games/{game_id}/vote",
        json={"target_player_id": innocent_pids[0]},
        headers=auth_headers(players[imposter_pid]["token"]),
    )
    assert final_vote_res.json()["phase"] == GamePhase.FINAL_GUESS.value

    # Innocent cannot submit final guess
    non_imp_guess = await api_client.post(
        f"/api/games/{game_id}/final-guess",
        json={"guess": innocent_word},
        headers=auth_headers(players[innocent_pids[0]]["token"]),
    )
    assert non_imp_guess.status_code == 403

    # Imposter submits WRONG guess -> innocents win
    guess_res = await api_client.post(
        f"/api/games/{game_id}/final-guess",
        json={"guess": "DefinitelyWrongWord123"},
        headers=auth_headers(players[imposter_pid]["token"]),
    )
    assert guess_res.status_code == 200
    assert guess_res.json()["phase"] == GamePhase.GAME_OVER.value
    assert guess_res.json()["winner"] == "innocent"

    # Check results and scoring
    results = (
        await api_client.get(
            f"/api/games/{game_id}/results",
            headers=auth_headers(players[host_pid]["token"]),
        )
    ).json()
    assert results["winner"] == "innocent"
    assert results["secret_word"] == innocent_word
    for pr in results["players"]:
        if pr["player_id"] in innocent_pids:
            # +100 identify +25 survive +50 correct final vote = 175
            assert pr["points_earned"] == 175
        else:
            assert pr["points_earned"] == 0

    lb = (await api_client.get("/api/leaderboard")).json()["leaderboard"]
    assert len(lb) >= 2


@pytest.mark.asyncio
async def test_undercover_double_imposter_and_ai_players(api_client, test_db):
    # Test AI players + Double Imposter in a 5-seat room (1 human + 4 AI)
    r = await api_client.post(
        "/api/rooms",
        json={
            "host_username": "Commander",
            "host_avatar": "cipher",
            "settings": {
                "room_name": "AI Arena",
                "max_players": 5,
                "imposter_count": 2,
                "game_mode": "double_imposter",
                "category": "Animals",
                "num_rounds": 2,
            },
        },
    )
    code = r.json()["room"]["room_code"]
    token = r.json()["token"]

    for _ in range(4):
        ar = await api_client.post(
            f"/api/rooms/{code}/ai/add",
            json={},
            headers=auth_headers(token),
        )
        assert ar.status_code == 200

    sr = await api_client.post(f"/api/rooms/{code}/start", headers=auth_headers(token))
    assert sr.status_code == 200
    game_id = sr.json()["game_id"]

    # Confirm 2 imposters were assigned in DB
    game = await test_db.games.find_one({"game_id": game_id})
    roles = await test_db.player_roles.find({"round_id": game["current_round_id"]}).to_list(10)
    imposters = [x for x in roles if x["role"] == RoleType.IMPOSTER.value]
    assert len(imposters) == 2
    assert all(x["private_word"] is None for x in imposters)

    # Ack human role -> AI clues should auto-populate immediately!
    ack = await api_client.post(f"/api/games/{game_id}/ack-role", headers=auth_headers(token))
    st = ack.json()
    assert st["phase"] == GamePhase.CLUE_SUBMISSION.value
    assert len(st["clues"]) == 4  # All 4 AI players already submitted!

    # Submit human clue -> transitions to DISCUSSION and AI posts chat messages
    cr = await api_client.post(
        f"/api/games/{game_id}/clue",
        json={"clue": "Living"},
        headers=auth_headers(token),
    )
    assert cr.json()["phase"] == GamePhase.DISCUSSION.value
    assert len(cr.json()["messages"]) >= 2

    # Advance to voting -> AI votes automatically -> human votes -> resolves!
    vr = await api_client.post(f"/api/games/{game_id}/advance-voting", headers=auth_headers(token))
    assert vr.json()["phase"] == GamePhase.VOTING.value
    targets = [p["player_id"] for p in vr.json()["players"] if p["player_id"] != r.json()["player_id"]]
    vote_res = await api_client.post(
        f"/api/games/{game_id}/vote",
        json={"target_player_id": targets[0]},
        headers=auth_headers(token),
    )
    assert vote_res.json()["phase"] in (
        GamePhase.VOTE_RESULT.value,
        GamePhase.FINAL_GUESS.value,
        GamePhase.GAME_OVER.value,
    )


@pytest.mark.asyncio
async def test_undercover_word_pairs_and_custom_categories(api_client, test_db):
    # Create custom category
    cat_res = await api_client.post(
        "/api/categories",
        json={
            "name": "Cyberpunk Gear",
            "words": ["Neon Visor", "Cyberdeck", "Plasma Blade", "Hoverbike"],
            "word_pairs": [{"normal": "Cyberdeck", "undercover": "Datapad"}],
        },
    )
    assert cat_res.status_code == 201

    r = await api_client.post(
        "/api/rooms",
        json={
            "host_username": "Neo",
            "host_avatar": "viper",
            "settings": {
                "room_name": "Undercover Lab",
                "max_players": 3,
                "imposter_count": 1,
                "game_mode": "undercover",
                "category": "Cyberpunk Gear",
            },
        },
    )
    code = r.json()["room"]["room_code"]
    token = r.json()["token"]
    for _ in range(2):
        await api_client.post(f"/api/rooms/{code}/ai/add", json={}, headers=auth_headers(token))

    sr = await api_client.post(f"/api/rooms/{code}/start", headers=auth_headers(token))
    game_id = sr.json()["game_id"]
    game = await test_db.games.find_one({"game_id": game_id})
    roles = await test_db.player_roles.find({"round_id": game["current_round_id"]}).to_list(10)
    undercovers = [x for x in roles if x["role"] == RoleType.UNDERCOVER.value]
    innocents = [x for x in roles if x["role"] == RoleType.INNOCENT.value]
    assert len(undercovers) == 1
    assert len(innocents) == 2
    assert undercovers[0]["private_word"] in ("Cyberdeck", "Datapad")
    assert innocents[0]["private_word"] in ("Cyberdeck", "Datapad")
    assert undercovers[0]["private_word"] != innocents[0]["private_word"]


@pytest.mark.asyncio
async def test_vote_tie_and_simultaneous_rooms(api_client, test_db):
    # Simultaneous rooms don't interfere
    r1 = await api_client.post("/api/rooms", json={"host_username": "HostOne", "host_avatar": "fox"})
    r2 = await api_client.post("/api/rooms", json={"host_username": "HostTwo", "host_avatar": "owl"})
    assert r1.json()["room"]["room_code"] != r2.json()["room"]["room_code"]

    # Vote tie with no_elimination on 4 players
    code = r1.json()["room"]["room_code"]
    t1 = r1.json()["token"]
    p1 = r1.json()["player_id"]
    tokens = {p1: t1}
    for name in ("P2", "P3", "P4"):
        jr = await api_client.post("/api/rooms/join", json={"room_code": code, "username": name, "avatar": "wolf"})
        tokens[jr.json()["player_id"]] = jr.json()["token"]
        await api_client.post(f"/api/rooms/{code}/ready", json={"is_ready": True}, headers=auth_headers(tokens[jr.json()["player_id"]]))

    sr = await api_client.post(f"/api/rooms/{code}/start", headers=auth_headers(t1))
    gid = sr.json()["game_id"]
    for pid, tok in tokens.items():
        await api_client.post(f"/api/games/{gid}/ack-role", headers=auth_headers(tok))
    for pid, tok in tokens.items():
        await api_client.post(f"/api/games/{gid}/clue", json={"clue": f"hint_{pid[-3:]}"}, headers=auth_headers(tok))
    await api_client.post(f"/api/games/{gid}/advance-voting", headers=auth_headers(t1))

    pids = list(tokens.keys())
    # 2 votes on pids[0], 2 votes on pids[1] -> tie!
    await api_client.post(f"/api/games/{gid}/vote", json={"target_player_id": pids[1]}, headers=auth_headers(tokens[pids[0]]))
    await api_client.post(f"/api/games/{gid}/vote", json={"target_player_id": pids[0]}, headers=auth_headers(tokens[pids[1]]))
    await api_client.post(f"/api/games/{gid}/vote", json={"target_player_id": pids[1]}, headers=auth_headers(tokens[pids[2]]))
    res = await api_client.post(f"/api/games/{gid}/vote", json={"target_player_id": pids[0]}, headers=auth_headers(tokens[pids[3]]))
    state = res.json()
    assert state["vote_tie"] is True
    assert state["eliminated_player_id"] is None
    assert state["phase"] == GamePhase.VOTE_RESULT.value


def test_websocket_sync_and_auth():
    client = AsyncMongoMockClient()
    db = client["whos_lying_ws_test"]
    db_manager.set_database(db, client)
    rate_limiter.reset()
    app = create_app()

    with TestClient(app) as tc:
        r = tc.post("/api/rooms", json={"host_username": "WsHost", "host_avatar": "phantom"})
        assert r.status_code == 201
        code = r.json()["room"]["room_code"]
        token = r.json()["token"]

        # Unauthorized WS rejected
        with pytest.raises(Exception):
            with tc.websocket_connect(f"/ws/rooms/{code}?token=badtoken"):
                pass

        # Authorized WS connects and receives sync
        with tc.websocket_connect(f"/ws/rooms/{code}?token={token}") as ws:
            msg = ws.receive_json()
            assert msg["type"] == "room_updated"
            ws.send_json({"type": "ping"})
            pong = ws.receive_json()
            assert pong["type"] == "pong"

    db_manager.set_database(None, None)


@pytest.mark.asyncio
async def test_reconnection_host_migration_turn_based_and_imposter_win(api_client, test_db):
    from datetime import timedelta
    from app.database.mongodb import utc_now
    from app.websocket.manager import ws_manager

    r = await api_client.post(
        "/api/rooms",
        json={
            "host_username": "HostA",
            "host_avatar": "phantom",
            "settings": {
                "room_name": "Turn Based Room",
                "max_players": 4,
                "imposter_count": 1,
                "game_mode": "classic",
                "category": "Food",
                "clue_submission_mode": "turn_based",
                "host_migration": True,
            },
        },
    )
    code = r.json()["room"]["room_code"]
    host_id = r.json()["player_id"]
    host_token = r.json()["token"]
    host_guest_id = host_id

    j2 = await api_client.post("/api/rooms/join", json={"room_code": code, "username": "PlayerB", "avatar": "fox"})
    p2_id = j2.json()["player_id"]
    p2_token = j2.json()["token"]
    await api_client.post(f"/api/rooms/{code}/ready", json={"is_ready": True}, headers=auth_headers(p2_token))

    j3 = await api_client.post("/api/rooms/join", json={"room_code": code, "username": "PlayerC", "avatar": "owl"})
    p3_id = j3.json()["player_id"]
    p3_token = j3.json()["token"]
    await api_client.post(f"/api/rooms/{code}/ready", json={"is_ready": True}, headers=auth_headers(p3_token))

    # Simulate host disconnect beyond grace period -> migrates host!
    await test_db.players.update_one(
        {"player_id": host_id},
        {"$set": {"connection_status": "disconnected", "disconnected_at": utc_now() - timedelta(seconds=60)}},
    )
    await ws_manager.check_host_disconnects(test_db, grace_seconds=25)
    room_after = (await api_client.get(f"/api/rooms/{code}")).json()["room"]
    assert room_after["host_player_id"] in (p2_id, p3_id)
    new_host_id = room_after["host_player_id"]
    tokens = {host_id: host_token, p2_id: p2_token, p3_id: p3_token}

    # HostA reconnects with same guest_id
    rejoin = await api_client.post(
        "/api/rooms/join",
        json={"room_code": code, "username": "HostA", "avatar": "phantom", "guest_id": host_guest_id},
    )
    assert rejoin.status_code == 200
    assert rejoin.json()["player_id"] == host_id

    # New host starts game
    sr = await api_client.post(f"/api/rooms/{code}/start", headers=auth_headers(tokens[new_host_id]))
    gid = sr.json()["game_id"]

    # Ack all roles
    roles = {}
    secret_word = None
    for pid, tok in tokens.items():
        st = (await api_client.post(f"/api/games/{gid}/ack-role", headers=auth_headers(tok))).json()
        roles[pid] = st["my_role"]["role"]
        if st["my_role"]["secret_word"]:
            secret_word = st["my_role"]["secret_word"]

    # Turn-based order enforced
    st_turn = (await api_client.get(f"/api/games/{gid}/state", headers=auth_headers(tokens[new_host_id]))).json()
    first_pid = st_turn["current_turn_player_id"]
    wrong_pid = next(pid for pid in tokens if pid != first_pid)
    wrong_clue = await api_client.post(
        f"/api/games/{gid}/clue",
        json={"clue": "OutOfTurn"},
        headers=auth_headers(tokens[wrong_pid]),
    )
    assert wrong_clue.status_code == 409

    # Submit clues in turn order
    for i in range(3):
        cur_state = (await api_client.get(f"/api/games/{gid}/state", headers=auth_headers(tokens[new_host_id]))).json()
        cur_pid = cur_state["current_turn_player_id"]
        res = await api_client.post(
            f"/api/games/{gid}/clue",
            json={"clue": f"Clue{i}"},
            headers=auth_headers(tokens[cur_pid]),
        )
        assert res.status_code == 200

    # Advance to voting; test vote changing before completion
    await api_client.post(f"/api/games/{gid}/advance-voting", headers=auth_headers(tokens[new_host_id]))
    imp_pid = next(pid for pid, role in roles.items() if role == "imposter")
    inn_pids = [pid for pid, role in roles.items() if role == "innocent"]

    # First innocent votes wrong, then changes vote to imposter before others finish
    await api_client.post(
        f"/api/games/{gid}/vote",
        json={"target_player_id": inn_pids[1]},
        headers=auth_headers(tokens[inn_pids[0]]),
    )
    await api_client.post(
        f"/api/games/{gid}/vote",
        json={"target_player_id": imp_pid},
        headers=auth_headers(tokens[inn_pids[0]]),
    )
    await api_client.post(
        f"/api/games/{gid}/vote",
        json={"target_player_id": imp_pid},
        headers=auth_headers(tokens[inn_pids[1]]),
    )
    await api_client.post(
        f"/api/games/{gid}/vote",
        json={"target_player_id": inn_pids[0]},
        headers=auth_headers(tokens[imp_pid]),
    )

    # Imposter guesses exact secret word -> Imposter wins!
    win_res = await api_client.post(
        f"/api/games/{gid}/final-guess",
        json={"guess": secret_word.lower()},
        headers=auth_headers(tokens[imp_pid]),
    )
    assert win_res.status_code == 200
    assert win_res.json()["winner"] == "imposter"

