from app.services.fingerprinting import normalize_message

def test_uuid_and_numbers_are_normalized():
    a = normalize_message("Order 123 failed for 550e8400-e29b-41d4-a716-446655440000")
    b = normalize_message("Order 999 failed for 123e4567-e89b-12d3-a456-426614174000")
    assert a == b
