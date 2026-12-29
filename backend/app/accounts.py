"""Name-ID accounts and contact messages, stored in SQLite (data/briefready.db)."""

from __future__ import annotations

import os
import re
import secrets
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

from .config import PROJECT_ROOT

EMAIL = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"


class AccountRequest(BaseModel):
    name: str = Field(pattern=r"^[A-Za-z0-9._-]{3,24}$")
    mode: Literal["enter", "register"]
    email: str = Field("", max_length=120)
    agreed: bool = False
    updates: bool | None = None


class ContactRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(pattern=EMAIL, max_length=120)
    reason: str = Field("", max_length=80)
    message: str = Field(min_length=1, max_length=4000)


def connect() -> sqlite3.Connection:
    path = Path(os.getenv("BRIEFREADY_DB") or PROJECT_ROOT / "data" / "briefready.db")
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path)
    db.executescript(
        "CREATE TABLE IF NOT EXISTS accounts(key TEXT PRIMARY KEY, name TEXT, email TEXT, updates INTEGER, agreed_at TEXT);"
        "CREATE TABLE IF NOT EXISTS messages(ref TEXT PRIMARY KEY, name TEXT, email TEXT, reason TEXT, body TEXT, created_at TEXT);")
    return db


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def account(req: AccountRequest) -> dict:
    key = req.name.lower()
    with closing(connect()) as db, db:
        row = db.execute("SELECT name, updates FROM accounts WHERE key=?", (key,)).fetchone()
        if row:
            if req.mode == "register":
                return {"ok": False, "error": "taken"}
            updates = bool(row[1]) if req.updates is None else req.updates
            db.execute("UPDATE accounts SET updates=? WHERE key=?", (updates, key))
            return {"ok": True, "name": row[0], "updates": updates}
        if not (req.agreed and re.match(EMAIL, req.email)):
            return {"ok": False, "error": "unknown" if req.mode == "enter" else "consent"}
        db.execute("INSERT INTO accounts VALUES (?,?,?,?,?)", (key, req.name, req.email, bool(req.updates), now()))
    return {"ok": True, "name": req.name, "updates": bool(req.updates)}


def contact(req: ContactRequest) -> dict:
    ref = "SYN-" + secrets.token_hex(3).upper()
    with closing(connect()) as db, db:
        db.execute("INSERT INTO messages VALUES (?,?,?,?,?,?)",
                   (ref, req.name, req.email, req.reason, req.message, now()))
    return {"ok": True, "ref": ref}
