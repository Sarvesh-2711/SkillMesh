from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import InterviewSession
from ..schemas import (
    InterviewAnswerRequest,
    InterviewCategory,
    InterviewQuestionResponse,
    InterviewSessionCreateRequest,
    InterviewSessionResponse,
)
from ..services.interviews import QUESTION_BANK, evaluate_answers, public_question


router = APIRouter(prefix="/api/interviews", tags=["interview studio"])


def serialize_session(session: InterviewSession) -> dict:
    return {
        "id": session.id,
        "category": session.category,
        "difficulty": session.difficulty,
        "duration_minutes": session.duration_minutes,
        "mode": session.mode,
        "questions": [
            public_question(question, question["category"])
            for question in session.questions
        ],
        "answers": session.answers or {},
        "status": session.status,
        "created_at": session.created_at,
        "completed_at": session.completed_at,
        "report": session.report,
    }


@router.get("/questions", response_model=list[InterviewQuestionResponse])
def list_questions(
    category: InterviewCategory | None = None,
    difficulty: str | None = Query(default=None, pattern="^(beginner|intermediate|advanced)$"),
):
    results = []
    for bank_category, questions in QUESTION_BANK.items():
        if category and bank_category != category:
            continue
        for question in questions:
            if difficulty and question["difficulty"] != difficulty:
                continue
            results.append(public_question(question, bank_category))
    return results


@router.get("/categories")
def list_categories():
    return {
        "categories": [
            {"name": category, "question_count": len(questions)}
            for category, questions in QUESTION_BANK.items()
        ],
        "evaluation": "Deterministic concept-coverage and answer-structure rubric; not AI or expert fact-checking.",
    }


@router.post("/sessions", response_model=InterviewSessionResponse, status_code=201)
def create_session(payload: InterviewSessionCreateRequest, db: Session = Depends(get_db)):
    available = QUESTION_BANK[payload.category]
    difficulty_order = {"beginner": 0, "intermediate": 1, "advanced": 2}
    preference = difficulty_order[payload.difficulty]
    selected = sorted(
        available,
        key=lambda item: (
            abs(difficulty_order[item["difficulty"]] - preference),
            difficulty_order[item["difficulty"]],
            item["id"],
        ),
    )[:payload.question_count]
    session = InterviewSession(
        category=payload.category,
        difficulty=payload.difficulty,
        duration_minutes=payload.duration_minutes,
        mode=payload.mode,
        questions=[
            {**question, "category": payload.category}
            for question in selected
        ],
        answers={},
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return serialize_session(session)


@router.get("/sessions", response_model=list[InterviewSessionResponse])
def list_sessions(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    sessions = (
        db.query(InterviewSession)
        .order_by(InterviewSession.created_at.desc())
        .limit(limit)
        .all()
    )
    return [serialize_session(session) for session in sessions]


@router.get("/sessions/{session_id}", response_model=InterviewSessionResponse)
def get_session(session_id: str, db: Session = Depends(get_db)):
    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if session is None:
        raise HTTPException(status_code=404, detail="Interview session not found.")
    return serialize_session(session)


@router.put("/sessions/{session_id}/answers/{question_id}", response_model=InterviewSessionResponse)
def save_answer(
    session_id: str,
    question_id: str,
    payload: InterviewAnswerRequest,
    db: Session = Depends(get_db),
):
    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if session is None:
        raise HTTPException(status_code=404, detail="Interview session not found.")
    if session.status != "in_progress":
        raise HTTPException(status_code=409, detail="Completed interview answers cannot be changed.")
    if not any(question["id"] == question_id for question in session.questions):
        raise HTTPException(status_code=404, detail="Question does not belong to this session.")
    answers = dict(session.answers or {})
    answers[question_id] = payload.answer
    session.answers = answers
    db.commit()
    db.refresh(session)
    return serialize_session(session)


@router.post("/sessions/{session_id}/submit", response_model=InterviewSessionResponse)
def submit_session(session_id: str, db: Session = Depends(get_db)):
    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if session is None:
        raise HTTPException(status_code=404, detail="Interview session not found.")
    if session.status == "completed":
        return serialize_session(session)
    session.report = evaluate_answers(session.questions, session.answers or {})
    session.status = "completed"
    session.completed_at = datetime.utcnow()
    db.commit()
    db.refresh(session)
    return serialize_session(session)


@router.get("/analytics")
def interview_analytics(db: Session = Depends(get_db)):
    sessions = db.query(InterviewSession).filter(InterviewSession.status == "completed").all()
    reports = [session.report for session in sessions if session.report]
    category_scores: dict[str, list[int]] = {}
    for session in sessions:
        if session.report:
            category_scores.setdefault(session.category, []).append(session.report["overall_score"])
    return {
        "completed_sessions": len(reports),
        "average_score": round(sum(report["overall_score"] for report in reports) / len(reports)) if reports else None,
        "category_scores": [
            {"category": category, "average_score": round(sum(scores) / len(scores)), "sessions": len(scores)}
            for category, scores in sorted(category_scores.items())
        ],
        "data_source": "Guest workspace practice sessions",
    }
