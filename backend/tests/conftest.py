import os
os.environ["DATABASE_URL"] = "sqlite:///./test_traceforge.db"
os.environ["JWT_SECRET"] = "test-secret"

import pytest
from fastapi.testclient import TestClient
from app.db.session import Base, engine
from app.main import app

@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)

@pytest.fixture
def client():
    return TestClient(app)

@pytest.fixture
def auth_headers(client):
    client.post("/api/v1/auth/register", json={"email": "owner@example.com", "password": "password123"})
    token = client.post("/api/v1/auth/login", json={"email": "owner@example.com", "password": "password123"}).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}

@pytest.fixture
def project_setup(client, auth_headers):
    org = client.post("/api/v1/organizations", headers=auth_headers, json={"name": "Acme", "slug": "acme"}).json()
    project = client.post("/api/v1/projects", headers=auth_headers, json={
        "organization_id": org["id"], "name": "Payments", "slug": "payments", "platform": "python"
    }).json()
    key = client.post("/api/v1/api-keys", headers=auth_headers, json={"project_id": project["id"]}).json()
    return org, project, key
