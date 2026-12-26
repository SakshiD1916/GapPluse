"""GapPulse FastAPI modular monolith entrypoint."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.api import opportunities, problems, workspace
from app.config import get_settings
from app.database.seed_data import seed_categories
from app.database.session import Base, SessionLocal, engine
from app.services.discovery_service import run_discovery_job

logger = logging.getLogger("gappulse")
settings = get_settings()
scheduler = None


async def _scheduled_discovery_task() -> None:
    db = SessionLocal()
    try:
        await run_discovery_job(db, category_slug=None, trigger_type="scheduled", max_queries=2)
    except Exception:
        logger.exception("Scheduled discovery job failed")
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global scheduler
    # Create SQLite tables automatically and seed ONLY the 6 category definitions
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_categories(db)
    finally:
        db.close()

    # Scheduled/automatic live discovery is intentionally disabled for now
    # (DISCOVERY_ENABLED=false by default) so it never runs automatically during testing.
    # if settings.discovery_enabled and settings.has_you_api_key:
    #     from apscheduler.schedulers.asyncio import AsyncIOScheduler
    #     scheduler = AsyncIOScheduler()
    #     scheduler.add_job(_scheduled_discovery_task, "interval", hours=settings.discovery_interval_hours, id="gappulse_discovery", replace_existing=True, max_instances=1)
    #     scheduler.start()
    logger.info("Automatic scheduled discovery is disabled (DISCOVERY_ENABLED=%s)", settings.discovery_enabled)

    yield

    if scheduler is not None and scheduler.running:
        scheduler.shutdown(wait=False)


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="AI-powered real-time problem discovery and market gap intelligence API.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(SQLAlchemyError)
async def sqlalchemy_exception_handler(_request: Request, exc: SQLAlchemyError):
    logger.exception("Database error occurred: %s", type(exc).__name__)
    return JSONResponse(
        status_code=503,
        content={
            "detail": "Database connection failure. Unable to reach Supabase PostgreSQL.",
            "error_code": "database_unavailable",
        },
    )


@app.get("/health", tags=["Health"])
def health_check():
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "you_api_configured": settings.has_you_api_key,
        "supabase_configured": settings.has_supabase,
        "database_type": "postgresql" if settings.is_postgres else "sqlite",
        "demo_mode": settings.demo_mode,
    }


app.include_router(opportunities.router, prefix="/api/v1")
app.include_router(problems.router, prefix="/api/v1")
app.include_router(workspace.router, prefix="/api/v1")
