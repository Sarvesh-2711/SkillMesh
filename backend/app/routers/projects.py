from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Profile, Project, ProjectMember, ProjectRequirement, Skill, Team, TeamMember
from ..schemas import (
    ProjectCreateRequest,
    ProjectResponse,
    TeamCreateRequest,
    TeamAnalysisRequest,
    TeamMemberAddRequest,
    TeamMemberUpdateRequest,
    TeamResponse,
    TeamUpdateRequest,
)
from ..services.matching import analyze_team, recommend
from ..services.collaboration import get_team, serialize_team, validate_project


router = APIRouter(prefix="/api", tags=["projects and teams"])


def _project_response(project: Project) -> dict:
    return {
        "id": project.id,
        "title": project.title,
        "description": project.description,
        "category": project.category,
        "team_size": project.team_size,
        "deadline": project.deadline,
        "is_demo": project.is_demo,
        "required_skills": [
            {"name": item.skill.name, "importance": item.importance}
            for item in project.requirements
        ],
    }


def _find_or_create_skill(db: Session, name: str, category: str) -> Skill:
    skill = db.query(Skill).filter(func.lower(Skill.name) == name.casefold()).first()
    if skill is None:
        skill = Skill(name=name, category=category)
        db.add(skill)
        db.flush()
    return skill


@router.get("/projects", response_model=list[ProjectResponse])
def list_projects(db: Session = Depends(get_db)):
    projects = db.query(Project).order_by(Project.is_demo.desc(), Project.title.asc()).all()
    return [_project_response(project) for project in projects]


