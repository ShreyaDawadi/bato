"""Bato AI service entry point.

Run from ai-service/:
    uvicorn app.main:app --reload --port 8000

In later phases this service hosts NLP parsing, location matching,
recommendation scoring and travel-time prediction. It never talks to the
browser directly and never decides transportation facts: PostgreSQL
(through Express) remains the source of truth.
"""
from fastapi import FastAPI

from app.api.health import router as health_router
from app.core.config import get_settings

settings = get_settings()

app = FastAPI(
    title="Bato AI Service",
    version=settings.version,
    # Interactive API docs only outside production.
    docs_url=None if settings.app_env == "production" else "/docs",
    redoc_url=None,
)
app.include_router(health_router)
