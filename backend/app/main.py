import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api import routes_games, routes_meta, routes_rooms, routes_ws
from app.core.config import get_settings
from app.database.mongodb import db_manager, get_db
from app.services.category_service import seed_builtin_categories
from app.services.game_service import process_expired_phases
from app.websocket.manager import ws_manager


async def _background_tick_loop() -> None:
    settings = get_settings()
    while True:
        try:
            db = await get_db()
            await process_expired_phases(db)
            await ws_manager.poll_cross_worker_events(db)
            await ws_manager.check_host_disconnects(
                db, settings.host_disconnect_grace_seconds
            )
        except asyncio.CancelledError:
            break
        except Exception:
            pass
        await asyncio.sleep(1.0)


@asynccontextmanager
async def lifespan(app: FastAPI):
    db = await db_manager.connect()
    await seed_builtin_categories(db)
    tick_task = asyncio.create_task(_background_tick_loop())
    try:
        yield
    finally:
        tick_task.cancel()
        try:
            await tick_task
        except asyncio.CancelledError:
            pass
        await db_manager.close()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(routes_meta.router)
    app.include_router(routes_rooms.router)
    app.include_router(routes_games.router)
    app.include_router(routes_ws.router)
    return app


app = create_app()
