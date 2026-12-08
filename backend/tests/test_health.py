from fastapi.testclient import TestClient

from app.main import app
from app.database import SessionLocal
from app.models import Project, Team


client = TestClient(app)


def test_health() -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_summary_uses_demo_data() -> None:
    response = client.get("/api/summary")
    assert response.status_code == 200
    body = response.json()
    assert body["demo_students"] >= 1
    assert body["data_source"] == "Demo Data"
    assert body["skill_distribution"]


def test_profiles_include_demo_skills() -> None:
    response = client.get("/api/profiles")
    assert response.status_code == 200
    profiles = response.json()
    assert profiles
    assert profiles[0]["is_demo"] is True
    assert profiles[0]["skills"]


def test_talent_filters_and_profile_details() -> None:
    response = client.get("/api/talent", params={"search": "Aisha", "skill": "Python"})
    assert response.status_code == 200
    results = response.json()
    assert len(results) == 1
    profile = results[0]
    assert profile["name"] == "Demo Aisha Patel"
    assert profile["interests"]
    assert profile["preferred_roles"]
    assert profile["projects"]

    detail = client.get(f"/api/talent/{profile['id']}")
    assert detail.status_code == 200
    assert detail.json()["id"] == profile["id"]
    assert client.get("/api/talent/not-a-student").status_code == 404

    filtered = client.get("/api/talent", params={
        "department": "CSE",
        "proficiency": "advanced",
        "interest": "AI for education",
        "sort": "skills",
    })
    assert filtered.status_code == 200
    assert filtered.json()
    assert all(item["department"] == "CSE" for item in filtered.json())
    assert all(any(skill["proficiency"] >= 4 for skill in item["skills"]) for item in filtered.json())
    assert all(any("ai for education" in interest.casefold() for interest in item["interests"]) for item in filtered.json())


def test_skill_and_graph_endpoints_include_relationships() -> None:
    skills = client.get("/api/skills")
    graph = client.get("/api/graph")
    assert skills.status_code == 200
    assert any(skill["name"] == "Figma" for skill in skills.json())
    assert graph.status_code == 200
    body = graph.json()
    kinds = {node["kind"] for node in body["nodes"]}
    relations = {edge["relation"] for edge in body["edges"]}
    assert {"student", "skill", "project", "interest"} <= kinds
    assert {"has_skill", "requires", "member_of", "interested_in"} <= relations


def test_matching_is_explainable_and_team_reports_missing_skills() -> None:
    payload = {
        "project_name": "AI learning platform",
        "project_description": "Build an accessible study companion with a web interface.",
        "category": "AI for education",
        "team_size": 4,
        "availability_requirements": ["Available"],
        "required_skills": [
            {"name": "Python", "importance": 1.0},
            {"name": "Figma", "importance": 0.8},
            {"name": "Java", "importance": 0.5},
            {"name": "Go", "importance": 0.2},
        ],
    }
    first = client.post("/api/matching/recommend", json=payload)
    second = client.post("/api/matching/recommend", json=payload)
    assert first.status_code == 200
    body = first.json()
    assert body["individual_matches"]
    assert body["individual_matches"][0]["why_recommended"]
    assert body["individual_matches"][0]["match_score"] == second.json()["individual_matches"][0]["match_score"]
    assert "Go" in body["best_team"]["missing_skills"]

    profiles = client.get("/api/talent").json()
    team = client.post("/api/teams/analyze", json={
        "member_ids": [profiles[0]["id"], profiles[2]["id"]],
        "required_skills": [{"name": "Java", "importance": 1.0}],
    })
    assert team.status_code == 200
    assert team.json()["skill_coverage_percentage"] == 0
    assert team.json()["missing_skills"] == ["Java"]
    assert team.json()["recommended_additional_members"]

    overlapping_team = client.post("/api/teams/analyze", json={
        "member_ids": [profiles[1]["id"], profiles[4]["id"]],
        "required_skills": [{"name": "React", "importance": 1.0}, {"name": "Figma", "importance": 0.8}],
    })
    assert overlapping_team.status_code == 200
    assert any(item["name"] == "React" for item in overlapping_team.json()["duplicate_skills"])
    assert overlapping_team.json()["skill_coverage_percentage"] > 0
    assert client.post("/api/matching/recommend", json={"project_name": "Missing skills"}).status_code == 422


def test_project_and_team_creation_round_trip() -> None:
    profiles = client.get("/api/talent").json()
    project_payload = {
        "title": "Test Guest Project",
        "description": "A project brief created by an API integration test.",
        "category": "Test",
        "team_size": 2,
        "required_skills": [{"name": "Python", "importance": 1.0}],
    }
    project_response = client.post("/api/projects", json=project_payload)
    assert project_response.status_code == 201
    project = project_response.json()
    assert project["is_demo"] is False
    assert project["required_skills"][0]["name"] == "Python"
    assert any(item["id"] == project["id"] for item in client.get("/api/projects").json())

    team_response = client.post("/api/teams", json={
        "name": "Test Guest Team",
        "project_id": project["id"],
        "member_ids": [profiles[0]["id"], profiles[1]["id"]],
    })
    assert team_response.status_code == 201
    assert len(team_response.json()["member_ids"]) == 2

    db = SessionLocal()
    try:
        created_team = db.query(Team).filter(Team.id == team_response.json()["id"]).first()
        if created_team:
            db.delete(created_team)
        created_project = db.query(Project).filter(Project.id == project["id"]).first()
        if created_project:
            db.delete(created_project)
        db.commit()
    finally:
        db.close()
