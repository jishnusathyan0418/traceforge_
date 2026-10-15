from app.core.security import hash_password, verify_password, create_access_token, decode_access_token

def test_password_hash_is_salted_and_verifiable():
    first = hash_password("password123")
    second = hash_password("password123")
    assert first != second
    assert verify_password("password123", first)
    assert not verify_password("wrong-password", first)

def test_access_token_round_trip():
    token = create_access_token("user-123")
    payload = decode_access_token(token)
    assert payload["sub"] == "user-123"

def test_invalid_access_token_is_rejected():
    token = create_access_token("user-123")
    tampered = token[:-1] + ("A" if token[-1] != "A" else "B")
    try:
        decode_access_token(tampered)
    except ValueError:
        return
    raise AssertionError("Tampered token was accepted")

def test_short_password_is_rejected(client):
    response = client.post(
        "/api/v1/auth/register",
        json={"email": "short@example.com", "password": "123"}
    )
    assert response.status_code == 422

def test_invalid_ingestion_key_is_rejected(client):
    response = client.post(
        "/api/v1/events",
        headers={"Authorization": "TraceForge tf_live_not_valid"},
        json={
            "event_id": "invalid-key-event",
            "exception": {"type": "RuntimeError", "message": "boom"}
        }
    )
    assert response.status_code == 401
