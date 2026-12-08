from datetime import date, datetime, time, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    ActionItem,
    Meeting,
    MeetingAgendaItem,
    MeetingDecision,
    MeetingNotes,
    MeetingParticipant,
    Notification,
    Profile,
    Project,
    Team,
    TeamInvitation,
    TeamMember,
)
from ..schemas import (
    ActionItemCreateRequest,
    ActionItemUpdateRequest,
    AgendaItemInput,
    AgendaItemUpdateRequest,
    AgendaReorderRequest,
    InvitationResponse,
    MeetingCreateRequest,
    MeetingDecisionCreateRequest,
    MeetingNotesUpdateRequest,
    MeetingResponse,
    MeetingUpdateRequest,
    NotificationResponse,
    TeamInvitationCreateRequest,
)
from ..services.collaboration import (
    _agenda_item,
    generate_jitsi_room,
    get_meeting,
    get_team,
    serialize_meeting,
    utc_naive,
    validate_profiles,
    validate_project,
)


router = APIRouter(prefix="/api", tags=["collaboration"])


def _notify(
    db: Session,
    kind: str,
    title: str,
    message: str,
    related_type: str | None = None,
    related_id: str | None = None,
) -> None:
    db.add(Notification(
        kind=kind,
        title=title,
        message=message,
        related_type=related_type,
        related_id=related_id,
    ))


def _validate_meeting_participants(db: Session, profile_ids: list[str]) -> dict[str, Profile]:
    return validate_profiles(db, profile_ids)


def _set_meeting_participants(meeting: Meeting, profile_map: dict[str, Profile]) -> None:
    existing = {participant.profile_id: participant for participant in meeting.participants}
    for profile_id in set(existing) - set(profile_map):
        meeting.participants.remove(existing[profile_id])
    for profile_id in profile_map:
        if profile_id not in existing:
            meeting.participants.append(MeetingParticipant(profile_id=profile_id))


def _validate_action_references(
    db: Session,
    assigned_profile_id: str | None,
    meeting_id: str | None,
    project_id: str | None,
) -> None:
    if assigned_profile_id and db.get(Profile, assigned_profile_id) is None:
        raise HTTPException(status_code=404, detail="Assigned student profile not found.")
    if meeting_id:
        get_meeting(db, meeting_id)
    if project_id:
        validate_project(db, project_id)


def _action_item_response(db: Session, item: ActionItem) -> dict:
    profile = db.get(Profile, item.assigned_profile_id) if item.assigned_profile_id else None
    meeting = db.get(Meeting, item.meeting_id) if item.meeting_id else None
    project = db.get(Project, item.project_id) if item.project_id else None
    return {
        "id": item.id,
        "title": item.title,
        "description": item.description,
        "assigned_profile_id": item.assigned_profile_id,
        "assigned_member_name": profile.name if profile else None,
        "due_date": item.due_date,
        "priority": item.priority,
        "status": item.status,
        "meeting_id": item.meeting_id,
        "meeting_title": meeting.title if meeting else None,
        "project_id": item.project_id,
        "project_title": project.title if project else None,
        "created_at": item.created_at.replace(tzinfo=timezone.utc),
        "updated_at": item.updated_at.replace(tzinfo=timezone.utc),
    }


def _invitation_response(invitation: TeamInvitation) -> dict:
    return {
        "id": invitation.id,
        "team_id": invitation.team_id,
        "team_name": invitation.team.name,
        "profile_id": invitation.profile_id,
        "profile_name": invitation.profile.name,
        "role": invitation.role,
        "status": invitation.status,
        "guest_simulation": invitation.guest_simulation,
        "created_at": invitation.created_at.replace(tzinfo=timezone.utc),
    }


