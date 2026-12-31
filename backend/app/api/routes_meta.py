from fastapi import APIRouter, Depends, Request, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from app.core.rate_limit import client_rate_limit
from app.database.mongodb import get_db, utc_now
from app.schemas.api import CreateCategoryRequest, GuestProfileRequest
from app.services import category_service, room_service, scoring_service

router = APIRouter(prefix="/api", tags=["meta"])


@router.get("/health")
async def health_check(db: AsyncIOMotorDatabase = Depends(get_db)):
    try:
        await db.command("ping")
        db_ok = True
    except Exception:
        db_ok = False
    return {"status": "ok" if db_ok else "degraded", "database": db_ok, "time": utc_now().isoformat()}


@router.post("/users/guest")
async def upsert_guest(
    payload: GuestProfileRequest,
    request: Request,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    client_rate_limit(request, "guest")
    user = await room_service.upsert_guest_user(
        db, payload.guest_id, payload.username, payload.avatar
    )
    return {"user": user}


@router.get("/users/guest/{guest_id}")
async def get_guest(
    guest_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    user = await db.users.find_one({"guest_id": guest_id}, {"_id": 0})
    return {"user": user}


@router.get("/categories")
async def get_categories(db: AsyncIOMotorDatabase = Depends(get_db)):
    categories = await category_service.list_categories(db)
    return {"categories": categories}


@router.post("/categories", status_code=status.HTTP_201_CREATED)
async def create_category(
    payload: CreateCategoryRequest,
    request: Request,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    client_rate_limit(request, "create_category", limit=20)
    cat = await category_service.create_custom_category(
        db,
        payload.name,
        payload.words,
        [p.model_dump() for p in payload.word_pairs],
    )
    return {"category": cat}


@router.get("/leaderboard")
async def get_leaderboard(db: AsyncIOMotorDatabase = Depends(get_db)):
    entries = await scoring_service.get_leaderboard(db)
    return {"leaderboard": entries}
