import hashlib
import json
import re
from app.schemas import EventCreate

UUID_RE = re.compile(r"\b[0-9a-fA-F]{8}-[0-9a-fA-F-]{27,36}\b")
NUMBER_RE = re.compile(r"\b\d+\b")
HEX_RE = re.compile(r"\b0x[0-9a-fA-F]+\b")

def normalize_message(message: str) -> str:
    value = UUID_RE.sub("<uuid>", message)
    value = HEX_RE.sub("<hex>", value)
    value = NUMBER_RE.sub("<num>", value)
    return " ".join(value.lower().split())

def create_fingerprint(project_id: str, event: EventCreate) -> str:
    frames = [
        {"file": f.file, "function": f.function}
        for f in event.stack_trace[-5:]
    ]
    canonical = {
        "project_id": project_id,
        "exception_type": event.exception.type.lower().strip(),
        "message": normalize_message(event.exception.message),
        "frames": frames,
    }
    payload = json.dumps(canonical, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(payload.encode()).hexdigest()
