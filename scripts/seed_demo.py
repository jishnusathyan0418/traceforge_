import json
from fastapi.testclient import TestClient
from app.main import app
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import User

client = TestClient(app)

email = "demo@example.com"
password = "password123"

registration = client.post("/api/v1/auth/register", json={"email": email, "password": password})
if registration.status_code == 409:
    with SessionLocal() as db:
        user = db.query(User).filter_by(email=email).one_or_none()
        if user is None:
            registration.raise_for_status()
        user.password_hash = hash_password(password)
        db.commit()
else:
    registration.raise_for_status()

login = client.post("/api/v1/auth/login", json={"email": email, "password": password})
login.raise_for_status()
token = login.json()["access_token"]
auth = {"Authorization": f"Bearer {token}"}

orgs = client.get("/api/v1/organizations", headers=auth).json()
if orgs:
    org = orgs[0]
else:
    org = client.post("/api/v1/organizations", headers=auth, json={"name": "Demo Org", "slug": "demo-org"}).json()

projects = client.get("/api/v1/projects", headers=auth).json()
if projects:
    project = projects[0]
else:
    project = client.post("/api/v1/projects", headers=auth, json={
        "organization_id": org["id"],
        "name": "Payments API",
        "slug": "payments-api",
        "platform": "python",
    }).json()

key = client.post("/api/v1/api-keys", headers=auth, json={"project_id": project["id"]}).json()

for i in range(5):
    client.post(
        "/api/v1/events",
        headers={"Authorization": f"TraceForge {key['api_key']}"},
        json={
            "event_id": f"demo-event-{i}",
            "environment": "production",
            "level": "error",
            "exception": {
                "type": "PaymentProcessingError",
                "message": f"Payment {1000+i} failed for user {2000+i}",
            },
            "stack_trace": [{
                "file": "payments/service.py",
                "function": "process_payment",
                "line": 140+i,
            }],
            "user_id": f"user-{i}",
            "release": "1.0.0",
        }
    )

print(json.dumps({
    "email": email,
    "password": password,
    "project_id": project["id"],
    "api_key": key["api_key"],
}, indent=2))
