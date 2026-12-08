from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import String, cast, func, or_
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Profile, Project, ProjectMember, ProjectRequirement, Skill, StudentSkill
from ..schemas import GraphResponse, ProfileCardResponse, SkillResponse
from ..services.profiles import serialize_profile


router = APIRouter(prefix="/api", tags=["talent intelligence"])


@router.get("/skills", response_model=list[SkillResponse])
def list_skills(db: Session = Depends(get_db)):
    return db.query(Skill).order_by(Skill.category.asc(), Skill.name.asc()).all()


@router.get("/talent", response_model=list[ProfileCardResponse])
def discover_talent(
    search: str | None = Query(default=None, max_length=100),
    skill: str | None = Query(default=None, max_length=100),
    department: str | None = Query(default=None, max_length=100),
    academic_year: str | None = Query(default=None, max_length=50),
    proficiency: Literal["beginner", "intermediate", "advanced"] | None = None,
    interest: str | None = Query(default=None, max_length=100),
    sort: Literal["name", "skills", "availability"] = "name",
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    query = db.query(Profile)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(or_(
            Profile.name.ilike(pattern),
            Profile.department.ilike(pattern),
            Profile.branch.ilike(pattern),
            Profile.bio.ilike(pattern),
            Profile.student_skills.any(StudentSkill.skill.has(Skill.name.ilike(pattern))),
        ))
    if skill:
        query = query.filter(Profile.student_skills.any(
            StudentSkill.skill.has(Skill.name.ilike(f"%{skill.strip()}%"))
        ))
    if department:
        query = query.filter(Profile.department.ilike(department.strip()))
    if academic_year:
        query = query.filter(Profile.academic_year.ilike(academic_year.strip()))
    if interest:
        query = query.filter(func.lower(cast(Profile.interests, String)).like(f"%{interest.strip().lower()}%"))
    if proficiency:
        bounds = {"beginner": (1, 2), "intermediate": (3, 3), "advanced": (4, 5)}
        low, high = bounds[proficiency]
        query = query.filter(Profile.student_skills.any(
            (StudentSkill.proficiency >= low) & (StudentSkill.proficiency <= high)
        ))

    profiles = query.offset(offset).limit(limit).all()
    if sort == "skills":
        profiles.sort(key=lambda profile: (-len(profile.student_skills), profile.name.casefold()))
    elif sort == "availability":
        profiles.sort(key=lambda profile: (profile.availability.casefold(), profile.name.casefold()))
    else:
        profiles.sort(key=lambda profile: profile.name.casefold())
    return [serialize_profile(profile) for profile in profiles]


@router.get("/talent/{student_id}", response_model=ProfileCardResponse)
def get_talent_profile(student_id: str, db: Session = Depends(get_db)):
    profile = db.query(Profile).filter(Profile.id == student_id).first()
    if profile is None:
        raise HTTPException(status_code=404, detail="Student profile not found.")
    return serialize_profile(profile)


@router.get("/graph", response_model=GraphResponse)
def talent_graph(db: Session = Depends(get_db)):
    profiles = db.query(Profile).all()
    skills = db.query(Skill).all()
    projects = db.query(Project).all()
    nodes: list[dict] = []
    edges: list[dict] = []

    def connect(source: str, target: str, relation: str) -> None:
        edges.append({
            "id": f"edge-{source}-{target}-{relation}",
            "source": source,
            "target": target,
            "relation": relation,
            "label": relation.replace("_", " "),
        })

    for profile in profiles:
        student_id = f"student:{profile.id}"
        nodes.append({
            "id": student_id,
            "kind": "student",
            "name": profile.name,
            "department": profile.department,
            "academic_year": profile.academic_year,
            "availability": profile.availability,
            "is_demo": profile.is_demo,
            "interests": profile.interests or [],
            "preferred_roles": profile.preferred_roles or [],
            "skills": [
                {"name": link.skill.name, "proficiency": link.proficiency}
                for link in profile.student_skills
            ],
        })
        for link in profile.student_skills:
            connect(student_id, f"skill:{link.skill_id}", "has_skill")
        for interest in profile.interests or []:
            interest_id = f"interest:{interest.casefold().strip()}"
            if not any(node["id"] == interest_id for node in nodes):
                nodes.append({"id": interest_id, "kind": "interest", "name": interest})
            connect(student_id, interest_id, "interested_in")
        for membership in profile.project_memberships:
            connect(student_id, f"project:{membership.project_id}", "member_of")

    for skill in skills:
        nodes.append({
            "id": f"skill:{skill.id}",
            "kind": "skill",
            "name": skill.name,
            "category": skill.category,
        })

    for project in projects:
        nodes.append({
            "id": f"project:{project.id}",
            "kind": "project",
            "name": project.title,
            "category": project.category,
            "description": project.description,
            "is_demo": project.is_demo,
            "required_skills": [
                {"name": requirement.skill.name, "importance": requirement.importance}
                for requirement in project.requirements
            ],
        })
        for requirement in project.requirements:
            connect(f"project:{project.id}", f"skill:{requirement.skill_id}", "requires")

    demo_only = all(node.get("is_demo", True) for node in nodes)
    return {
        "nodes": nodes,
        "edges": edges,
        "data_source": "Demo Data" if demo_only else "Demo Data + Guest Workspace",
    }
