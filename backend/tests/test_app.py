import json
import random

import httpx
import pytest
from fastapi.testclient import TestClient

from app import llm, outputs, verifier
from app.analysis import analyse, review
from app.config import Settings
from app.main import create_app

VAGUE = "Build a modern website quickly."
SETTINGS = Settings("test-key", "http://ai.test/v1", "test-model", 5, (), 1000)


@pytest.fixture(autouse=True)
def no_real_ai(monkeypatch):
    for name in ("LLM_API_KEY", "LLM_BASE_URL", "LLM_MODEL"):
        monkeypatch.setenv(name, "")
    monkeypatch.setenv("RATE_LIMIT_PER_MINUTE", "1000")


@pytest.fixture
def client():
    return TestClient(create_app())


def by_field(result, field):
    return [i for i in result.items if i.field == field]


def ai_reply(payload):
    def handler(request):
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(payload)}}]})
    return httpx.MockTransport(handler)


def check_invariants(text, result):
    for item in result.items:
        if item.status == "missing":
            assert item.evidence is None
        else:
            assert item.evidence is not None
            assert text[item.evidence.start : item.evidence.end] == item.evidence.text


def test_proposal_example():
    result = analyse(VAGUE)
    status = {i.field: i.status for i in result.items}
    assert status["design"] == status["deadline"] == "unclear"
    for field in ("feature", "page_count", "content_ownership", "hosting", "acceptance"):
        assert status[field] == "missing"
    check_invariants(VAGUE, result)


def test_quote_must_exist_and_respect_words():
    text = "We need an app.\nPlease add a \u201cContact\u201d form."
    assert verifier.locate_quote(text, 'a "contact" form').text == "a \u201cContact\u201d form"
    assert verifier.locate_quote(text, "payment gateway") is None
    assert verifier.locate_quote("I am happy", "app") is None


def test_ai_claims_must_pass_the_evidence_gate():
    ai = llm.extract(SETTINGS, VAGUE, ai_reply({"candidates": [
        {"field": "feature", "requirement": "Online payments", "source_quote": "accept payments"},
        {"field": "page_count", "requirement": "5 pages", "source_quote": "website"},
        {"field": "hosting", "requirement": "Client pays for cloud servers", "source_quote": "website"},
        {"field": "deadline", "requirement": "Delivery", "source_quote": "quickly", "clarity": "clear"},
        {"field": "nonsense"},
    ], "conflicts": []}))
    result = analyse(VAGUE, ai)
    assert sum(i.type == "unsupported" for i in result.issues) == 2  # invented quote and number
    assert not any("payments" in i.requirement for i in result.items)
    assert by_field(result, "hosting")[0].status == "unclear"  # real quote, unrelated claim
    assert all(i.status == "unclear" for i in by_field(result, "deadline"))
    assert "malformed" in result.notice
    check_invariants(VAGUE, result)


def test_ai_errors_never_leak_the_key():
    transport = httpx.MockTransport(lambda request: httpx.Response(401, text="bad test-key"))
    with pytest.raises(llm.AIError) as error:
        llm.extract(SETTINGS, VAGUE, transport)
    assert "test-key" not in str(error.value)


def test_negation_hedge_and_conflicts():
    text = ("We need a website with 5 pages. No online payments. Maybe a blog. "
            "Actually make it 8 pages. Launch by 10 March. It must be live by 2 April.")
    result = analyse(text)
    features = {i.requirement: i for i in by_field(result, "feature")}
    assert features["Excluded: Online payments"].excluded
    assert features["Blog"].status == "unclear"
    conflicts = [i.message for i in result.issues if i.type == "conflict"]
    assert any("5 and 8" in m for m in conflicts)
    assert any("delivery dates" in m for m in conflicts)


def test_client_cannot_forge_confirmed():
    result = analyse(VAGUE)
    items = [i.model_copy(deep=True) for i in result.items]
    for item in items:
        if item.field == "deadline":
            item.status = "confirmed"
        if item.field == "design":
            item.evidence.text = "with online payments"
        if item.status == "missing":
            item.decision.state = "agreed"  # nothing written down
    checked = review(VAGUE, items, [])
    assert by_field(checked, "deadline")[0].status == "unclear"
    assert not by_field(checked, "design")
    assert any(i.type == "unsupported" for i in checked.issues)
    assert all(i.decision.state == "pending" for i in checked.items)


def test_api_full_flow(client):
    assert client.get("/api/health").json()["ai_enabled"] is False
    data = client.post("/api/analyze", json={"text": VAGUE}).json()
    assert data["questions"][0]["score"] >= data["questions"][-1]["score"]
    for item in data["items"]:
        if item["field"] == "deadline":
            item["decision"] = {"state": "agreed", "value": "Live by 1 March", "acceptance_check": "Site is public"}
    body = {"text": VAGUE, "items": data["items"]}
    checked = client.post("/api/review", json=body).json()
    assert checked["readiness"]["agreed"] == 1
    assert any(t["decision"] == "Live by 1 March" for t in checked["traceability"])
    brief = client.post("/api/brief", json={**body, "title": "Demo"}).json()
    assert "Live by 1 March" in brief["markdown"] and "To be confirmed" in brief["markdown"]
    for question in ("What is missing?", "What should I ask next?", "Is there a conflict?", "deadline?"):
        assert client.post("/api/copilot", json={**body, "question": question}).json()["answer"]


