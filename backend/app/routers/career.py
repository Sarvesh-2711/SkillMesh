from io import BytesIO

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pypdf import PdfReader
from pypdf.errors import PdfReadError
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Skill
from ..schemas import CareerPathRequest, ResumeMatchRequest
from ..services.career_paths import CAREER_PATHS, recommend_career_paths
from ..services.resume_intelligence import analyze_resume_text, match_resume_to_job


router = APIRouter(prefix="/api", tags=["career development"])
MAX_PDF_BYTES = 5 * 1024 * 1024
MAX_PDF_PAGES = 25
MAX_EXTRACTED_CHARACTERS = 100000


@router.post("/resume/analyze")
async def analyze_resume(file: UploadFile = File(...)):
    filename = (file.filename or "").casefold()
    if not filename.endswith(".pdf"):
        raise HTTPException(status_code=415, detail="Upload a PDF resume.")
    if file.content_type not in {"application/pdf", "application/octet-stream", None}:
        raise HTTPException(status_code=415, detail="The uploaded file must be a PDF.")
    try:
        content = await file.read(MAX_PDF_BYTES + 1)
        if len(content) > MAX_PDF_BYTES:
            raise HTTPException(status_code=413, detail="PDF files must be 5 MB or smaller.")
        if not content.startswith(b"%PDF-"):
            raise HTTPException(status_code=400, detail="The uploaded file does not have a valid PDF signature.")
        try:
            reader = PdfReader(BytesIO(content), strict=False)
        except PdfReadError as error:
            raise HTTPException(status_code=400, detail="The PDF could not be read. Try exporting it again.") from error
        if reader.is_encrypted:
            raise HTTPException(status_code=422, detail="Password-protected PDFs are not supported.")
        if len(reader.pages) > MAX_PDF_PAGES:
            raise HTTPException(status_code=413, detail=f"PDF files are limited to {MAX_PDF_PAGES} pages.")
        extracted = "\n".join(page.extract_text() or "" for page in reader.pages).strip()
        if not extracted:
            raise HTTPException(status_code=422, detail="No selectable text was found. Scanned-image OCR is not supported.")
        truncated = len(extracted) > MAX_EXTRACTED_CHARACTERS
        extracted = extracted[:MAX_EXTRACTED_CHARACTERS]
        result = analyze_resume_text(extracted)
        result["extracted_text"] = extracted
        result["text_truncated"] = truncated
        return result
    finally:
        await file.close()


@router.post("/resume/match")
def compare_resume_to_job(payload: ResumeMatchRequest):
    return match_resume_to_job(payload.resume_text, payload.job_description)


@router.get("/career-paths")
def list_career_paths(db: Session = Depends(get_db)):
    skills = db.query(Skill.name).order_by(Skill.name.asc()).all()
    return {
        "paths": [
            {
                "role": path["role"],
                "skills": path["skills"],
                "interests": path["interests"],
                "portfolio_project": path["project"],
            }
            for path in CAREER_PATHS
        ],
        "available_workspace_skills": [row[0] for row in skills],
    }


@router.post("/career-paths/recommend")
def career_path_recommendations(payload: CareerPathRequest):
    result = recommend_career_paths(
        payload.current_skills,
        payload.interests,
        payload.target_role,
        payload.experience_level,
    )
    if payload.target_role and not result["recommendations"]:
        raise HTTPException(status_code=404, detail="No curated career guide exists for that role.")
    return result
