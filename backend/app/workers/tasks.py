from app.db.session import SessionLocal
from app.schemas import EventCreate
from app.services.event_processor import process_event
from app.workers.celery_app import celery_app

def _process_event_task(project_id: str, payload: dict) -> str:
    db = SessionLocal()
    try:
        event = EventCreate.model_validate(payload)
        return process_event(db, project_id, event)
    finally:
        db.close()

if celery_app is not None:
    process_event_task = celery_app.task(
        name="traceforge.process_event",
        autoretry_for=(Exception,),
        retry_backoff=True,
        retry_jitter=True,
        max_retries=5,
    )(_process_event_task)
else:
    process_event_task = None
