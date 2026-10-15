def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}

def test_auth_flow(client):
    r = client.post("/api/v1/auth/register", json={"email": "a@example.com", "password": "password123"})
    assert r.status_code == 201
    duplicate = client.post("/api/v1/auth/register", json={"email": "a@example.com", "password": "password123"})
    assert duplicate.status_code == 409
    login = client.post("/api/v1/auth/login", json={"email": "a@example.com", "password": "password123"})
    assert login.status_code == 200
    token = login.json()["access_token"]
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "a@example.com"

def test_project_and_api_key_flow(client, auth_headers, project_setup):
    org, project, key = project_setup
    assert org["slug"] == "acme"
    assert project["slug"] == "payments"
    assert key["api_key"].startswith("tf_live_")

def test_event_deduplication_groups_incidents(client, auth_headers, project_setup):
    _, project, key = project_setup
    headers = {"Authorization": f"TraceForge {key['api_key']}"}
    e1 = {
        "event_id": "evt-1",
        "exception": {"type": "PaymentError", "message": "Payment 17291 failed for user 892"},
        "stack_trace": [{"file": "payments/service.py", "function": "process_payment", "line": 142}],
        "user_id": "u1"
    }
    e2 = {
        "event_id": "evt-2",
        "exception": {"type": "PaymentError", "message": "Payment 66321 failed for user 762"},
        "stack_trace": [{"file": "payments/service.py", "function": "process_payment", "line": 188}],
        "user_id": "u2"
    }
    assert client.post("/api/v1/events", headers=headers, json=e1).status_code == 202
    assert client.post("/api/v1/events", headers=headers, json=e2).status_code == 202
    incidents = client.get(f"/api/v1/projects/{project['id']}/incidents", headers=auth_headers).json()
    assert len(incidents) == 1
    assert incidents[0]["occurrence_count"] == 2
    assert incidents[0]["affected_user_count"] == 2

def test_duplicate_event_id_is_idempotent(client, auth_headers, project_setup):
    _, project, key = project_setup
    headers = {"Authorization": f"TraceForge {key['api_key']}"}
    payload = {
        "event_id": "same-event",
        "exception": {"type": "ValueError", "message": "bad value 1"},
        "stack_trace": []
    }
    first = client.post("/api/v1/events", headers=headers, json=payload)
    second = client.post("/api/v1/events", headers=headers, json=payload)
    assert first.json()["status"] == "accepted"
    assert second.json()["status"] == "duplicate"
    incidents = client.get(f"/api/v1/projects/{project['id']}/incidents", headers=auth_headers).json()
    assert incidents[0]["occurrence_count"] == 1

def test_revoked_api_key_is_rejected(client, auth_headers, project_setup):
    _, _, key = project_setup
    assert client.delete(f"/api/v1/api-keys/{key['id']}", headers=auth_headers).status_code == 204
    payload = {"event_id": "evt-x", "exception": {"type": "RuntimeError", "message": "boom"}}
    r = client.post("/api/v1/events", headers={"Authorization": f"TraceForge {key['api_key']}"}, json=payload)
    assert r.status_code == 401

def test_cross_org_access_is_forbidden(client, auth_headers, project_setup):
    _, project, _ = project_setup
    client.post("/api/v1/auth/register", json={"email": "other@example.com", "password": "password123"})
    token = client.post("/api/v1/auth/login", json={"email": "other@example.com", "password": "password123"}).json()["access_token"]
    r = client.get(f"/api/v1/projects/{project['id']}/incidents", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 403
