import json
from datetime import datetime, timezone
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.models import Incident, Event
from app.schemas import EventCreate
from app.services.fingerprinting import create_fingerprint

class DuplicateEvent(Exception):
    pass

def process_event(db: Session, project_id: str, payload: EventCreate) -> str:
    if db.scalar(select(Event.id).where(Event.external_event_id == payload.event_id)):
        return "duplicate"

    fingerprint = create_fingerprint(project_id, payload)
    incident = db.scalar(select(Incident).where(
        Incident.project_id == project_id,
        Incident.fingerprint == fingerprint,
    ))

    if incident is None:
        incident = Incident(
            project_id=project_id,
            fingerprint=fingerprint,
            title=payload.exception.message[:200],
            exception_type=payload.exception.type,
            level=payload.level,
            occurrence_count=0,
            affected_user_count=0,
        )
        db.add(incident)
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            incident = db.scalar(select(Incident).where(
                Incident.project_id == project_id,
                Incident.fingerprint == fingerprint,
            ))
            if incident is None:
                raise

    is_new_user = False
    if payload.user_id:
        is_new_user = db.scalar(select(Event.id).where(
            Event.incident_id == incident.id,
            Event.user_identifier == payload.user_id,
        ).limit(1)) is None

    event = Event(
        external_event_id=payload.event_id,
        incident_id=incident.id,
        project_id=project_id,
        environment=payload.environment,
        level=payload.level,
        exception_type=payload.exception.type,
        message=payload.exception.message,
        stack_trace=json.dumps([f.model_dump() for f in payload.stack_trace]),
        context=json.dumps(payload.context),
        user_identifier=payload.user_id,
        release=payload.release,
    )
    db.add(event)
    incident.occurrence_count += 1
    incident.last_seen_at = datetime.now(timezone.utc)
    if is_new_user:
        incident.affected_user_count += 1
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if db.scalar(select(Event.id).where(Event.external_event_id == payload.event_id)):
            return "duplicate"
        raise exc
    return "accepted"
