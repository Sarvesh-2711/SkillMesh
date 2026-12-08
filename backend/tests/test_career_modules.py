from io import BytesIO

from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from app.main import app
from app.services.resume_intelligence import analyze_resume_text, match_resume_to_job


client = TestClient(app)


def make_text_pdf(text: str, pages: int = 1) -> bytes:
    writer = PdfWriter()
    for _ in range(pages):
        page = writer.add_blank_page(width=612, height=792)
        font = DictionaryObject({
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
        })
        font_reference = writer._add_object(font)
        page[NameObject("/Resources")] = DictionaryObject({
            NameObject("/Font"): DictionaryObject({NameObject("/F1"): font_reference}),
        })
        content = DecodedStreamObject()
        content.set_data(f"BT /F1 12 Tf 50 700 Td ({text}) Tj ET".encode())
        page[NameObject("/Contents")] = writer._add_object(content)
    output = BytesIO()
    writer.write(output)
    return output.getvalue()


def test_resume_structure_analysis_and_job_match_are_rule_based():
    text = (
        "Experience\n- Built a Python API serving 200 users.\n"
        "Education\nSkills\nPython, SQL, React\nProjects\n- Created a React dashboard."
    )
    analysis = analyze_resume_text(text)
    assert analysis["score_label"] == "Rule-based structure and evidence indicator"
    assert analysis["sections_detected"] == {
        "experience": True, "education": True, "skills": True, "projects": True,
    }
    assert {"python", "sql", "react"}.issubset(set(analysis["skills_detected"]))

    match = match_resume_to_job(text, "Seeking a Python and SQL developer with Java experience.")
    assert match["matched_skills"] == ["python", "sql"]
    assert match["missing_skills"] == ["java"]
    assert match["coverage_percent"] == 67


def test_resume_upload_rejects_non_pdf_and_malformed_pdf():
    unsupported = client.post(
        "/api/resume/analyze",
        files={"file": ("resume.txt", b"ordinary text", "text/plain")},
    )
    assert unsupported.status_code == 415

    malformed = client.post(
        "/api/resume/analyze",
        files={"file": ("resume.pdf", b"%PDF-1.4 not a real document", "application/pdf")},
    )
    assert malformed.status_code == 400


def test_resume_upload_extracts_text_in_memory_and_enforces_page_limit():
    response = client.post(
        "/api/resume/analyze",
        files={"file": ("sample.pdf", make_text_pdf("Experience Education Skills Projects Python"), "application/pdf")},
    )
    assert response.status_code == 200
    result = response.json()
    assert "Python" in result["extracted_text"]
    assert result["privacy"] == "The uploaded file is analyzed in memory and is not saved by this endpoint."

    too_many_pages = client.post(
        "/api/resume/analyze",
        files={"file": ("long.pdf", make_text_pdf("Page text", pages=26), "application/pdf")},
    )
    assert too_many_pages.status_code == 413


def test_career_path_recommendations_have_explanations_and_validate_role():
    result = client.post("/api/career-paths/recommend", json={
        "current_skills": ["Python", "SQL"],
        "interests": ["data visualization"],
        "target_role": "Data Analyst",
        "experience_level": "beginner",
    })
    assert result.status_code == 200
    recommendation = result.json()["recommendations"][0]
    assert recommendation["role"] == "Data Analyst"
    assert recommendation["matched_skills"] == ["SQL", "Python"]
    assert recommendation["match_score"] > 0
    assert recommendation["learning_steps"]
    assert "no AI" in result.json()["scoring"]

    assert client.post("/api/career-paths/recommend", json={
        "target_role": "Unknown role",
    }).status_code == 404
    assert client.get("/api/career-paths").status_code == 200
