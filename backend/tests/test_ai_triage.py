import json

import pytest

from app.core.config import settings
from app.db.session import SessionLocal
from app.models import Event, Incident
from app.schemas import IncidentAnalysisResult
from app.services.gemini_triage import (
    GeminiTriageError,
    generate_incident_triage,
)


def create_incident(project_id: str) -> str:
    with SessionLocal() as db:
        incident = Incident(
            project_id=project_id,
            fingerprint="test-fingerprint",
            title="Payment failed",
            exception_type="RuntimeError",
            occurrence_count=1,
            affected_user_count=1,
        )
        db.add(incident)
        db.flush()
        db.add(Event(
            external_event_id="test-event",
            incident_id=incident.id,
            project_id=project_id,
            exception_type="RuntimeError",
            message="Payment failed",
            stack_trace=json.dumps([{
                "file": "payments.py",
                "function": "charge",
                "line": 42,
            }]),
            context=json.dumps({"private": "do not send"}),
            user_identifier="private-user-id",
            release="private-release",
        ))
        db.commit()
        return incident.id


def test_ai_status_reports_unconfigured_backend(client, auth_headers, monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "")
    monkeypatch.setattr(settings, "gemini_model", "gemini-4-hydrogen")
    response = client.get("/api/v1/ai/status", headers=auth_headers)
    assert response.status_code == 200
    assert response.json() == {"available": False, "model": "gemini-4-hydrogen"}

def test_latest_incident_event_includes_error_message_and_stack(
    client, auth_headers, project_setup
):
    _, project, _ = project_setup
    incident_id = create_incident(project["id"])

    response = client.get(
        f"/api/v1/incidents/{incident_id}/events/latest",
        headers=auth_headers,
    )

    assert response.status_code == 200
    event = response.json()
    assert event["message"] == "Payment failed"
    assert event["stack_trace"] == [{
        "file": "payments.py",
        "function": "charge",
        "line": 42,
    }]
    incidents = client.get(
        f"/api/v1/projects/{project['id']}/incidents",
        headers=auth_headers,
    )
    assert incidents.status_code == 200
    assert incidents.json()[0]["latest_event_message"] == "Payment failed"


def test_ai_analysis_requires_explicit_external_processing_consent(
    client, auth_headers, monkeypatch
):
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    response = client.post(
        "/api/v1/incidents/not-looked-up/analysis",
        headers=auth_headers,
        json={"confirm_external_processing": False},
    )
    assert response.status_code == 400
    assert "Confirm" in response.json()["detail"]


def test_ai_analysis_requires_backend_api_key(
    client, auth_headers, project_setup, monkeypatch
):
    _, project, _ = project_setup
    incident_id = create_incident(project["id"])
    monkeypatch.setattr(settings, "gemini_api_key", "")

    response = client.post(
        f"/api/v1/incidents/{incident_id}/analysis",
        headers=auth_headers,
        json={"confirm_external_processing": True},
    )
    assert response.status_code == 503
    assert "GEMINI_API_KEY" in response.json()["detail"]


def test_ai_analysis_is_limited_to_project_members(
    client, auth_headers, project_setup, monkeypatch
):
    _, project, _ = project_setup
    incident_id = create_incident(project["id"])
    client.post(
        "/api/v1/auth/register",
        json={"email": "other@example.com", "password": "password123"},
    )
    other_token = client.post(
        "/api/v1/auth/login",
        json={"email": "other@example.com", "password": "password123"},
    ).json()["access_token"]
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")

    response = client.post(
        f"/api/v1/incidents/{incident_id}/analysis",
        headers={"Authorization": f"Bearer {other_token}"},
        json={"confirm_external_processing": True},
    )
    assert response.status_code == 403


