"""The fixed JSON schema for requirements, evidence, status and issues."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .config import MAX_REQUEST_CHARS

Status = Literal["confirmed", "unclear", "missing"]
DecisionState = Literal["pending", "agreed", "deferred", "removed"]

FIELD_LABELS: dict[str, str] = {
    "deliverable": "Deliverables",
    "feature": "Features",
    "page_count": "Page / feature count",
    "content_ownership": "Content ownership",
    "design": "Visual design",
    "constraint": "Constraints",
    "dependency": "Dependencies",
    "deadline": "Deadline",
    "acceptance": "Definition of done",
    "hosting": "Hosting and domain",
    "responsibility": "Responsibilities",
    "budget": "Budget",
    "quality": "Quality expectations",
    "other": "Other",
}


class Evidence(BaseModel):
    text: str = Field(max_length=MAX_REQUEST_CHARS)
    start: int = Field(ge=0, description="Offset in Unicode code points")
    end: int = Field(ge=0, description="Offset in Unicode code points")


class Decision(BaseModel):
    state: DecisionState = "pending"
    value: str = Field(default="", max_length=1000)
    acceptance_check: str = Field(default="", max_length=1000)


class Requirement(BaseModel):
    id: str = Field(max_length=80)
    field: str = Field(max_length=40)
    requirement: str = Field(max_length=300)
    status: Status
    evidence: Evidence | None = None
    explanation: str = Field(default="", max_length=600)
    question: str = Field(default="", max_length=400)
    source: Literal["rules", "ai", "system"] = "rules"
    excluded: bool = False
    decision: Decision = Field(default_factory=Decision)

    @field_validator("field")
    @classmethod
    def known_field(cls, value: str) -> str:
        return value if value in FIELD_LABELS else "other"


class Issue(BaseModel):
    id: str = Field(max_length=80)
    type: Literal["conflict", "duplicate", "unsupported", "warning"]
    message: str = Field(max_length=800)
    quotes: list[str] = Field(default_factory=list, max_length=6)
    item_ids: list[str] = Field(default_factory=list, max_length=20)
    source: Literal["rules", "ai"] = "rules"


class Question(BaseModel):
    item_id: str
    field: str
    question: str
    reason: str
    score: int
    status: str


class Dimension(BaseModel):
    field: str
    label: str
    state: Literal["agreed", "stated", "open"]
    critical: bool


class Readiness(BaseModel):
    dimensions: list[Dimension]
    total: int
    agreed: int
    stated: int
    open: int
    critical_open: int


class TraceRow(BaseModel):
    item_id: str
    source_phrase: str
    requirement: str
    decision: str
    acceptance_check: str


class Analysis(BaseModel):
    items: list[Requirement]
    issues: list[Issue]
    questions: list[Question]
    readiness: Readiness
    traceability: list[TraceRow]
    engine: Literal["ai+rules", "rules"] = "rules"
    notice: str = ""


class _TextModel(BaseModel):
    # The original request must be preserved exactly, so whitespace is never stripped.
    model_config = ConfigDict(str_strip_whitespace=False)

    text: str = Field(min_length=1, max_length=MAX_REQUEST_CHARS)

    @field_validator("text")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Paste a client request first.")
        if "\x00" in value:
            raise ValueError("The request contains unsupported characters.")
        try:
            value.encode("utf-8")
        except UnicodeEncodeError as exc:
            raise ValueError("The request contains unsupported characters.") from exc
        return value


class AnalyzeRequest(_TextModel):
    use_ai: bool = True


class ReviewRequest(_TextModel):
    items: list[Requirement] = Field(max_length=150)
    ai_issues: list[Issue] = Field(default_factory=list, max_length=60)


class CopilotRequest(ReviewRequest):
    question: str = Field(min_length=1, max_length=500)
    use_ai: bool = True


class CopilotResponse(BaseModel):
    answer: str
    quotes: list[str] = Field(default_factory=list)
    engine: Literal["ai", "rules"] = "rules"
    notice: str = ""


class BriefRequest(ReviewRequest):
    title: str = Field(default="Project scope draft", max_length=120)


class BriefResponse(BaseModel):
    markdown: str
    client_message: str
    checklist: list[str]
