import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from app.core.config import settings

PBKDF2_ITERATIONS = 310_000

def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")

def _unb64(data: str) -> bytes:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))

def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${_b64(salt)}${_b64(digest)}"

def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, iterations, salt_b64, digest_b64 = encoded.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        salt = _unb64(salt_b64)
        expected = _unb64(digest_b64)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, int(iterations))
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False

def create_access_token(subject: str) -> str:
    payload = {
        "sub": subject,
        "exp": int(time.time()) + settings.access_token_minutes * 60,
    }
    payload_b64 = _b64(json.dumps(payload, separators=(",", ":"), sort_keys=True).encode())
    signature = hmac.new(
        settings.jwt_secret.encode(),
        payload_b64.encode(),
        hashlib.sha256
    ).digest()
    return f"{payload_b64}.{_b64(signature)}"

def decode_access_token(token: str) -> dict:
    try:
        payload_b64, signature_b64 = token.split(".", 1)
        expected = hmac.new(
            settings.jwt_secret.encode(),
            payload_b64.encode(),
            hashlib.sha256
        ).digest()
        supplied = _unb64(signature_b64)
        if not hmac.compare_digest(expected, supplied):
            raise ValueError("invalid signature")
        payload = json.loads(_unb64(payload_b64))
        if int(payload.get("exp", 0)) < int(time.time()):
            raise ValueError("expired token")
        return payload
    except Exception as exc:
        raise ValueError("invalid token") from exc

def generate_api_key() -> tuple[str, str, str]:
    raw = f"tf_live_{secrets.token_urlsafe(32)}"
    prefix = raw[:16]
    digest = hashlib.sha256(raw.encode()).hexdigest()
    return raw, prefix, digest

def hash_api_key(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()
