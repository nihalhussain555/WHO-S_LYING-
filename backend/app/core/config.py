from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "WHO'S LYING? API"
    environment: str = "development"
    mongodb_url: str = "mongodb://localhost:27017"
    database_name: str = "whos_lying"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    ai_provider: str = "fallback"  # fallback | openai | gemini | groq
    ai_api_key: str = ""
    ai_model: str = ""
    secret_key: str = "dev-secret-change-me-in-production-whos-lying"
    host_disconnect_grace_seconds: int = 25
    rate_limit_requests: int = 180
    rate_limit_window_seconds: int = 60
    room_ttl_hours: int = 24

    @property
    def cors_origins_list(self) -> List[str]:
        origins = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        return origins or ["*"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
