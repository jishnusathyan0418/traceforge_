from locust import HttpUser, task, between
import uuid

class TraceForgeUser(HttpUser):
    wait_time = between(0.1, 0.5)

    @task
    def ingest(self):
        self.client.post(
            "/api/v1/events",
            headers={"Authorization": "TraceForge replace-with-test-key"},
            json={
                "event_id": str(uuid.uuid4()),
                "environment": "production",
                "exception": {"type": "LoadTestError", "message": f"Payment {uuid.uuid4().int % 100000} failed"},
                "stack_trace": [{"file": "load.py", "function": "run", "line": 42}]
            }
        )
