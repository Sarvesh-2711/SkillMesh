from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Profile
from ..schemas import MatchingRequest, MatchingResponse
from ..services.matching import recommend


router = APIRouter(prefix="/api/matching", tags=["matching"])


@router.post("/recommend", response_model=MatchingResponse)
def recommend_talent(payload: MatchingRequest, db: Session = Depends(get_db)):
    profiles = db.query(Profile).order_by(Profile.name.asc()).limit(100).all()
    return recommend(
        profiles=profiles,
        required_skills=[item.model_dump() for item in payload.required_skills],
        project_name=payload.project_name,
        project_description=payload.project_description,
        category=payload.category,
        team_size=payload.team_size,
        availability_requirements=payload.availability_requirements,
    )
