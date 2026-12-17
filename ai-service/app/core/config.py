"""Settings for the AI service, read from environment variables (or .env).

pydantic-settings validates types for us, so a missing INTERNAL_API_KEY
stops the service at startup rather than causing confusing errors later.
"""
from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: Literal["development", "test", "production"] = "development"
    internal_api_key: str = Field(min_length=16)
    version: str = "0.1.0"


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
