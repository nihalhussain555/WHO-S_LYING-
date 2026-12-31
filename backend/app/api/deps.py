from fastapi import Header, HTTPException, status
from app.core.security import verify_player_token


def get_current_player(authorization: str = Header(default="")) -> dict:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Bearer authorization token.",
        )
    token = authorization.split(" ", 1)[1].strip()
    return verify_player_token(token)
