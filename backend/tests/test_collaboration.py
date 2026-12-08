from datetime import date, datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.database import SessionLocal
from app.main import app
from app.models import ActionItem, Meeting, Notification, Team, TeamInvitation


client = TestClient(app)


@pytest.fixture
def cleanup_collaboration_records():
    record_ids: dict[str, list[str]] = {
        "teams": [],
        "meetings": [],
        "actions": [],
        "invitations": [],
    }
    yield record_ids
    db = SessionLocal()
    try:
        db.query(TeamInvitation).filter(TeamInvitation.id.in_(record_ids["invitations"])).delete(synchronize_session=False)
        db.query(ActionItem).filter(ActionItem.id.in_(record_ids["actions"])).delete(synchronize_session=False)
        for meeting_id in record_ids["meetings"]:
            meeting = db.get(Meeting, meeting_id)
            if meeting:
                db.delete(meeting)
        for team_id in record_ids["teams"]:
            team = db.get(Team, team_id)
            if team:
                db.delete(team)
        db.query(Notification).filter(
            Notification.related_id.in_(record_ids["teams"] + record_ids["meetings"] + record_ids["actions"] + record_ids["invitations"])
        ).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def demo_profiles():
    response = client.get("/api/talent")
    assert response.status_code == 200
    return response.json()


def meeting_payload(start: datetime, **overrides):
    payload = {
        "title": "Phase 4 Collaboration Review",
        "description": "Review the project plan and agree on the first implementation steps.",
        "project_id": None,
        "starts_at": start.isoformat(),
        "timezone": "Asia/Kolkata",
        "duration_minutes": 60,
        "participant_ids": [],
        "meeting_type": "Project Discussion",
        "agenda_items": [],
    }
    payload.update(overrides)
    return payload


def test_team_crud_roles_members_and_guest_invitations(cleanup_collaboration_records):
    profiles = demo_profiles()
    project = client.get("/api/projects").json()[0]
    created = client.post("/api/teams", json={
        "name": "Phase 4 collaboration team",
        "description": "Local guest project team.",
        "project_id": project["id"],
        "member_ids": [profiles[0]["id"], profiles[1]["id"]],
        "member_roles": {
            profiles[0]["id"]: "Team Leader",
            profiles[1]["id"]: "Developer",
        },
        "required_skills": [{"name": "Python", "importance": 1.0}],
    })
    assert created.status_code == 201
    team = created.json()
    cleanup_collaboration_records["teams"].append(team["id"])
    assert {member["role"] for member in team["members"]} == {"Team Leader", "Developer"}
    assert team["skill_analysis"]["required_vs_available"]

    updated = client.put(f"/api/teams/{team['id']}", json={
        "name": "Updated collaboration crew",
        "description": "Updated local guest team details.",
    })
    assert updated.status_code == 200
    assert updated.json()["name"] == "Updated collaboration crew"

    added = client.post(f"/api/teams/{team['id']}/members", json={
        "profile_id": profiles[2]["id"],
        "role": "Designer",
    })
    assert added.status_code == 200
    assert any(member["role"] == "Designer" for member in added.json()["members"])
    assert client.post(f"/api/teams/{team['id']}/members", json={
        "profile_id": profiles[2]["id"],
        "role": "Designer",
    }).status_code == 409

    invitation_response = client.post("/api/invitations", json={
        "team_id": team["id"],
        "profile_id": profiles[3]["id"],
        "role": "Researcher",
    })
    assert invitation_response.status_code == 201
    invitation = invitation_response.json()
    cleanup_collaboration_records["invitations"].append(invitation["id"])
    assert invitation["guest_simulation"] is True
    assert client.get("/api/invitations", params={"status": "pending"}).json()
    accepted = client.post(f"/api/invitations/{invitation['id']}/accept")
    assert accepted.status_code == 200
    assert accepted.json()["status"] == "accepted"
    assert profiles[3]["id"] in client.get(f"/api/teams/{team['id']}").json()["member_ids"]

    removed = client.delete(f"/api/teams/{team['id']}/members/{profiles[2]['id']}")
    assert removed.status_code == 204
    assert profiles[2]["id"] not in client.get(f"/api/teams/{team['id']}").json()["member_ids"]
    notifications = client.get("/api/notifications", params={"limit": 20})
    assert notifications.status_code == 200
    assert notifications.json()
    notification_id = notifications.json()[0]["id"]
    assert client.post(f"/api/notifications/{notification_id}/read").json()["read"] is True
    assert client.get("/api/teams/not-a-team").status_code == 404


