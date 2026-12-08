import os
import secrets
from datetime import datetime, timezone
from typing import Any
from urllib.parse import quote, urlparse

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..models import (
    Meeting,
    MeetingAgendaItem,
    MeetingDecision,
    MeetingNotes,
    Profile,
    Project,
    Team,
)
from .matching import analyze_team


def utc_naive(value: datetime) -> datetime:
    if value.tzinfo is None or value.utcoffset() is None:
        raise HTTPException(status_code=422, detail="A timezone-aware timestamp is required.")
    return value.astimezone(timezone.utc).replace(tzinfo=None)


def generate_jitsi_room() -> tuple[str, str, str]:
    base_url = os.getenv("JITSI_BASE_URL", "https://meet.jit.si").rstrip("/")
    parsed = urlparse(base_url)
    if parsed.scheme not in {"https", "http"} or not parsed.netloc:
        raise RuntimeError("JITSI_BASE_URL must be an absolute http(s) URL.")
    room_name = f"SkillMesh-{secrets.token_urlsafe(24)}"
    return room_name, f"{base_url}/{quote(room_name, safe='')}", base_url


def _agenda_item(item: MeetingAgendaItem, owner_name: str | None = None) -> dict[str, Any]:
    return {
        "id": item.id,
        "meeting_id": item.meeting_id,
        "title": item.title,
        "description": item.description,
        "owner_profile_id": item.owner_profile_id,
        "owner_name": owner_name,
        "estimated_minutes": item.estimated_minutes,
        "sort_order": item.sort_order,
        "completed": item.completed,
    }


def serialize_meeting(db: Session, meeting: Meeting) -> dict[str, Any]:
    project = db.get(Project, meeting.project_id) if meeting.project_id else None
    participants = []
    participant_ids = []
    for participant in meeting.participants:
        profile = participant.profile
        participant_ids.append(profile.id)
        participants.append({
            "id": profile.id,
            "name": profile.name,
            "department": profile.department,
            "role": participant.role,
        })

    agenda_items = []
    for item in meeting.agenda_items:
        owner = db.get(Profile, item.owner_profile_id) if item.owner_profile_id else None
        agenda_items.append(_agenda_item(item, owner.name if owner else None))

    notes = meeting.notes
    decisions = []
    for decision in meeting.decisions:
        owner = db.get(Profile, decision.owner_profile_id) if decision.owner_profile_id else None
        decisions.append({
            "id": decision.id,
            "meeting_id": decision.meeting_id,
            "text": decision.text,
            "owner_profile_id": decision.owner_profile_id,
            "owner_name": owner.name if owner else None,
            "created_at": decision.created_at.replace(tzinfo=timezone.utc),
        })

    start = meeting.starts_at.replace(tzinfo=timezone.utc) if meeting.starts_at.tzinfo is None else meeting.starts_at.astimezone(timezone.utc)
    base_url = os.getenv("JITSI_BASE_URL", "https://meet.jit.si").rstrip("/")
    provider = "Jitsi Meet" if urlparse(base_url).hostname == "meet.jit.si" else "Configured Jitsi instance"
    return {
        "id": meeting.id,
        "title": meeting.title,
        "description": meeting.description,
        "project_id": meeting.project_id,
        "project_title": project.title if project else None,
        "starts_at": start,
        "timezone": meeting.timezone or "UTC",
        "duration_minutes": meeting.duration_minutes,
        "meeting_type": meeting.meeting_type or "General Meeting",
        "status": meeting.status,
        "room_name": meeting.room_name,
        "room_url": meeting.room_url,
        "provider": provider,
        "is_demo": meeting.is_demo,
        "participant_ids": participant_ids,
        "participants": participants,
        "agenda_items": agenda_items,
        "notes": {
            "markdown": notes.markdown,
            "manual_summary": notes.manual_summary,
            "updated_at": notes.updated_at.replace(tzinfo=timezone.utc),
            "summary_source": "manual",
        } if notes else None,
        "decisions": decisions,
    }


def serialize_team(db: Session, team: Team) -> dict[str, Any]:
    profiles = [member.profile for member in team.members]
    members = [
        {
            "id": profile.id,
            "name": profile.name,
            "department": profile.department,
            "academic_year": profile.academic_year,
            "role": member.role,
            "is_demo": profile.is_demo,
            "skills": [
                {"name": skill.skill.name, "category": skill.skill.category, "proficiency": skill.proficiency}
                for skill in profile.student_skills
            ],
        }
        for member, profile in zip(team.members, profiles)
    ]
    project = db.get(Project, team.project_id) if team.project_id else None
    analysis = None
    if profiles and team.required_skills:
        analysis = analyze_team(profiles, team.required_skills)
    return {
        "id": team.id,
        "name": team.name,
        "description": team.description,
        "project_id": team.project_id,
        "project_title": project.title if project else None,
        "member_ids": [profile.id for profile in profiles],
        "members": members,
        "required_skills": team.required_skills or [],
        "created_at": team.created_at.isoformat(),
        "is_demo": team.is_demo,
        "skill_analysis": analysis,
    }


def get_meeting(db: Session, meeting_id: str) -> Meeting:
    meeting = db.get(Meeting, meeting_id)
    if meeting is None:
        raise HTTPException(status_code=404, detail="Meeting not found.")
    return meeting


def get_team(db: Session, team_id: str) -> Team:
    team = db.get(Team, team_id)
    if team is None:
        raise HTTPException(status_code=404, detail="Team not found.")
    return team


def validate_profiles(db: Session, profile_ids: list[str]) -> dict[str, Profile]:
    profiles = db.query(Profile).filter(Profile.id.in_(set(profile_ids))).all() if profile_ids else []
    found = {profile.id: profile for profile in profiles}
    missing = [profile_id for profile_id in profile_ids if profile_id not in found]
    if missing:
        raise HTTPException(status_code=404, detail=f"Student profile not found: {', '.join(missing)}")
    return found


def validate_project(db: Session, project_id: str | None) -> Project | None:
    if project_id is None:
        return None
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    return project
