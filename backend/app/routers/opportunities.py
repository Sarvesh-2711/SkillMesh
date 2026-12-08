import hmac
import os

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import String, cast, or_
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Notification, Opportunity, OpportunityApplication
from ..schemas import (
    OpportunityApplicationCreateRequest,
    OpportunityApplicationResponse,
    OpportunityApplicationUpdateRequest,
    OpportunityCreateRequest,
    OpportunityResponse,
)


router = APIRouter(prefix="/api", tags=["opportunities and placement"])


def _serialize_opportunity(opportunity: Opportunity) -> dict:
    return {
        "id": opportunity.id,
        "company": opportunity.company,
        "title": opportunity.title,
        "description": opportunity.description,
        "category": opportunity.category,
        "location": opportunity.location,
        "job_type": opportunity.job_type,
        "deadline": opportunity.deadline,
        "application_url": opportunity.application_url,
        "eligibility": opportunity.eligibility or "",
        "required_skills": opportunity.required_skills or [],
        "eligible_departments": opportunity.eligible_departments or [],
        "eligible_years": opportunity.eligible_years or [],
        "stipend": opportunity.stipend,
        "source_label": opportunity.source_label,
        "status": opportunity.status,
        "is_demo": opportunity.is_demo,
    }


def _serialize_application(application: OpportunityApplication) -> dict:
    return {
        "id": application.id,
        "opportunity_id": application.opportunity_id,
        "opportunity_title": application.opportunity.title,
        "company": application.opportunity.company,
        "status": application.status,
        "notes": application.notes,
        "created_at": application.created_at,
        "updated_at": application.updated_at,
    }


def _require_placement_officer(x_placement_token: str | None = Header(default=None)) -> None:
    expected = os.getenv("PLACEMENT_ADMIN_TOKEN", "")
    if not expected:
        raise HTTPException(
            status_code=503,
            detail="Placement officer actions are not configured. Set PLACEMENT_ADMIN_TOKEN on the backend.",
        )
    if not x_placement_token or not hmac.compare_digest(x_placement_token, expected):
        raise HTTPException(status_code=401, detail="A valid placement officer token is required.")


@router.get("/opportunities/radar")
def opportunity_radar(db: Session = Depends(get_db)):
    items = db.query(Opportunity).filter(Opportunity.status == "open").order_by(Opportunity.deadline.asc()).all()
    return {
        "items": [_serialize_opportunity(item) for item in items],
        "categories": sorted({item.category for item in items}),
        "opportunity_types": sorted({item.job_type for item in items}),
        "data_source": "Includes explicitly labeled fictional demo listings where marked.",
    }


@router.get("/opportunities", response_model=list[OpportunityResponse])
def list_opportunities(
    search: str | None = Query(default=None, max_length=100),
    category: str | None = Query(default=None, max_length=50),
    location: str | None = Query(default=None, max_length=100),
    opportunity_type: str | None = Query(default=None, max_length=50),
    status_filter: str = Query(default="open", alias="status", pattern="^(open|closed|all)$"),
    db: Session = Depends(get_db),
):
    query = db.query(Opportunity)
    if status_filter != "all":
        query = query.filter(Opportunity.status == status_filter)
    if category:
        query = query.filter(Opportunity.category.ilike(f"%{category.strip()}%"))
    if location:
        query = query.filter(Opportunity.location.ilike(f"%{location.strip()}%"))
    if opportunity_type:
        query = query.filter(Opportunity.job_type.ilike(f"%{opportunity_type.strip()}%"))
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(or_(
            Opportunity.title.ilike(pattern),
            Opportunity.company.ilike(pattern),
            Opportunity.description.ilike(pattern),
            cast(Opportunity.required_skills, String).ilike(pattern),
        ))
    items = query.order_by(Opportunity.deadline.asc(), Opportunity.title.asc()).limit(200).all()
    return [_serialize_opportunity(item) for item in items]


