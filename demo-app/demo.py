import os
from traceforge import TraceForge

client = TraceForge(api_key=os.environ["TRACEFORGE_API_KEY"])

def process_payment(order_id: int):
    raise RuntimeError(f"Payment {order_id} failed for user {order_id + 100}")

try:
    process_payment(42)
except Exception as exc:
    print(client.capture_exception(exc, user_id="demo-user", release="1.0.0"))