@router.get("/meetings", response_model=list[MeetingResponse])
def list_meetings(
    project_id: str | None = None,
    meeting_status: Literal["scheduled", "cancelled", "completed"] | None = Query(default=None, alias="status"),
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    db: Session = Depends(get_db),
):
    query = db.query(Meeting)
    if project_id:
        query = query.filter(Meeting.project_id == project_id)
    if meeting_status:
        query = query.filter(Meeting.status == meeting_status)
    if start_at:
        query = query.filter(Meeting.starts_at >= utc_naive(start_at))
    if end_at:
        query = query.filter(Meeting.starts_at <= utc_naive(end_at))
    meetings = query.order_by(Meeting.starts_at.desc()).limit(500).all()
    return [serialize_meeting(db, meeting) for meeting in meetings]


@router.post("/meetings", response_model=MeetingResponse, status_code=status.HTTP_201_CREATED)
def create_meeting(payload: MeetingCreateRequest, db: Session = Depends(get_db)):
    validate_project(db, payload.project_id)
    profile_map = _validate_meeting_participants(db, payload.participant_ids)
    for item in payload.agenda_items:
        if item.owner_profile_id and item.owner_profile_id not in profile_map:
            if db.get(Profile, item.owner_profile_id) is None:
                raise HTTPException(status_code=404, detail="Agenda owner profile not found.")
    room_name, room_url, _ = generate_jitsi_room()
    meeting = Meeting(
        title=payload.title.strip(),
        description=payload.description.strip(),
        project_id=payload.project_id,
        starts_at=utc_naive(payload.starts_at),
        timezone=payload.timezone,
        duration_minutes=payload.duration_minutes,
        meeting_type=payload.meeting_type,
        room_name=room_name,
        room_url=room_url,
        status="completed" if payload.record_history else "scheduled",
        is_demo=False,
    )
    for profile_id, profile in profile_map.items():
        meeting.participants.append(MeetingParticipant(profile_id=profile_id))
    meeting.agenda_items.extend(
        MeetingAgendaItem(
            title=item.title.strip(),
            description=item.description.strip(),
            owner_profile_id=item.owner_profile_id,
            estimated_minutes=item.estimated_minutes,
            sort_order=index,
        )
        for index, item in enumerate(payload.agenda_items)
    )
    db.add(meeting)
    db.flush()
    _notify(db, "meeting.created", "Meeting scheduled", f"{meeting.title} was added to the guest workspace.", "meeting", meeting.id)
    db.commit()
    db.refresh(meeting)
    return serialize_meeting(db, meeting)


@router.get("/meetings/{meeting_id}", response_model=MeetingResponse)
def meeting_detail(meeting_id: str, db: Session = Depends(get_db)):
    return serialize_meeting(db, get_meeting(db, meeting_id))


@router.put("/meetings/{meeting_id}", response_model=MeetingResponse)
def update_meeting(meeting_id: str, payload: MeetingUpdateRequest, db: Session = Depends(get_db)):
    meeting = get_meeting(db, meeting_id)
    if meeting.status == "cancelled":
        raise HTTPException(status_code=409, detail="A cancelled meeting cannot be edited.")
    fields = payload.model_fields_set
    if "project_id" in fields:
        validate_project(db, payload.project_id)
        meeting.project_id = payload.project_id
    if "participant_ids" in fields and payload.participant_ids is not None:
        profile_map = _validate_meeting_participants(db, payload.participant_ids)
        _set_meeting_participants(meeting, profile_map)
    for field in ("title", "description", "timezone", "duration_minutes", "meeting_type"):
        value = getattr(payload, field)
        if field in fields and value is not None:
            setattr(meeting, field, value.strip() if field in {"title", "description"} else value)
    if payload.starts_at is not None:
        meeting.starts_at = utc_naive(payload.starts_at)
    db.commit()
    db.refresh(meeting)
    _notify(db, "meeting.updated", "Meeting updated", f"{meeting.title} was updated.", "meeting", meeting.id)
    db.commit()
    return serialize_meeting(db, meeting)


