from app.schemas import EventCreate, ExceptionPayload, StackFrame
from app.services.fingerprinting import normalize_message, create_fingerprint

def test_normalize_dynamic_values():
    a = normalize_message("Payment 17291 failed for user 892")
    b = normalize_message("Payment 66321 failed for user 762")
    assert a == b

def test_fingerprint_ignores_line_number_changes():
    a = EventCreate(
        event_id="1",
        exception=ExceptionPayload(type="PaymentError", message="Payment 12 failed"),
        stack_trace=[StackFrame(file="service.py", function="pay", line=10)]
    )
    b = EventCreate(
        event_id="2",
        exception=ExceptionPayload(type="PaymentError", message="Payment 99 failed"),
        stack_trace=[StackFrame(file="service.py", function="pay", line=999)]
    )
    assert create_fingerprint("p1", a) == create_fingerprint("p1", b)

def test_different_exception_types_do_not_group():
    base = dict(event_id="1", stack_trace=[])
    a = EventCreate(**base, exception=ExceptionPayload(type="ValueError", message="bad 1"))
    b = EventCreate(**base, exception=ExceptionPayload(type="TypeError", message="bad 2"))
    assert create_fingerprint("p1", a) != create_fingerprint("p1", b)
