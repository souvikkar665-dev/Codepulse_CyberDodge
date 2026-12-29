"""FastAPI application: input validation, orchestration and static frontend."""

from __future__ import annotations

import logging
import time
from collections import defaultdict, deque

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import __version__, accounts, analysis, llm, outputs
from .config import FRONTEND_DIR, MAX_BODY_BYTES, MAX_REQUEST_CHARS, get_settings, load_env_file
from .schemas import (Analysis, AnalyzeRequest, BriefRequest, BriefResponse, CopilotRequest,
                      CopilotResponse, ReviewRequest)

log = logging.getLogger("briefready")


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=500)


class BodyLimit:
    """Reject oversized bodies, including chunked ones without Content-Length."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST":
            return await self.app(scope, receive, send)
        body = b""
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            body += message.get("body", b"")
            if len(body) > MAX_BODY_BYTES:
                return await JSONResponse({"detail": "The request is too large."}, status_code=413)(scope, receive, send)
            if not message.get("more_body"):
                break
        sent = False

        async def replay():
            nonlocal sent
            if not sent:
                sent = True
                return {"type": "http.request", "body": body, "more_body": False}
            return await receive()

        await self.app(scope, replay, send)


def create_app() -> FastAPI:
    load_env_file()
    settings = get_settings()
    app = FastAPI(title="BriefReady", version=__version__, redoc_url=None)
    hits: dict[str, deque] = defaultdict(deque)

    @app.middleware("http")
    async def guard(request: Request, call_next):
        if request.method == "POST":
            if len(hits) > 5000:
                hits.clear()
            now = time.monotonic()
            queue = hits[request.client.host if request.client else "unknown"]
            while queue and now - queue[0] > 60:
                queue.popleft()
            if len(queue) >= settings.rate_limit_per_minute:
                return JSONResponse({"detail": "Too many requests. Wait a minute and try again."}, status_code=429)
            queue.append(now)
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Frame-Options"] = "DENY"
        if not request.url.path.startswith(("/docs", "/openapi")):
            response.headers["Content-Security-Policy"] = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"
        response.headers["Cache-Control"] = "no-store" if request.url.path.startswith("/api/") else "no-cache"
        return response

    app.add_middleware(BodyLimit)
    if settings.allowed_origins:
        app.add_middleware(CORSMiddleware, allow_origins=list(settings.allowed_origins),
                           allow_methods=["GET", "POST"], allow_headers=["Content-Type"])

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, exc: RequestValidationError):
        # Return a readable message without echoing the client's text back.
        parts = []
        for error in exc.errors()[:3]:
            where = ".".join(str(x) for x in error.get("loc", [])[1:]) or "request"
            message = str(error.get("msg", "invalid")).removeprefix("Value error, ")
            if error.get("type") == "string_too_long" and where == "text":
                message = f"The request is longer than {MAX_REQUEST_CHARS} characters."
            parts.append(f"{where}: {message}")
        return JSONResponse({"detail": " ".join(parts)}, status_code=422)

    @app.get("/api/health")
    def health():
        return {"status": "ok", "version": __version__, "ai_enabled": settings.ai_enabled,
                "ai_host": settings.ai_host, "max_chars": MAX_REQUEST_CHARS}

    @app.post("/api/analyze", response_model=Analysis)
    def analyze(body: AnalyzeRequest):
        ai, notice = None, ""
        if body.use_ai and settings.ai_enabled:
            try:
                ai = llm.extract(settings, body.text)
            except llm.AIError as exc:
                notice = f"{exc} Rule-based analysis was used instead."
        return analysis.analyse(body.text, ai, notice)

    @app.post("/api/review", response_model=Analysis)
    def review(body: ReviewRequest):
        return analysis.review(body.text, body.items, body.ai_issues)

    @app.post("/api/brief", response_model=BriefResponse)
    def brief(body: BriefRequest):
        checked = analysis.review(body.text, body.items, body.ai_issues)
        return outputs.build_brief(body.title, body.text, checked)

    @app.post("/api/copilot", response_model=CopilotResponse)
    def ask(body: CopilotRequest):
        checked = analysis.review(body.text, body.items, body.ai_issues)
        return outputs.copilot(settings, body.text, checked, body.question, body.use_ai)

    @app.post("/api/chat")
    def chat(body: ChatRequest):
        if not settings.ai_enabled:
            return JSONResponse({"detail": "AI is not configured."}, status_code=503)
        try:
            return {"ok": True, "answer": llm.guide(settings, body.question)}
        except llm.AIError as exc:
            return JSONResponse({"detail": str(exc)}, status_code=503)

    @app.post("/api/account")
    def account(body: accounts.AccountRequest):
        return accounts.account(body)

    @app.post("/api/contact")
    def contact(body: accounts.ContactRequest):
        return accounts.contact(body)

    if FRONTEND_DIR.is_dir():
        app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
    return app


app = create_app()
