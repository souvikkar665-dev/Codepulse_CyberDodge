"""Password-protected name-ID accounts and contact messages, stored in SQLite (data/briefready.db)."""

from __future__ import annotations

import hashlib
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
MIN_PASSWORD_LEN = 6
HASH_ITERATIONS = 200_000


class AccountRequest(BaseModel):
    name: str = Field(pattern=r"^[A-Za-z0-9._-]{3,24}$")
    display_name: str = Field("", max_length=80)
    mode: Literal["enter", "register"]
    password: str = Field("", max_length=128)
    setup_password: bool = False
    email: str = Field("", max_length=120)
    agreed: bool = False
    updates: bool | None = None


class ContactRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(pattern=EMAIL, max_length=120)
    reason: str = Field("", max_length=80)
    message: str = Field(min_length=1, max_length=4000)


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), bytes.fromhex(salt), HASH_ITERATIONS
    ).hex()
    return f"pbkdf2_sha256${HASH_ITERATIONS}${salt}${digest}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, iterations, salt, expected = stored.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        actual = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), bytes.fromhex(salt), int(iterations)
        ).hex()
        return secrets.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def connect() -> sqlite3.Connection:
    path = Path(os.getenv("BRIEFREADY_DB") or PROJECT_ROOT / "data" / "briefready.db")
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path)
    db.executescript(
        "CREATE TABLE IF NOT EXISTS accounts(key TEXT PRIMARY KEY, name TEXT, email TEXT, updates INTEGER, agreed_at TEXT, password_hash TEXT DEFAULT '', display_name TEXT DEFAULT '');"
        "CREATE TABLE IF NOT EXISTS messages(ref TEXT PRIMARY KEY, name TEXT, email TEXT, reason TEXT, body TEXT, created_at TEXT);")
    cols = {row[1] for row in db.execute("PRAGMA table_info(accounts)").fetchall()}
    if "password_hash" not in cols:
        db.execute("ALTER TABLE accounts ADD COLUMN password_hash TEXT DEFAULT ''")
    if "display_name" not in cols:
        db.execute("ALTER TABLE accounts ADD COLUMN display_name TEXT DEFAULT ''")
    return db


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def account(req: AccountRequest) -> dict:
    key = req.name.lower()
    clean_display = " ".join(req.display_name.split())[:80]
    with closing(connect()) as db, db:
        row = db.execute(
            "SELECT name, updates, password_hash, display_name FROM accounts WHERE key=?", (key,)
        ).fetchone()
        if row:
            if req.mode == "register":
                return {"ok": False, "error": "taken"}
            stored_hash = row[2] or ""
            saved_display = clean_display or (row[3] or "")
            if not stored_hash:
                # Existing account created before passwords existed: require setting a password once.
                if not req.setup_password:
                    return {"ok": False, "error": "password_setup"}
                if len(req.password) < MIN_PASSWORD_LEN:
                    return {"ok": False, "error": "password_weak"}
                stored_hash = hash_password(req.password)
                updates = bool(row[1]) if req.updates is None else req.updates
                db.execute(
                    "UPDATE accounts SET password_hash=?, updates=?, display_name=? WHERE key=?",
                    (stored_hash, updates, saved_display, key),
                )
                return {"ok": True, "name": row[0], "display_name": saved_display, "updates": updates}
            if not req.password or not verify_password(req.password, stored_hash):
                return {"ok": False, "error": "invalid_credentials"}
            updates = bool(row[1]) if req.updates is None else req.updates
            db.execute("UPDATE accounts SET updates=?, display_name=? WHERE key=?", (updates, saved_display, key))
            return {"ok": True, "name": row[0], "display_name": saved_display, "updates": updates}
        if req.mode == "enter":
            return {"ok": False, "error": "unknown"}
        if not (req.agreed and re.match(EMAIL, req.email)):
            return {"ok": False, "error": "consent"}
        if len(req.password) < MIN_PASSWORD_LEN:
            return {"ok": False, "error": "password_weak"}
        db.execute(
            "INSERT INTO accounts(key, name, email, updates, agreed_at, password_hash, display_name) VALUES (?,?,?,?,?,?,?)",
            (key, req.name, req.email, bool(req.updates), now(), hash_password(req.password), clean_display),
        )
    return {"ok": True, "name": req.name, "display_name": clean_display, "updates": bool(req.updates)}


def contact(req: ContactRequest) -> dict:
    ref = "SYN-" + secrets.token_hex(3).upper()
    with closing(connect()) as db, db:
        db.execute("INSERT INTO messages VALUES (?,?,?,?,?,?)",
                   (ref, req.name, req.email, req.reason, req.message, now()))
    return {"ok": True, "ref": ref}
