import time
from collections import defaultdict, deque
from fastapi import HTTPException, Request, status
from app.core.config import get_settings


class SlidingWindowRateLimiter:
    """Thread/async-safe single-process sliding window rate limiter."""

    def __init__(self) -> None:
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str, limit: int | None = None, window_seconds: int | None = None) -> None:
        settings = get_settings()
        max_req = limit or settings.rate_limit_requests
        window = window_seconds or settings.rate_limit_window_seconds
        now = time.monotonic()
        bucket = self._buckets[key]
        while bucket and now - bucket[0] > window:
            bucket.popleft()
        if len(bucket) >= max_req:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Please slow down.",
            )
        bucket.append(now)

    def reset(self) -> None:
        self._buckets.clear()


rate_limiter = SlidingWindowRateLimiter()


def client_rate_limit(request: Request, scope: str = "global", limit: int | None = None) -> None:
    ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"{scope}:{ip}", limit=limit)
