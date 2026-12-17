"""Health endpoints.

GET /health          -> public liveness check (used by Render and Docker)
GET /api/v1/ping     -> protected check that proves the shared key works
"""
from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.core.security import require_internal_key

router = APIRouter()


@router.get("/health")
def health(settings: Settings = Depends(get_settings)) -> dict[str, str]:
    return {"status": "ok", "service": "bato-ai-service", "version": settings.version}


@router.get("/api/v1/ping", dependencies=[Depends(require_internal_key)])
def ping() -> dict[str, str]:
    return {"status": "ok", "message": "internal key accepted"}
