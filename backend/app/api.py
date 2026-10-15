from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import select, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import (
    create_access_token, decode_access_token, generate_api_key, hash_api_key, hash_password, verify_password
)
from app.db.session import get_db
from app.models import User, Organization, Membership, Project, APIKey, Incident, Event
from app.schemas import (
    RegisterRequest, LoginRequest, OrganizationCreate, ProjectCreate,
    APIKeyCreate, EventCreate, IncidentUpdate
)
from app.services.event_processor import process_event
from app.core.rate_limit import ingestion_limiter
from app.workers.tasks import process_event_task

router = APIRouter(prefix="/api/v1")

def get_current_user(authorization: str = Header(default=""), db: Session = Depends(get_db)) -> User:
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    token = authorization.removeprefix("Bearer ").strip()
    try:
        payload = decode_access_token(token)
        user_id = payload.get("sub")
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Invalid token") from exc
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user

def require_org_member(db: Session, user_id: str, organization_id: str):
    membership = db.scalar(select(Membership).where(
        Membership.user_id == user_id,
        Membership.organization_id == organization_id
    ))
    if not membership:
        raise HTTPException(status_code=403, detail="Forbidden")
    return membership

def require_project_member(db: Session, user_id: str, project_id: str) -> Project:
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    require_org_member(db, user_id, project.organization_id)
    return project

@router.post("/auth/register", status_code=201)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.email == payload.email.lower())):
        raise HTTPException(status_code=409, detail="Email already registered")
    user = User(email=payload.email.lower(), password_hash=hash_password(payload.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"id": user.id, "email": user.email}

@router.post("/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    return {"access_token": create_access_token(user.id), "token_type": "bearer"}

@router.get("/auth/me")
def me(user: User = Depends(get_current_user)):
    return {"id": user.id, "email": user.email}

@router.post("/organizations", status_code=201)
def create_org(payload: OrganizationCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    org = Organization(name=payload.name, slug=payload.slug)
    db.add(org)
    try:
        db.flush()
        db.add(Membership(user_id=user.id, organization_id=org.id, role="owner"))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Organization slug already exists")
    db.refresh(org)
    return {"id": org.id, "name": org.name, "slug": org.slug}

@router.get("/organizations")
def list_orgs(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.execute(
        select(Organization)
        .join(Membership, Membership.organization_id == Organization.id)
        .where(Membership.user_id == user.id)
    ).scalars().all()
    return [{"id": o.id, "name": o.name, "slug": o.slug} for o in rows]

@router.post("/projects", status_code=201)
def create_project(payload: ProjectCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_org_member(db, user.id, payload.organization_id)
    project = Project(**payload.model_dump())
    db.add(project)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Project slug already exists")
    db.refresh(project)
    return {"id": project.id, "name": project.name, "slug": project.slug, "platform": project.platform}

@router.get("/projects")
def list_projects(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.execute(
        select(Project)
        .join(Membership, Membership.organization_id == Project.organization_id)
        .where(Membership.user_id == user.id)
    ).scalars().all()
    return [{"id": p.id, "name": p.name, "slug": p.slug, "platform": p.platform} for p in rows]

@router.post("/api-keys", status_code=201)
def create_key(payload: APIKeyCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_project_member(db, user.id, payload.project_id)
    raw, prefix, digest = generate_api_key()
    key = APIKey(project_id=payload.project_id, prefix=prefix, key_hash=digest)
    db.add(key)
    db.commit()
    db.refresh(key)
    return {"id": key.id, "api_key": raw, "prefix": prefix}

@router.delete("/api-keys/{key_id}", status_code=204)
def revoke_key(key_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    key = db.get(APIKey, key_id)
    if not key:
        raise HTTPException(status_code=404, detail="API key not found")
    require_project_member(db, user.id, key.project_id)
    key.revoked_at = datetime.now(timezone.utc)
    db.commit()

def authenticate_ingestion_key(authorization: str, db: Session) -> APIKey:
    if not authorization.startswith("TraceForge "):
        raise HTTPException(status_code=401, detail="Missing ingestion API key")
    raw = authorization.removeprefix("TraceForge ").strip()
    digest = hash_api_key(raw)
    key = db.scalar(select(APIKey).where(APIKey.key_hash == digest))
    if not key or key.revoked_at is not None:
        raise HTTPException(status_code=401, detail="Invalid API key")
    return key

@router.post("/events", status_code=202)
def ingest_event(payload: EventCreate, authorization: str = Header(default=""), db: Session = Depends(get_db)):
    key = authenticate_ingestion_key(authorization, db)
    ingestion_limiter.check(key.project_id)

    if settings.async_ingestion:
        if process_event_task is None:
            raise HTTPException(status_code=503, detail="Async ingestion worker is unavailable")
        process_event_task.delay(key.project_id, payload.model_dump(mode="json"))
        return {"event_id": payload.event_id, "status": "queued"}

    result = process_event(db, key.project_id, payload)
    return {"event_id": payload.event_id, "status": result}

@router.get("/projects/{project_id}/incidents")
def list_incidents(project_id: str, status_filter: str | None = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    require_project_member(db, user.id, project_id)
    query = select(Incident).where(Incident.project_id == project_id)
    if status_filter:
        query = query.where(Incident.status == status_filter)
    rows = db.execute(query.order_by(Incident.last_seen_at.desc())).scalars().all()
    return [{
        "id": i.id, "title": i.title, "exception_type": i.exception_type,
        "status": i.status, "level": i.level, "occurrence_count": i.occurrence_count,
        "affected_user_count": i.affected_user_count
    } for i in rows]

@router.patch("/incidents/{incident_id}")
def update_incident(incident_id: str, payload: IncidentUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    incident = db.get(Incident, incident_id)
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    require_project_member(db, user.id, incident.project_id)
    incident.status = payload.status
    db.commit()
    return {"id": incident.id, "status": incident.status}

@router.get("/incidents/{incident_id}/events")
def incident_events(incident_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    incident = db.get(Incident, incident_id)
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    require_project_member(db, user.id, incident.project_id)
    rows = db.execute(select(Event).where(Event.incident_id == incident_id).order_by(Event.received_at.desc())).scalars().all()
    return [{
        "event_id": e.external_event_id, "environment": e.environment, "level": e.level,
        "message": e.message, "user_id": e.user_identifier, "release": e.release
    } for e in rows]
