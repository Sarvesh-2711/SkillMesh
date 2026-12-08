import pytest
from fastapi.testclient import TestClient

from app.database import SessionLocal
from app.main import app
from app.models import InterviewSession


client = TestClient(app)


@pytest.fixture
def cleanup_interview_sessions():
    ids: list[str] = []
    yield ids
    db = SessionLocal()
    try:
        db.query(InterviewSession).filter(InterviewSession.id.in_(ids)).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def test_interview_session_answers_and_transparent_deterministic_feedback(cleanup_interview_sessions):
    created = client.post("/api/interviews/sessions", json={
        "category": "Python",
        "difficulty": "intermediate",
        "question_count": 2,
        "duration_minutes": 15,
        "mode": "text",
    })
    assert created.status_code == 201
    session = created.json()
    cleanup_interview_sessions.append(session["id"])
    assert len(session["questions"]) == 2
    assert "terms" not in session["questions"][0]

    answer = "Generators yield values lazily, which saves memory for large streams. I would avoid them when repeated iteration is required."
    saved = client.put(
        f"/api/interviews/sessions/{session['id']}/answers/{session['questions'][0]['id']}",
        json={"answer": answer},
    )
    assert saved.status_code == 200
    assert saved.json()["answers"][session["questions"][0]["id"]] == answer

    submitted = client.post(f"/api/interviews/sessions/{session['id']}/submit")
    assert submitted.status_code == 200
    report = submitted.json()["report"]
    assert report["overall_score"] > 0
    assert "does not verify factual correctness" in report["rubric_disclaimer"]
    assert set(report["question_results"][0]["rubric"]) == {
        "concept_coverage", "completeness", "clarity", "structure",
    }

    assert client.post(f"/api/interviews/sessions/{session['id']}/submit").json()["report"] == report
    assert client.put(
        f"/api/interviews/sessions/{session['id']}/answers/{session['questions'][0]['id']}",
        json={"answer": "changed"},
    ).status_code == 409


def test_interview_catalog_and_invalid_answer_question(cleanup_interview_sessions):
    catalog = client.get("/api/interviews/categories")
    assert catalog.status_code == 200
    assert len(catalog.json()["categories"]) == 13
    questions = client.get("/api/interviews/questions", params={"category": "SQL", "difficulty": "beginner"})
    assert questions.status_code == 200
    assert len(questions.json()) == 1

    session = client.post("/api/interviews/sessions", json={"category": "SQL"}).json()
    cleanup_interview_sessions.append(session["id"])
    response = client.put(
        f"/api/interviews/sessions/{session['id']}/answers/not-in-session",
        json={"answer": "answer"},
    )
    assert response.status_code == 404


def test_interview_history_and_missing_session():
    assert client.get("/api/interviews/sessions").status_code == 200
    assert client.get("/api/interviews/sessions/missing-session").status_code == 404
    assert client.get("/api/interviews/analytics").status_code == 200
