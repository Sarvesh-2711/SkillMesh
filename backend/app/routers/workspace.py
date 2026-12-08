from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    ActionItem,
    Meeting,
    Opportunity,
    Profile,
    Project,
    Skill,
    StudentSkill,
    Team,
)


router = APIRouter(prefix="/api", tags=["workspace"])


@router.get("/search")
def search_workspace(
    q: str = Query(min_length=2, max_length=100),
    limit: int = Query(default=10, ge=1, le=30),
    db: Session = Depends(get_db),
):
    term = q.strip()
    pattern = f"%{term}%"
    results: list[dict[str, str]] = []

    profiles = (
        db.query(Profile)
        .filter(or_(
            Profile.name.ilike(pattern),
            Profile.department.ilike(pattern),
            Profile.branch.ilike(pattern),
            Profile.student_skills.any(StudentSkill.skill.has(Skill.name.ilike(pattern))),
        ))
        .order_by(Profile.name.asc())
        .limit(limit)
        .all()
    )
    results.extend({
        "type": "student",
        "title": profile.name,
        "subtitle": f"{profile.department} · {profile.academic_year}",
        "path": "/discover-talent",
        "id": profile.id,
    } for profile in profiles)

    projects = (
        db.query(Project)
        .filter(or_(Project.title.ilike(pattern), Project.description.ilike(pattern), Project.category.ilike(pattern)))
        .order_by(Project.title.asc())
        .limit(limit)
        .all()
    )
    results.extend({
        "type": "project",
        "title": project.title,
        "subtitle": f"{project.category} project",
        "path": "/project-matcher",
        "id": project.id,
    } for project in projects)

    opportunities = (
        db.query(Opportunity)
        .filter(Opportunity.status == "open")
        .filter(or_(Opportunity.title.ilike(pattern), Opportunity.company.ilike(pattern), Opportunity.description.ilike(pattern)))
        .order_by(Opportunity.title.asc())
        .limit(limit)
        .all()
    )
    results.extend({
        "type": "opportunity",
        "title": opportunity.title,
        "subtitle": f"{opportunity.job_type} · {opportunity.company}",
        "path": "/opportunity-radar",
        "id": opportunity.id,
    } for opportunity in opportunities)

    meetings = (
        db.query(Meeting)
        .filter(Meeting.title.ilike(pattern))
        .order_by(Meeting.starts_at.desc())
        .limit(limit)
        .all()
    )
    results.extend({
        "type": "meeting",
        "title": meeting.title,
        "subtitle": "Collaboration meeting",
        "path": "/meet-collaborate",
        "id": meeting.id,
    } for meeting in meetings)

    teams = (
        db.query(Team)
        .filter(or_(Team.name.ilike(pattern), Team.description.ilike(pattern)))
        .order_by(Team.name.asc())
        .limit(limit)
        .all()
    )
    results.extend({
        "type": "team",
        "title": team.name,
        "subtitle": "Collaboration team",
        "path": "/meet-collaborate",
        "id": team.id,
    } for team in teams)

    action_items = (
        db.query(ActionItem)
        .filter(ActionItem.title.ilike(pattern))
        .order_by(ActionItem.created_at.desc())
        .limit(limit)
        .all()
    )
    results.extend({
        "type": "action item",
        "title": item.title,
        "subtitle": f"Action item · {item.status}",
        "path": "/meet-collaborate",
        "id": item.id,
    } for item in action_items)

    return {
        "query": term,
        "results": sorted(results, key=lambda item: (item["title"].casefold(), item["type"]))[:limit],
    }


@router.get("/analytics/skills")
def skills_analytics(db: Session = Depends(get_db)):
    distribution = (
        db.query(
            Skill.name,
            Skill.category,
            func.count(StudentSkill.id).label("student_count"),
            func.avg(StudentSkill.proficiency).label("average_proficiency"),
        )
        .outerjoin(StudentSkill, StudentSkill.skill_id == Skill.id)
        .group_by(Skill.id)
        .order_by(func.count(StudentSkill.id).desc(), Skill.name.asc())
        .all()
    )
    categories = (
        db.query(Skill.category, func.count(Skill.id).label("skill_count"))
        .group_by(Skill.category)
        .order_by(func.count(Skill.id).desc(), Skill.category.asc())
        .all()
    )
    departments = (
        db.query(Profile.department, func.count(Profile.id).label("profile_count"))
        .group_by(Profile.department)
        .order_by(func.count(Profile.id).desc(), Profile.department.asc())
        .all()
    )
    return {
        "skill_distribution": [
            {
                "name": name,
                "category": category,
                "students": count,
                "average_proficiency": round(average, 2) if average is not None else None,
            }
            for name, category, count, average in distribution
        ],
        "category_distribution": [
            {"category": category, "skills": count}
            for category, count in categories
        ],
        "department_distribution": [
            {"department": department, "profiles": count}
            for department, count in departments
        ],
        "totals": {
            "profiles": db.query(Profile).count(),
            "demo_profiles": db.query(Profile).filter(Profile.is_demo.is_(True)).count(),
            "skills": db.query(Skill).count(),
            "projects": db.query(Project).count(),
            "opportunities": db.query(Opportunity).filter(Opportunity.status == "open").count(),
            "teams": db.query(Team).count(),
            "meetings": db.query(Meeting).count(),
            "action_items": db.query(ActionItem).count(),
        },
        "data_source": "Live workspace database snapshot; individual entries remain labeled as demo where applicable.",
    }
