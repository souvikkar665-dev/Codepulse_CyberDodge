"""Settings, read from environment variables and an optional .env file."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse

PROJECT_ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIR = PROJECT_ROOT / "frontend"

MAX_REQUEST_CHARS = 8000
MAX_BODY_BYTES = 600_000


def load_env_file(path: Path = PROJECT_ROOT / ".env") -> None:
    """Minimal .env reader. Real environment variables take priority."""
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8-sig").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        value = value.strip().strip('"').strip("'")
        os.environ.setdefault(key.strip(), value)


def _int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except ValueError:
        return default


@dataclass(frozen=True)
class Settings:
    llm_api_key: str
    llm_base_url: str
    llm_model: str
    llm_timeout: int
    allowed_origins: tuple[str, ...]
    rate_limit_per_minute: int

    @property
    def ai_enabled(self) -> bool:
        return bool(self.llm_api_key and self.llm_base_url and self.llm_model)

    @property
    def ai_host(self) -> str:
        return urlparse(self.llm_base_url).netloc if self.ai_enabled else ""


def get_settings() -> Settings:
    origins = os.environ.get("ALLOWED_ORIGINS", "")
    return Settings(
        llm_api_key=os.environ.get("LLM_API_KEY", "").strip(),
        llm_base_url=os.environ.get("LLM_BASE_URL", "").strip().rstrip("/"),
        llm_model=os.environ.get("LLM_MODEL", "").strip(),
        llm_timeout=_int("LLM_TIMEOUT", 45),
        allowed_origins=tuple(o.strip().rstrip("/") for o in origins.split(",") if o.strip()),
        rate_limit_per_minute=_int("RATE_LIMIT_PER_MINUTE", 120),
    )
