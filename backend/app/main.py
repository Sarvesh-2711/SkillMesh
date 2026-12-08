import os
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func
from sqlalchemy.orm import Session

from .database import Base, engine, get_db, migrate_legacy_columns, SessionLocal
from .models import Opportunity, Profile, Project, Skill, StudentSkill
from .schemas import HealthResponse, ProfileCardResponse
from .seed import seed_database
from .services.profiles import serialize_profile
from .routers import career, collaboration, interviews, matching, opportunities, projects, talent, workspace


Base.metadata.create_all(bind=engine)
migrate_legacy_columns()

_seed_db = SessionLocal()
try:
    seed_database(_seed_db)
finally:
    _seed_db.close()

app = FastAPI(
    title="SkillMesh API",
    description="Guest-first campus talent discovery platform API",
    version="0.1.0",
)

allowed_origins = os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in allowed_origins],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(talent.router)
app.include_router(projects.router)
app.include_router(matching.router)
app.include_router(collaboration.router)
app.include_router(interviews.router)
app.include_router(career.router)
app.include_router(opportunities.router)
app.include_router(workspace.router)


@app.get("/api/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(status="ok", app="SkillMesh", mode="guest-demo")


@app.get("/api/summary")
def summary(db: Session = Depends(get_db)):
    skill_distribution = (
        db.query(Skill.name, Skill.category, func.count(StudentSkill.id).label("students"))
        .join(StudentSkill, StudentSkill.skill_id == Skill.id)
        .group_by(Skill.id)
        .order_by(func.count(StudentSkill.id).desc(), Skill.name.asc())
        .limit(8)
        .all()
    )
    return {
        "demo_students": db.query(Profile).filter(Profile.is_demo.is_(True)).count(),
        "available_skills": db.query(Skill).count(),
        "active_projects": db.query(Project).filter(Project.is_demo.is_(True)).count(),
        "demo_opportunities": db.query(Opportunity).filter(Opportunity.is_demo.is_(True)).count(),
        "data_source": "Demo Data",
        "skill_distribution": [
            {"name": name, "category": category, "students": students}
            for name, category, students in skill_distribution
        ],
    }


@app.get("/api/profiles", response_model=list[ProfileCardResponse])
def profiles(db: Session = Depends(get_db)):
    rows = db.query(Profile).order_by(Profile.name.asc()).limit(12).all()
    return [serialize_profile(profile) for profile in rows]