@router.post("/projects", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
def create_project(payload: ProjectCreateRequest, db: Session = Depends(get_db)):
    project = Project(
        title=payload.title.strip(),
        description=payload.description.strip(),
        category=payload.category.strip(),
        team_size=payload.team_size,
        deadline=payload.deadline,
        is_demo=False,
    )
    db.add(project)
    db.flush()
    for requirement in payload.required_skills:
        skill = _find_or_create_skill(db, requirement.name, payload.category)
        db.add(ProjectRequirement(
            project_id=project.id,
            skill_id=skill.id,
            importance=requirement.importance,
        ))
    db.commit()
    db.refresh(project)
    return _project_response(project)


def _resolve_members(db: Session, member_ids: list[str]) -> list[Profile]:
    members = db.query(Profile).filter(Profile.id.in_(member_ids)).all()
    member_map = {member.id: member for member in members}
    missing_ids = [member_id for member_id in member_ids if member_id not in member_map]
    if missing_ids:
        raise HTTPException(status_code=404, detail=f"Student profile not found: {', '.join(missing_ids)}")
    return [member_map[member_id] for member_id in member_ids]


@router.get("/teams", response_model=list[TeamResponse])
def list_teams(db: Session = Depends(get_db)):
    teams = db.query(Team).order_by(Team.created_at.desc()).all()
    return [serialize_team(db, team) for team in teams]


@router.get("/teams/{team_id}", response_model=TeamResponse)
def team_detail(team_id: str, db: Session = Depends(get_db)):
    return serialize_team(db, get_team(db, team_id))


@router.put("/teams/{team_id}", response_model=TeamResponse)
def update_team(team_id: str, payload: TeamUpdateRequest, db: Session = Depends(get_db)):
    team = get_team(db, team_id)
    if "name" in payload.model_fields_set and payload.name is not None:
        team.name = payload.name.strip()
    if "description" in payload.model_fields_set and payload.description is not None:
        team.description = payload.description.strip()
    if "project_id" in payload.model_fields_set:
        validate_project(db, payload.project_id)
        team.project_id = payload.project_id
    if payload.required_skills is not None:
        project = validate_project(db, team.project_id)
        team.required_skills = [item.model_dump() for item in payload.required_skills]
        if project and not team.required_skills:
            team.required_skills = [
                {"name": item.skill.name, "importance": item.importance}
                for item in project.requirements
            ]
    db.commit()
    db.refresh(team)
    return serialize_team(db, team)


@router.post("/teams/{team_id}/members", response_model=TeamResponse, status_code=status.HTTP_200_OK)
def add_team_member(team_id: str, payload: TeamMemberAddRequest, db: Session = Depends(get_db)):
    team = get_team(db, team_id)
    profile = db.get(Profile, payload.profile_id)
    if profile is None:
        raise HTTPException(status_code=404, detail="Student profile not found.")
    if any(member.profile_id == profile.id for member in team.members):
        raise HTTPException(status_code=409, detail="This student is already a team member.")
    if len(team.members) >= 10:
        raise HTTPException(status_code=409, detail="A guest team can have at most 10 members.")
    db.add(TeamMember(team_id=team.id, profile_id=profile.id, role=payload.role))
    db.commit()
    db.refresh(team)
    return serialize_team(db, team)


@router.put("/teams/{team_id}/members/{profile_id}", response_model=TeamResponse)
def update_team_member_role(
    team_id: str,
    profile_id: str,
    payload: TeamMemberUpdateRequest,
    db: Session = Depends(get_db),
):
    team = get_team(db, team_id)
    member = db.query(TeamMember).filter(
        TeamMember.team_id == team.id,
        TeamMember.profile_id == profile_id,
    ).first()
    if member is None:
        raise HTTPException(status_code=404, detail="Team member not found.")
    member.role = payload.role
    db.commit()
    db.refresh(team)
    return serialize_team(db, team)


@router.delete("/teams/{team_id}/members/{profile_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_team_member(team_id: str, profile_id: str, db: Session = Depends(get_db)):
    team = get_team(db, team_id)
    member = db.query(TeamMember).filter(
        TeamMember.team_id == team.id,
        TeamMember.profile_id == profile_id,
    ).first()
    if member is None:
        raise HTTPException(status_code=404, detail="Team member not found.")
    db.delete(member)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/teams/analyze")
def analyze_team_route(payload: TeamAnalysisRequest, db: Session = Depends(get_db)):
    profiles = _resolve_members(db, payload.member_ids)
    required = [item.model_dump() for item in payload.required_skills]
    analysis = analyze_team(profiles, required)
    selected_ids = set(payload.member_ids)
    additional = db.query(Profile).filter(~Profile.id.in_(selected_ids)).all()
    if additional and required:
        suggestions = recommend(
            additional,
            required,
            "Team skill coverage",
            "",
            "General",
            min(3, len(additional)),
        )["individual_matches"][:3]
    else:
        suggestions = []
    analysis["recommended_additional_members"] = suggestions
    analysis["team_members"] = [
        {"id": profile.id, "name": profile.name, "department": profile.department}
        for profile in profiles
    ]
    return analysis


@router.post("/teams", response_model=TeamResponse, status_code=status.HTTP_201_CREATED)
def create_team(payload: TeamCreateRequest, db: Session = Depends(get_db)):
    profiles = _resolve_members(db, payload.member_ids)
    unexpected_roles = set(payload.member_roles) - set(payload.member_ids)
    if unexpected_roles:
        raise HTTPException(status_code=422, detail="Member roles may only be set for selected team members.")
    project = None
    if payload.project_id:
        project = db.query(Project).filter(Project.id == payload.project_id).first()
        if project is None:
            raise HTTPException(status_code=404, detail="Project not found.")

    requirements = [item.model_dump() for item in payload.required_skills]
    if not requirements and project:
        requirements = [
            {"name": item.skill.name, "importance": item.importance}
            for item in project.requirements
        ]
    team = Team(
        name=payload.name.strip(),
        description=payload.description.strip(),
        project_id=payload.project_id,
        required_skills=requirements,
        is_demo=False,
    )
    db.add(team)
    db.flush()
    db.add_all(
        TeamMember(
            team_id=team.id,
            profile_id=profile.id,
            role=payload.member_roles.get(profile.id, "Other"),
        )
        for profile in profiles
    )
    if project:
        existing_ids = {member.profile_id for member in project.members}
        db.add_all(
            ProjectMember(project_id=project.id, profile_id=profile.id, role="Team member")
            for profile in profiles if profile.id not in existing_ids
        )
    db.commit()
    db.refresh(team)
    return serialize_team(db, team)