def test_api_rejects_bad_input(client):
    assert client.post("/api/analyze", json={"text": "   "}).status_code == 422
    assert client.post("/api/analyze", json={"text": "a" * 8001}).status_code == 422
    assert client.post("/api/analyze", content=b"x" * 700_000).status_code == 413
    assert client.post("/api/analyze", content=b"not json", headers={"Content-Type": "application/json"}).status_code == 422
    assert client.get("/").status_code == 200
    assert client.get("/../.env").status_code == 404


def test_rate_limit(monkeypatch):
    monkeypatch.setenv("RATE_LIMIT_PER_MINUTE", "2")
    limited = TestClient(create_app())
    codes = [limited.post("/api/analyze", json={"text": VAGUE}).status_code for _ in range(3)]
    assert codes == [200, 200, 429]


def test_copilot_rejects_ungrounded_ai(monkeypatch):
    monkeypatch.setattr(llm, "answer", lambda *a, **k: ("It costs 5000.", ["free hosting"]))
    reply = outputs.copilot(SETTINGS, VAGUE, analyse(VAGUE), "What is missing?", True)
    assert reply.engine == "rules" and "5000" not in reply.answer and reply.notice


def test_random_input_keeps_invariants():
    words = ("website app no not maybe 5 pages by 3 May in 2 weeks we will send content logo modern fast "
             "login payments blog , . ! ? \n \u2019 \U0001F600 \u0995 budget \u20b9 500 and or").split(" ")
    random.seed(7)
    for _ in range(400):
        text = " ".join(random.choice(words) for _ in range(random.randint(1, 60))) or "x"
        if not text.strip():
            continue
        result = analyse(text)
        check_invariants(text, result)
        again = review(text, result.items, [])
        assert [(i.id, i.status) for i in again.items] == [(i.id, i.status) for i in result.items], text
        outputs.build_brief("t", text, again)


def test_everyday_phrasing():
    result = analyse("I don't want to forget the login. Users can pay online. We'll send our logo. You will write the content.")
    features = {i.requirement for i in result.items if i.field == "feature" and i.status != "missing"}
    assert features == {"User login and accounts", "Online payments"}
    assert all(i.status == "missing" for i in result.items if i.field == "deliverable")
    assert not any(i.type == "conflict" for i in result.issues)
    assert by_field(analyse("It may be delivered in May."), "deadline")[0].status == "unclear"
    assert by_field(analyse("The page should load in under 3 seconds."), "acceptance")[0].status == "confirmed"


def test_account_and_contact(client, tmp_path, monkeypatch):
    monkeypatch.setenv("BRIEFREADY_DB", str(tmp_path / "t.db"))
    new = {"name": "Demo_1", "display_name": "Alex Rivera", "mode": "register", "password": "secret-pass", "email": "a@b.co", "agreed": True, "updates": True}
    assert client.post("/api/account", json={**new, "password": "123"}).json()["error"] == "password_weak"
    assert client.post("/api/account", json=new).json()["ok"]
    assert client.post("/api/account", json=new).json()["error"] == "taken"
    assert client.post("/api/account", json={"name": "demo_1", "mode": "enter"}).json()["error"] == "invalid_credentials"
    assert client.post("/api/account", json={"name": "demo_1", "mode": "enter", "password": "wrong"}).json()["error"] == "invalid_credentials"
    assert client.post("/api/account", json={"name": "demo_1", "mode": "enter", "password": "secret-pass"}).json() == {"ok": True, "name": "Demo_1", "display_name": "Alex Rivera", "updates": True}
    assert client.post("/api/account", json={"name": "demo_1", "display_name": "Alex R.", "mode": "enter", "password": "secret-pass"}).json() == {"ok": True, "name": "Demo_1", "display_name": "Alex R.", "updates": True}
    assert client.post("/api/account", json={"name": "nobody", "mode": "enter", "password": "secret-pass"}).json()["error"] == "unknown"
    note = {"name": "A", "email": "a@b.co", "reason": "x", "message": "hello"}
    assert client.post("/api/contact", json=note).json()["ref"].startswith("SYN-")


def test_legacy_account_requires_password_setup(client, tmp_path, monkeypatch):
    import sqlite3
    db_path = tmp_path / "legacy.db"
    monkeypatch.setenv("BRIEFREADY_DB", str(db_path))
    with sqlite3.connect(db_path) as db:
        db.execute("CREATE TABLE accounts(key TEXT PRIMARY KEY, name TEXT, email TEXT, updates INTEGER, agreed_at TEXT)")
        db.execute("INSERT INTO accounts VALUES (?,?,?,?,?)", ("olduser", "OldUser", "old@b.co", 0, "2026-01-01"))
    assert client.post("/api/account", json={"name": "olduser", "mode": "enter"}).json()["error"] == "password_setup"
    assert client.post("/api/account", json={"name": "olduser", "mode": "enter", "password": "new-password"}).json()["error"] == "password_setup"
    assert client.post("/api/account", json={"name": "olduser", "mode": "enter", "password": "123", "setup_password": True}).json()["error"] == "password_weak"
    assert client.post("/api/account", json={"name": "olduser", "display_name": "Sam Lee", "mode": "enter", "password": "new-password", "setup_password": True}).json() == {"ok": True, "name": "OldUser", "display_name": "Sam Lee", "updates": False}
    assert client.post("/api/account", json={"name": "olduser", "mode": "enter", "password": "wrong"}).json()["error"] == "invalid_credentials"
    assert client.post("/api/account", json={"name": "olduser", "mode": "enter", "password": "new-password"}).json() == {"ok": True, "name": "OldUser", "display_name": "Sam Lee", "updates": False}
