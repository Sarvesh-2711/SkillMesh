import re
from typing import Any


SKILL_TERMS = [
    "python", "java", "javascript", "typescript", "react", "fastapi", "spring boot",
    "sql", "database design", "machine learning", "data science", "data analysis",
    "ui/ux", "figma", "html", "css", "git", "docker", "aws", "azure", "communication",
    "public speaking", "project management", "testing", "rest api", "accessibility",
]

SECTION_MARKERS = {
    "experience": ("experience", "employment", "work history"),
    "education": ("education", "academic", "degree", "coursework"),
    "skills": ("skills", "technologies", "technical stack"),
    "projects": ("projects", "selected work", "portfolio"),
}


def _contains_term(text: str, term: str) -> bool:
    return bool(re.search(rf"(?<!\w){re.escape(term)}(?!\w)", text, re.IGNORECASE))


def analyze_resume_text(text: str) -> dict[str, Any]:
    cleaned = re.sub(r"[ \t]+", " ", text).strip()
    lowered = cleaned.casefold()
    sections = {
        section: any(marker in lowered for marker in markers)
        for section, markers in SECTION_MARKERS.items()
    }
    found_skills = [skill for skill in SKILL_TERMS if _contains_term(cleaned, skill)]
    bullets = len(re.findall(r"(?m)^\s*(?:[-*•]|\d+[.)])\s+", cleaned))
    quantified_claims = len(re.findall(r"\b\d+(?:\.\d+)?\s*(?:%|x|users|hours|days|weeks)?\b", cleaned, re.IGNORECASE))
    section_score = round(100 * sum(sections.values()) / len(sections))
    evidence_score = min(100, bullets * 12 + quantified_claims * 10)
    score = round(section_score * 0.6 + evidence_score * 0.4)
    suggestions = []
    missing_sections = [name for name, present in sections.items() if not present]
    if missing_sections:
        suggestions.append(f"Consider adding clearly labeled sections for: {', '.join(missing_sections)}.")
    if bullets < 3:
        suggestions.append("Use concise accomplishment bullets to make your contribution easier to scan.")
    if quantified_claims == 0:
        suggestions.append("Where truthful, include measurable outcomes; do not invent metrics.")
    if not found_skills:
        suggestions.append("Use a clearly labeled skills section with the tools and concepts you can substantiate.")
    return {
        "score": score,
        "score_label": "Rule-based structure and evidence indicator",
        "rubric": {
            "section_completeness": section_score,
            "evidence_signals": evidence_score,
        },
        "sections_detected": sections,
        "skills_detected": found_skills,
        "bullet_count": bullets,
        "quantified_claim_count": quantified_claims,
        "suggestions": suggestions,
        "privacy": "The uploaded file is analyzed in memory and is not saved by this endpoint.",
        "disclaimer": "This is a simple rule-based review, not an ATS score, hiring decision, or AI-generated assessment.",
    }


def match_resume_to_job(resume_text: str, job_description: str) -> dict[str, Any]:
    resume_skills = [skill for skill in SKILL_TERMS if _contains_term(resume_text, skill)]
    required_skills = [skill for skill in SKILL_TERMS if _contains_term(job_description, skill)]
    matched = [skill for skill in required_skills if skill in resume_skills]
    missing = [skill for skill in required_skills if skill not in resume_skills]
    coverage = round(100 * len(matched) / len(required_skills)) if required_skills else 0
    return {
        "matched_skills": matched,
        "missing_skills": missing,
        "requirements_found": required_skills,
        "coverage_percent": coverage,
        "explanation": (
            "Coverage is the share of recognized skills found in both texts; it does not predict hiring outcomes."
            if required_skills else
            "No recognized skill terms were detected in the job description. Add explicit skill requirements for a useful comparison."
        ),
    }
