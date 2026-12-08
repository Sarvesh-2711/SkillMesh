import pytest
from fastapi.testclient import TestClient

from app.database import SessionLocal
from app.main import app
from app.models import Notification, Opportunity, OpportunityApplication


client = TestClient(app)


@pytest.fixture
def cleanup_opportunity_records():
    records: dict[str, list[str]] = {"opportunities": [], "applications": [], "notifications": []}
    yield records
    db = SessionLocal()
    try:
        db.query(OpportunityApplication).filter(
            OpportunityApplication.id.in_(records["applications"])
        ).delete(synchronize_session=False)
        db.query(Notification).filter(
            Notification.id.in_(records["notifications"])
        ).delete(synchronize_session=False)
        db.query(Opportunity).filter(Opportunity.id.in_(records["opportunities"])).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def opportunity_payload(**overrides):
    payload = {
        "company": "Demo Officer Board",
        "title": "Demo Product Design Fellowship",
        "description": "A demo listing for validating guest opportunity workflows.",
        "category": "Design",
        "location": "Remote",
        "job_type": "Fellowship",
        "deadline": None,
        "application_url": "https://example.org/apply",
        "eligibility": "Demo only. This is not a real provider.",
        "required_skills": ["UI/UX", "Figma"],
        "eligible_departments": ["IT"],
        "eligible_years": ["Third Year"],
        "stipend": "Not specified",
        "source_label": "Verified by placement officer",
        "status": "open",
    }
    payload.update(overrides)
    return payload


def test_officer_listing_endpoints_require_configured_server_token(monkeypatch, cleanup_opportunity_records):
    monkeypatch.delenv("PLACEMENT_ADMIN_TOKEN", raising=False)
    assert client.post("/api/opportunities", json=opportunity_payload()).status_code == 503

    monkeypatch.setenv("PLACEMENT_ADMIN_TOKEN", "test-only-placement-token")
    assert client.post(
        "/api/opportunities",
        json=opportunity_payload(),
        headers={"X-Placement-Token": "incorrect"},
    ).status_code == 401

    created = client.post(
        "/api/opportunities",
        json=opportunity_payload(),
        headers={"X-Placement-Token": "test-only-placement-token"},
    )
    assert created.status_code == 201, created.text
    offer = created.json()
    cleanup_opportunity_records["opportunities"].append(offer["id"])
    assert offer["is_demo"] is False
    assert offer["source_label"] == "Verified by placement officer"

    updated = client.put(
        f"/api/opportunities/{offer['id']}",
        json=opportunity_payload(title="Updated Design Fellowship"),
        headers={"X-Placement-Token": "test-only-placement-token"},
    )
    assert updated.status_code == 200
    assert updated.json()["title"] == "Updated Design Fellowship"
    assert client.post(
        "/api/opportunities",
        json=opportunity_payload(application_url="javascript:alert(1)"),
        headers={"X-Placement-Token": "test-only-placement-token"},
    ).status_code == 422


def test_opportunity_search_radar_and_guest_application_tracker(cleanup_opportunity_records):
    created = client.post("/api/opportunities", json=opportunity_payload(), headers={
        "X-Placement-Token": "not-configured",
    })
    assert created.status_code in {401, 503}
    demo_items = client.get("/api/opportunities").json()
    assert len(demo_items) >= 6
    demo_only = [item for item in demo_items if item["source_label"] == "Fictional demo data"]
    assert len(demo_only) >= 4
    assert all(item["is_demo"] is True for item in demo_only)
    assert all(item["source_label"] == "Fictional demo data" for item in demo_items if item["title"].startswith("Demo "))

    selected = next(item for item in demo_items if item["is_demo"] and item["job_type"] == "Internship")
    searched = client.get("/api/opportunities", params={"search": selected["title"]})
    assert searched.status_code == 200
    assert [item["id"] for item in searched.json()] == [selected["id"]]
    radar = client.get("/api/opportunities/radar")
    assert radar.status_code == 200
    assert "Hackathon" in radar.json()["opportunity_types"]

    notifications_before = {item["id"] for item in client.get("/api/notifications").json()}
    tracked = client.post("/api/applications", json={"opportunity_id": selected["id"], "status": "Interested"})
    assert tracked.status_code == 201, tracked.text
    application = tracked.json()
    cleanup_opportunity_records["applications"].append(application["id"])
    assert application["opportunity_title"] == selected["title"]
    assert client.post("/api/applications", json={"opportunity_id": selected["id"]}).status_code == 409

    changed = client.put(f"/api/applications/{application['id']}", json={
        "status": "Applied",
        "notes": "Applied through the real provider portal.",
    })
    assert changed.status_code == 200
    assert changed.json()["status"] == "Applied"
    assert client.get("/api/applications").json()[0]["id"] == application["id"]
    notifications_after = client.get("/api/notifications").json()
    cleanup_opportunity_records["notifications"].extend(
        item["id"] for item in notifications_after if item["id"] not in notifications_before
    )
    assert notifications_after
    assert client.delete(f"/api/applications/{application['id']}").status_code == 204
    assert client.delete(f"/api/applications/{application['id']}").status_code == 404


def test_application_validation_and_missing_opportunity():
    assert client.post("/api/applications", json={"opportunity_id": "missing"}).status_code == 422
    assert client.get("/api/opportunities/missing").status_code == 404