@router.post(
    "/opportunities",
    response_model=OpportunityResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(_require_placement_officer)],
)
def create_opportunity(payload: OpportunityCreateRequest, db: Session = Depends(get_db)):
    opportunity = Opportunity(
        **payload.model_dump(exclude={"application_url"}),
        application_url=str(payload.application_url) if payload.application_url else None,
        is_demo=False,
    )
    db.add(opportunity)
    db.commit()
    db.refresh(opportunity)
    return _serialize_opportunity(opportunity)


@router.get("/opportunities/{opportunity_id}", response_model=OpportunityResponse)
def get_opportunity(opportunity_id: str, db: Session = Depends(get_db)):
    opportunity = db.query(Opportunity).filter(Opportunity.id == opportunity_id).first()
    if opportunity is None:
        raise HTTPException(status_code=404, detail="Opportunity not found.")
    return _serialize_opportunity(opportunity)


@router.put(
    "/opportunities/{opportunity_id}",
    response_model=OpportunityResponse,
    dependencies=[Depends(_require_placement_officer)],
)
def update_opportunity(
    opportunity_id: str,
    payload: OpportunityCreateRequest,
    db: Session = Depends(get_db),
):
    opportunity = db.query(Opportunity).filter(Opportunity.id == opportunity_id).first()
    if opportunity is None:
        raise HTTPException(status_code=404, detail="Opportunity not found.")
    for field, value in payload.model_dump(exclude={"application_url"}).items():
        setattr(opportunity, field, value)
    opportunity.application_url = str(payload.application_url) if payload.application_url else None
    db.commit()
    db.refresh(opportunity)
    return _serialize_opportunity(opportunity)


@router.get("/applications", response_model=list[OpportunityApplicationResponse])
def list_applications(db: Session = Depends(get_db)):
    applications = (
        db.query(OpportunityApplication)
        .join(Opportunity)
        .order_by(OpportunityApplication.updated_at.desc())
        .all()
    )
    return [_serialize_application(application) for application in applications]


@router.post("/applications", response_model=OpportunityApplicationResponse, status_code=status.HTTP_201_CREATED)
def create_application(
    payload: OpportunityApplicationCreateRequest,
    db: Session = Depends(get_db),
):
    opportunity = db.query(Opportunity).filter(Opportunity.id == payload.opportunity_id).first()
    if opportunity is None:
        raise HTTPException(status_code=404, detail="Opportunity not found.")
    if opportunity.status != "open":
        raise HTTPException(status_code=409, detail="This opportunity is closed.")
    existing = db.query(OpportunityApplication).filter(
        OpportunityApplication.opportunity_id == opportunity.id
    ).first()
    if existing is not None:
        raise HTTPException(status_code=409, detail="This opportunity is already in your guest tracker.")
    application = OpportunityApplication(
        opportunity_id=opportunity.id,
        status=payload.status,
        notes=payload.notes,
    )
    db.add(application)
    db.flush()
    db.add(Notification(
        kind="opportunity",
        title="Opportunity added to tracker",
        message=f"You started tracking {opportunity.title}.",
        related_type="opportunity",
        related_id=opportunity.id,
    ))
    db.commit()
    db.refresh(application)
    return _serialize_application(application)


@router.put("/applications/{application_id}", response_model=OpportunityApplicationResponse)
def update_application(
    application_id: str,
    payload: OpportunityApplicationUpdateRequest,
    db: Session = Depends(get_db),
):
    application = db.query(OpportunityApplication).filter(OpportunityApplication.id == application_id).first()
    if application is None:
        raise HTTPException(status_code=404, detail="Tracked opportunity not found.")
    if payload.status is not None:
        application.status = payload.status
    if payload.notes is not None:
        application.notes = payload.notes
    db.commit()
    db.refresh(application)
    return _serialize_application(application)


@router.delete("/applications/{application_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_application(application_id: str, db: Session = Depends(get_db)):
    application = db.query(OpportunityApplication).filter(OpportunityApplication.id == application_id).first()
    if application is None:
        raise HTTPException(status_code=404, detail="Tracked opportunity not found.")
    db.delete(application)
    db.commit()
    return None