def test_meeting_schedule_jitsi_agenda_notes_decisions_and_cancel(cleanup_collaboration_records):
    profiles = demo_profiles()
    start = datetime.now(timezone.utc) + timedelta(days=2)
    payload = meeting_payload(
        start,
        participant_ids=[profiles[0]["id"], profiles[1]["id"]],
        agenda_items=[
            {"title": "Project goals", "estimated_minutes": 15, "owner_profile_id": profiles[0]["id"]},
            {"title": "First sprint", "estimated_minutes": 20},
        ],
    )
    assert client.post("/api/meetings", json=meeting_payload(datetime.now(timezone.utc) - timedelta(days=1))).status_code == 422
    assert client.post("/api/meetings", json=meeting_payload(datetime.now())).status_code == 422
    assert client.post("/api/meetings", json=meeting_payload(start, duration_minutes=5)).status_code == 422

    created = client.post("/api/meetings", json=payload)
    assert created.status_code == 201, created.text
    meeting = created.json()
    cleanup_collaboration_records["meetings"].append(meeting["id"])
    assert meeting["provider"] == "Jitsi Meet"
    assert meeting["room_url"].startswith("https://meet.jit.si/SkillMesh-")
    assert meeting["timezone"] == "Asia/Kolkata"
    assert len(meeting["participants"]) == 2
    assert len(meeting["agenda_items"]) == 2

    second = client.post("/api/meetings", json=meeting_payload(start + timedelta(hours=2), title="Another review"))
    assert second.status_code == 201
    cleanup_collaboration_records["meetings"].append(second.json()["id"])
    assert meeting["room_name"] != second.json()["room_name"]
    assert meeting["room_url"] != second.json()["room_url"]

    updated = client.put(f"/api/meetings/{meeting['id']}", json={
        "title": "Updated Phase 4 Review",
        "starts_at": (start + timedelta(hours=1)).isoformat(),
        "duration_minutes": 90,
    })
    assert updated.status_code == 200
    assert updated.json()["title"] == "Updated Phase 4 Review"
    assert updated.json()["duration_minutes"] == 90

    agenda = client.get(f"/api/meetings/{meeting['id']}/agenda").json()
    extra = client.post(f"/api/meetings/{meeting['id']}/agenda", json={
        "title": "Assign owners",
        "estimated_minutes": 10,
    })
    assert extra.status_code == 201
    agenda_ids = [item["id"] for item in agenda] + [extra.json()["id"]]
    marked = client.put(f"/api/meetings/{meeting['id']}/agenda/{agenda_ids[0]}", json={"completed": True})
    assert marked.status_code == 200
    assert marked.json()["completed"] is True
    reordered = client.put(f"/api/meetings/{meeting['id']}/agenda/order", json={"item_ids": list(reversed(agenda_ids))})
    assert reordered.status_code == 200
    assert [item["id"] for item in reordered.json()] == list(reversed(agenda_ids))
    assert client.put(f"/api/meetings/{meeting['id']}/agenda/order", json={"item_ids": ["unknown"]}).status_code == 422

    assert client.get(f"/api/meetings/{meeting['id']}/notes").json()["markdown"] == ""
    saved_notes = client.put(f"/api/meetings/{meeting['id']}/notes", json={
        "markdown": "## Notes\n- Scope the first sprint",
        "manual_summary": "Agree on scope and owners.",
    })
    assert saved_notes.status_code == 200
    assert saved_notes.json()["summary_source"] == "manual"
    assert client.get(f"/api/meetings/{meeting['id']}").json()["notes"]["markdown"].startswith("## Notes")

    decision = client.post(f"/api/meetings/{meeting['id']}/decisions", json={
        "text": "Use the existing project brief as the first sprint scope.",
        "owner_profile_id": profiles[0]["id"],
    })
    assert decision.status_code == 201
    assert client.get(f"/api/meetings/{meeting['id']}/decisions").json()[0]["text"].startswith("Use the existing")

    assert client.delete(f"/api/meetings/{meeting['id']}").status_code == 204
    assert client.get(f"/api/meetings/{meeting['id']}").json()["status"] == "cancelled"
    assert client.put(f"/api/meetings/{meeting['id']}", json={"title": "Cannot update"}).status_code == 409
    assert client.get("/api/meetings", params={"status": "cancelled"}).status_code == 200

    history = client.post("/api/meetings", json=meeting_payload(
        datetime.now(timezone.utc) - timedelta(days=1),
        title="Recorded meeting history",
        record_history=True,
    ))
    assert history.status_code == 201
    cleanup_collaboration_records["meetings"].append(history.json()["id"])
    assert history.json()["status"] == "completed"
    assert client.delete(f"/api/meetings/{history.json()['id']}").status_code == 409


def test_action_items_calendar_filters_and_api_errors(cleanup_collaboration_records):
    profiles = demo_profiles()
    project = client.get("/api/projects").json()[0]
    meeting_response = client.post("/api/meetings", json=meeting_payload(datetime.now(timezone.utc) + timedelta(days=1)))
    assert meeting_response.status_code == 201
    meeting_id = meeting_response.json()["id"]
    cleanup_collaboration_records["meetings"].append(meeting_id)
    due = date.today() + timedelta(days=3)
    task_response = client.post("/api/action-items", json={
        "title": "Prepare collaboration demo",
        "description": "Collect agenda notes and prepare a short walkthrough.",
        "assigned_profile_id": profiles[0]["id"],
        "due_date": due.isoformat(),
        "priority": "Urgent",
        "status": "In Progress",
        "meeting_id": meeting_id,
        "project_id": project["id"],
    })
    assert task_response.status_code == 201
    task = task_response.json()
    cleanup_collaboration_records["actions"].append(task["id"])
    assert task["assigned_member_name"] == profiles[0]["name"]

    filtered = client.get("/api/action-items", params={
        "priority": "Urgent",
        "member_id": profiles[0]["id"],
        "status": "In Progress",
    })
    assert filtered.status_code == 200
    assert any(item["id"] == task["id"] for item in filtered.json())
    assert client.get("/api/action-items", params={"priority": "Invalid"}).status_code == 422

    updated = client.put(f"/api/action-items/{task['id']}", json={"status": "Completed", "priority": "High"})
    assert updated.status_code == 200
    assert updated.json()["status"] == "Completed"
    calendar = client.get("/api/calendar", params={
        "start": date.today().isoformat(),
        "end": (date.today() + timedelta(days=7)).isoformat(),
    })
    assert calendar.status_code == 200
    assert any(event["type"] == "meeting" for event in calendar.json()["events"])
    assert not any(event["type"] == "action_deadline" and event["id"] == task["id"] for event in calendar.json()["events"])
    assert client.get("/api/calendar", params={"start": "2026-03-02", "end": "2026-03-01"}).status_code == 422
    assert client.delete(f"/api/action-items/{task['id']}").status_code == 204
    assert client.delete(f"/api/action-items/{task['id']}").status_code == 404
