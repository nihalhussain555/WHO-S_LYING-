import hashlib
import hmac
import re
import secrets
import time
from typing import Optional
import jwt
from fastapi import HTTPException, status
from app.core.config import get_settings

# Unambiguous uppercase alphanumeric alphabet (excludes 0, O, 1, I)
ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
_rng = secrets.SystemRandom()


def generate_room_code(length: int = 6) -> str:
    return "".join(_rng.choice(ROOM_CODE_ALPHABET) for _ in range(length))


def generate_id(prefix: str = "") -> str:
    token = secrets.token_hex(12)
    return f"{prefix}_{token}" if prefix else token


def sanitize_text(value: str, max_length: int = 200) -> str:
    cleaned = re.sub(r"[\x00-\x1f\x7f]", "", value or "").strip()
    return cleaned[:max_length]


def create_player_token(player_id: str, room_id: str = "") -> str:
    settings = get_settings()
    payload = {
        "sub": player_id,
        "room_id": room_id,
        "iat": int(time.time()),
        "jti": secrets.token_hex(8),
    }
    return jwt.encode(payload, settings.secret_key, algorithm="HS256")


def verify_player_token(token: str, expected_room_id: Optional[str] = None) -> dict:
    settings = get_settings()
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing player session token",
        )
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired player session token",
        )
    if expected_room_id and payload.get("room_id") != expected_room_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Token does not authorize access to this room",
        )
    return payload


def verify_ws_token(token: str, expected_room_id: str) -> Optional[dict]:
    settings = get_settings()
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None
    if payload.get("room_id") != expected_room_id:
        return None
    return payload


def hash_room_secret(room_code: str) -> str:
    settings = get_settings()
    return hmac.new(
        settings.secret_key.encode("utf-8"),
        room_code.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
