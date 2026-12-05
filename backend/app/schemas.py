from pydantic import BaseModel, EmailStr, Field
from typing import Any, Literal

class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class OrganizationCreate(BaseModel):
    name: str
    slug: str = Field(pattern=r"^[a-z0-9-]+$")

class ProjectCreate(BaseModel):
    organization_id: str
    name: str
    slug: str = Field(pattern=r"^[a-z0-9-]+$")
    platform: str = "python"

class APIKeyCreate(BaseModel):
    project_id: str

class StackFrame(BaseModel):
    file: str
    function: str
    line: int

class ExceptionPayload(BaseModel):
    type: str
    message: str

class EventCreate(BaseModel):
    event_id: str
    environment: str = "production"
    level: str = "error"
    exception: ExceptionPayload
    stack_trace: list[StackFrame] = []
    context: dict[str, Any] = {}
    user_id: str | None = None
    release: str | None = None

class IncidentUpdate(BaseModel):
    status: str = Field(pattern=r"^(unresolved|resolved|ignored)$")

class IncidentAnalysisRequest(BaseModel):
    confirm_external_processing: bool = False

class IncidentAnalysisResult(BaseModel):
    summary: str = Field(description="Brief explanation; do not state a definite root cause.")
    likely_causes: list[str] = Field(
        max_length=5,
        description="Up to five plausible causes supported by the incident evidence.",
    )
    recommended_actions: list[str] = Field(
        max_length=5,
        description="Up to five safe, non-destructive debugging steps.",
    )
    confidence: Literal["low", "medium", "high"] = Field(
        description="Qualitative model estimate only; not calibrated.",
    )