@router.delete("/meetings/{meeting_id}", status_code=status.HTTP_204_NO_CONTENT)
def cancel_meeting(meeting_id: str, db: Session = Depends(get_db)):
    meeting = get_meeting(db, meeting_id)
    if meeting.status == "completed":
        raise HTTPException(status_code=409, detail="A completed meeting is part of meeting history and cannot be cancelled.")
    if meeting.status != "cancelled":
        meeting.status = "cancelled"
        _notify(db, "meeting.cancelled", "Meeting cancelled", f"{meeting.title} was cancelled.", "meeting", meeting.id)
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/meetings/{meeting_id}/agenda")
def get_meeting_agenda(meeting_id: str, db: Session = Depends(get_db)):
    meeting = get_meeting(db, meeting_id)
    result = []
    for item in meeting.agenda_items:
        owner = db.get(Profile, item.owner_profile_id) if item.owner_profile_id else None
        result.append(_agenda_item(item, owner.name if owner else None))
    return result


@router.post("/meetings/{meeting_id}/agenda", status_code=status.HTTP_201_CREATED)
def add_meeting_agenda_item(meeting_id: str, payload: AgendaItemInput, db: Session = Depends(get_db)):
    meeting = get_meeting(db, meeting_id)
    if payload.owner_profile_id and db.get(Profile, payload.owner_profile_id) is None:
        raise HTTPException(status_code=404, detail="Agenda owner profile not found.")
    if len(meeting.agenda_items) >= 30:
        raise HTTPException(status_code=409, detail="A meeting agenda can have at most 30 items.")
    item = MeetingAgendaItem(
        meeting_id=meeting.id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        owner_profile_id=payload.owner_profile_id,
        estimated_minutes=payload.estimated_minutes,
        sort_order=len(meeting.agenda_items),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    owner = db.get(Profile, item.owner_profile_id) if item.owner_profile_id else None
    return _agenda_item(item, owner.name if owner else None)


@router.put("/meetings/{meeting_id}/agenda/order")
def reorder_meeting_agenda(meeting_id: str, payload: AgendaReorderRequest, db: Session = Depends(get_db)):
    meeting = get_meeting(db, meeting_id)
    items = meeting.agenda_items
    if set(payload.item_ids) != {item.id for item in items}:
        raise HTTPException(status_code=422, detail="The new order must contain every agenda item exactly once.")
    by_id = {item.id: item for item in items}
    for index, item_id in enumerate(payload.item_ids):
        by_id[item_id].sort_order = index
    db.commit()
    return get_meeting_agenda(meeting_id, db)


@router.put("/meetings/{meeting_id}/agenda/{item_id}")
def update_meeting_agenda_item(
    meeting_id: str,
    item_id: str,
    payload: AgendaItemUpdateRequest,
    db: Session = Depends(get_db),
):
    get_meeting(db, meeting_id)
    item = db.query(MeetingAgendaItem).filter(
        MeetingAgendaItem.id == item_id,
        MeetingAgendaItem.meeting_id == meeting_id,
    ).first()
    if item is None:
        raise HTTPException(status_code=404, detail="Agenda item not found.")
    if payload.owner_profile_id and db.get(Profile, payload.owner_profile_id) is None:
        raise HTTPException(status_code=404, detail="Agenda owner profile not found.")
    for field in payload.model_fields_set:
        value = getattr(payload, field)
        if field in {"title", "description"} and value is not None:
            value = value.strip()
        setattr(item, field, value)
    db.commit()
    db.refresh(item)
    owner = db.get(Profile, item.owner_profile_id) if item.owner_profile_id else None
    return _agenda_item(item, owner.name if owner else None)


@router.delete("/meetings/{meeting_id}/agenda/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_meeting_agenda_item(meeting_id: str, item_id: str, db: Session = Depends(get_db)):
    get_meeting(db, meeting_id)
    item = db.query(MeetingAgendaItem).filter(
        MeetingAgendaItem.id == item_id,
        MeetingAgendaItem.meeting_id == meeting_id,
    ).first()
    if item is None:
        raise HTTPException(status_code=404, detail="Agenda item not found.")
    db.delete(item)
    db.flush()
    remaining = db.query(MeetingAgendaItem).filter(
        MeetingAgendaItem.meeting_id == meeting_id,
    ).order_by(MeetingAgendaItem.sort_order).all()
    for index, agenda_item in enumerate(remaining):
        agenda_item.sort_order = index
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/meetings/{meeting_id}/notes")
def get_meeting_notes(meeting_id: str, db: Session = Depends(get_db)):
    meeting = get_meeting(db, meeting_id)
    if meeting.notes is None:
        return {
            "meeting_id": meeting.id,
            "markdown": "",
            "manual_summary": "",
            "updated_at": None,
            "summary_source": "manual",
        }
    return {
        "meeting_id": meeting.id,
        "markdown": meeting.notes.markdown,
        "manual_summary": meeting.notes.manual_summary,
        "updated_at": meeting.notes.updated_at.replace(tzinfo=timezone.utc),
        "summary_source": "manual",
    }


@router.put("/meetings/{meeting_id}/notes")
def save_meeting_notes(meeting_id: str, payload: MeetingNotesUpdateRequest, db: Session = Depends(get_db)):
    meeting = get_meeting(db, meeting_id)
    notes = meeting.notes
    if notes is None:
        notes = MeetingNotes(meeting_id=meeting.id)
        db.add(notes)
    notes.markdown = payload.markdown
    notes.manual_summary = payload.manual_summary
    db.commit()
    db.refresh(notes)
    return get_meeting_notes(meeting_id, db)


@router.get("/meetings/{meeting_id}/decisions")
def list_meeting_decisions(meeting_id: str, db: Session = Depends(get_db)):
    meeting = get_meeting(db, meeting_id)
    return serialize_meeting(db, meeting)["decisions"]


@router.post("/meetings/{meeting_id}/decisions", status_code=status.HTTP_201_CREATED)
def create_meeting_decision(meeting_id: str, payload: MeetingDecisionCreateRequest, db: Session = Depends(get_db)):
    meeting = get_meeting(db, meeting_id)
    if payload.owner_profile_id and db.get(Profile, payload.owner_profile_id) is None:
        raise HTTPException(status_code=404, detail="Decision owner profile not found.")
    decision = MeetingDecision(
        meeting_id=meeting.id,
        text=payload.text.strip(),
        owner_profile_id=payload.owner_profile_id,
    )
    db.add(decision)
    db.flush()
    _notify(db, "meeting.decision", "Decision recorded", f"A decision was recorded for {meeting.title}.", "meeting", meeting.id)
    db.commit()
    db.refresh(decision)
    return next(
        item for item in serialize_meeting(db, meeting)["decisions"]
        if item["id"] == decision.id
    )


@router.get("/action-items")
def list_action_items(
    status_filter: Literal["To Do", "In Progress", "Completed", "Blocked"] | None = Query(default=None, alias="status"),
    priority: Literal["Low", "Medium", "High", "Urgent"] | None = None,
    member_id: str | None = None,
    due_before: date | None = None,
    due_after: date | None = None,
    project_id: str | None = None,
    db: Session = Depends(get_db),
):
    query = db.query(ActionItem)
    if status_filter:
        query = query.filter(ActionItem.status == status_filter)
    if priority:
        query = query.filter(ActionItem.priority == priority)
    if member_id:
        query = query.filter(ActionItem.assigned_profile_id == member_id)
    if due_before:
        query = query.filter(ActionItem.due_date <= due_before)
    if due_after:
        query = query.filter(ActionItem.due_date >= due_after)
    if project_id:
        query = query.filter(ActionItem.project_id == project_id)
    return [_action_item_response(db, item) for item in query.order_by(ActionItem.due_date.asc().nullslast(), ActionItem.created_at.desc()).limit(500).all()]


@router.post("/action-items", status_code=status.HTTP_201_CREATED)
def create_action_item(payload: ActionItemCreateRequest, db: Session = Depends(get_db)):
    _validate_action_references(db, payload.assigned_profile_id, payload.meeting_id, payload.project_id)
    item = ActionItem(**payload.model_dump())
    db.add(item)
    db.flush()
    _notify(db, "action.created", "Action item created", f"{item.title} was added to the guest workspace.", "action_item", item.id)
    db.commit()
    db.refresh(item)
    return _action_item_response(db, item)


@router.put("/action-items/{task_id}")
def update_action_item(task_id: str, payload: ActionItemUpdateRequest, db: Session = Depends(get_db)):
    item = db.get(ActionItem, task_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Action item not found.")
    changes = payload.model_dump(exclude_unset=True)
    _validate_action_references(
        db,
        changes.get("assigned_profile_id", item.assigned_profile_id),
        changes.get("meeting_id", item.meeting_id),
        changes.get("project_id", item.project_id),
    )
    for field, value in changes.items():
        setattr(item, field, value.strip() if field in {"title", "description"} and value is not None else value)
    item.updated_at = datetime.utcnow()
    db.add(item)
    _notify(db, "action.updated", "Action item updated", f"{item.title} was updated.", "action_item", item.id)
    db.commit()
    db.refresh(item)
    return _action_item_response(db, item)


@router.delete("/action-items/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_action_item(task_id: str, db: Session = Depends(get_db)):
    item = db.get(ActionItem, task_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Action item not found.")
    db.delete(item)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/invitations", response_model=list[InvitationResponse])
def list_invitations(
    invitation_status: Literal["pending", "accepted", "declined"] | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
):
    query = db.query(TeamInvitation)
    if invitation_status:
        query = query.filter(TeamInvitation.status == invitation_status)
    return [_invitation_response(item) for item in query.order_by(TeamInvitation.created_at.desc()).limit(500).all()]


@router.post("/invitations", response_model=InvitationResponse, status_code=status.HTTP_201_CREATED)
def create_invitation(payload: TeamInvitationCreateRequest, db: Session = Depends(get_db)):
    team = get_team(db, payload.team_id)
    profile = db.get(Profile, payload.profile_id)
    if profile is None:
        raise HTTPException(status_code=404, detail="Student profile not found.")
    if not profile.is_demo:
        raise HTTPException(status_code=403, detail="Guest invitations can only simulate invitations to demo profiles; private invitations require authentication.")
    if any(member.profile_id == profile.id for member in team.members):
        raise HTTPException(status_code=409, detail="This student is already a team member.")
    invitation = db.query(TeamInvitation).filter(
        TeamInvitation.team_id == team.id,
        TeamInvitation.profile_id == profile.id,
    ).first()
    if invitation and invitation.status == "pending":
        raise HTTPException(status_code=409, detail="A pending invitation already exists.")
    if invitation:
        invitation.status = "pending"
        invitation.role = payload.role
        invitation.created_at = datetime.utcnow()
    else:
        invitation = TeamInvitation(
            team_id=team.id,
            profile_id=profile.id,
            role=payload.role,
            guest_simulation=True,
        )
        db.add(invitation)
    db.flush()
    _notify(db, "invitation.pending", "Team invitation", f"{profile.name} was invited to {team.name} in guest simulation.", "invitation", invitation.id)
    db.commit()
    db.refresh(invitation)
    return _invitation_response(invitation)


def _respond_invitation(invitation_id: str, response: Literal["accepted", "declined"], db: Session) -> dict:
    invitation = db.get(TeamInvitation, invitation_id)
    if invitation is None:
        raise HTTPException(status_code=404, detail="Invitation not found.")
    if invitation.status != "pending":
        raise HTTPException(status_code=409, detail="This invitation has already been answered.")
    invitation.status = response
    if response == "accepted":
        existing = db.query(TeamMember).filter(
            TeamMember.team_id == invitation.team_id,
            TeamMember.profile_id == invitation.profile_id,
        ).first()
        if existing is None:
            db.add(TeamMember(team_id=invitation.team_id, profile_id=invitation.profile_id, role=invitation.role))
    _notify(
        db,
        f"invitation.{response}",
        f"Invitation {response}",
        f"{invitation.profile.name} {response} the invitation to {invitation.team.name}.",
        "invitation",
        invitation.id,
    )
    db.commit()
    db.refresh(invitation)
    return _invitation_response(invitation)


@router.post("/invitations/{invitation_id}/accept", response_model=InvitationResponse)
def accept_invitation(invitation_id: str, db: Session = Depends(get_db)):
    return _respond_invitation(invitation_id, "accepted", db)


@router.post("/invitations/{invitation_id}/decline", response_model=InvitationResponse)
def decline_invitation(invitation_id: str, db: Session = Depends(get_db)):
    return _respond_invitation(invitation_id, "declined", db)


@router.get("/notifications", response_model=list[NotificationResponse])
def list_notifications(
    unread_only: bool = False,
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    query = db.query(Notification)
    if unread_only:
        query = query.filter(Notification.read.is_(False))
    notifications = query.order_by(Notification.created_at.desc()).limit(limit).all()
    return notifications


@router.post("/notifications/{notification_id}/read", response_model=NotificationResponse)
def mark_notification_read(notification_id: str, db: Session = Depends(get_db)):
    notification = db.get(Notification, notification_id)
    if notification is None:
        raise HTTPException(status_code=404, detail="Notification not found.")
    notification.read = True
    db.commit()
    db.refresh(notification)
    return notification


@router.get("/calendar")
def calendar_events(
    start_date: date = Query(alias="start"),
    end_date: date = Query(alias="end"),
    db: Session = Depends(get_db),
):
    if end_date < start_date:
        raise HTTPException(status_code=422, detail="Calendar end date must be on or after the start date.")
    if (end_date - start_date).days > 366:
        raise HTTPException(status_code=422, detail="Calendar range cannot exceed 366 days.")
    start = datetime.combine(start_date, time.min)
    end = datetime.combine(end_date + timedelta(days=1), time.min)
    events: list[dict] = []
    meetings = db.query(Meeting).filter(
        Meeting.starts_at >= start,
        Meeting.starts_at < end,
    ).all()
    for meeting in meetings:
        data = serialize_meeting(db, meeting)
        events.append({
            "id": meeting.id,
            "type": "meeting",
            "title": meeting.title,
            "starts_at": data["starts_at"],
            "ends_at": data["starts_at"] + timedelta(minutes=meeting.duration_minutes),
            "timezone": meeting.timezone,
            "status": meeting.status,
            "related_id": meeting.id,
            "related_title": data["project_title"],
        })
    projects = db.query(Project).filter(
        Project.deadline >= start_date,
        Project.deadline <= end_date,
    ).all()
    events.extend({
        "id": project.id,
        "type": "project_deadline",
        "title": f"{project.title} deadline",
        "starts_at": project.deadline,
        "ends_at": project.deadline,
        "timezone": None,
        "status": "scheduled",
        "related_id": project.id,
        "related_title": project.title,
    } for project in projects if project.deadline)
    tasks = db.query(ActionItem).filter(
        ActionItem.due_date >= start_date,
        ActionItem.due_date <= end_date,
        ActionItem.status != "Completed",
    ).all()
    events.extend({
        "id": task.id,
        "type": "action_deadline",
        "title": task.title,
        "starts_at": task.due_date,
        "ends_at": task.due_date,
        "timezone": None,
        "status": task.status,
        "related_id": task.meeting_id or task.project_id,
        "related_title": task.description,
    } for task in tasks if task.due_date)
    events.sort(key=lambda event: str(event["starts_at"]))
    return {"start": start_date, "end": end_date, "events": events}
