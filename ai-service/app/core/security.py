"""Protects internal endpoints.

Only the Express backend may call this service. It proves who it is by
sending a shared secret in the X-Internal-Api-Key header. Browsers never
see this key — it lives only in server-side environment variables.
"""
import secrets

from fastapi import Depends, Header, HTTPException, status

from app.core.config import Settings, get_settings


def require_internal_key(
    x_internal_api_key: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
) -> None:
    # compare_digest takes the same time whether the first or last character
    # differs, so attackers cannot guess the key one character at a time.
    if x_internal_api_key is None or not secrets.compare_digest(
        x_internal_api_key, settings.internal_api_key
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid internal API key",
        )