def test_ai_analysis_returns_provider_suggestions(
    client, auth_headers, project_setup, monkeypatch
):
    _, project, _ = project_setup
    incident_id = create_incident(project["id"])
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    expected = IncidentAnalysisResult(
        summary="The payment request may have timed out.",
        likely_causes=["The payment provider was slow."],
        recommended_actions=["Check the provider timeout and retry logs."],
        confidence="low",
    )

    async def fake_generate(incident, event, api_key, model):
        assert incident.id == incident_id
        assert event.external_event_id == "test-event"
        assert api_key == "test-key"
        assert model == "gemini-4-hydrogen"
        return expected

    monkeypatch.setattr("app.api.generate_incident_triage", fake_generate)
    response = client.post(
        f"/api/v1/incidents/{incident_id}/analysis",
        headers=auth_headers,
        json={"confirm_external_processing": True},
    )

    assert response.status_code == 200
    assert response.json() == {
        "model": "gemini-4-hydrogen",
        "analysis": expected.model_dump(),
    }


@pytest.mark.asyncio
async def test_gemini_request_redacts_and_sends_only_minimal_incident_data(monkeypatch):
    incident = Incident(
        id="incident-id",
        project_id="project-id",
        fingerprint="fingerprint",
        title="Failure",
        exception_type="RuntimeError",
        occurrence_count=2,
        affected_user_count=1,
    )
    event = Event(
        external_event_id="event-id",
        incident_id="incident-id",
        project_id="project-id",
        exception_type="RuntimeError",
        message="password=local-secret failed for person@example.com",
        stack_trace=json.dumps([{
            "file": "api.py",
            "function": "handle",
            "line": 9,
        }]),
        context=json.dumps({"private": "must not leave the API"}),
        user_identifier="private-user-id",
        release="private-release",
    )
    output = {
        "summary": "The request may have failed.",
        "likely_causes": ["Check the upstream response."],
        "recommended_actions": ["Inspect the relevant request logs."],
        "confidence": "low",
    }

    class FakeResponse:
        status_code = 200
        is_success = True

        def json(self):
            return {
                "status": "completed",
                "steps": [{
                    "type": "model_output",
                    "content": [{"type": "text", "text": json.dumps(output)}],
                }],
            }

    class FakeClient:
        request = None

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, traceback):
            return False

        async def post(self, url, headers, json):
            self.request = {"url": url, "headers": headers, "body": json}
            return FakeResponse()

    fake_client = FakeClient()
    monkeypatch.setattr(
        "app.services.gemini_triage.httpx.AsyncClient",
        lambda **kwargs: fake_client,
    )

    result = await generate_incident_triage(incident, event, "test-key", "test-model")

    sent = fake_client.request["body"]["input"]
    assert "person@example.com" not in sent
    assert "local-secret" not in sent
    assert "[REDACTED_EMAIL]" in sent
    assert "private-user-id" not in sent
    assert "private-release" not in sent
    assert "must not leave the API" not in sent
    assert fake_client.request["body"]["store"] is False
    assert result.summary == output["summary"]


@pytest.mark.asyncio
async def test_gemini_free_tier_limit_is_reported(monkeypatch):
    class FakeResponse:
        status_code = 429
        is_success = False

    class FakeClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, traceback):
            return False

        async def post(self, url, headers, json):
            return FakeResponse()

    monkeypatch.setattr(
        "app.services.gemini_triage.httpx.AsyncClient",
        lambda **kwargs: FakeClient(),
    )
    incident = Incident(
        id="incident-id",
        project_id="project-id",
        fingerprint="fingerprint",
        title="Failure",
        exception_type="RuntimeError",
        occurrence_count=1,
        affected_user_count=0,
    )
    event = Event(
        external_event_id="event-id",
        incident_id="incident-id",
        project_id="project-id",
        exception_type="RuntimeError",
        message="Failure",
        stack_trace="[]",
    )

    with pytest.raises(GeminiTriageError) as error:
        await generate_incident_triage(incident, event, "test-key", "test-model")

    assert error.value.status_code == 503
    assert "free-tier limit" in error.value.detail
