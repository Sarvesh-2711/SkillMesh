from typing import Any


CAREER_PATHS: list[dict[str, Any]] = [
    {
        "role": "Frontend Developer",
        "skills": ["HTML", "CSS", "JavaScript", "React", "Accessibility", "Testing"],
        "interests": ["web applications", "interface design", "accessibility"],
        "steps": ["Strengthen semantic HTML, responsive CSS, and JavaScript fundamentals.", "Build an accessible React interface that consumes a documented API.", "Add component tests and measure one performance improvement."],
        "project": "Create an accessible campus event directory with search and calendar filters.",
    },
    {
        "role": "Python Backend Developer",
        "skills": ["Python", "FastAPI", "SQL", "Database Design", "REST API", "Testing"],
        "interests": ["apis", "data products", "backend systems"],
        "steps": ["Practice Python typing, error handling, and automated tests.", "Design a relational schema and build validated REST endpoints.", "Add pagination, logging, and documented API contracts."],
        "project": "Build a project tracker API with a small relational database and test suite.",
    },
    {
        "role": "Java Backend Developer",
        "skills": ["Java", "Spring Boot", "SQL", "REST API", "Testing", "Git"],
        "interests": ["backend systems", "distributed systems", "software engineering"],
        "steps": ["Review Java collections, exceptions, and concurrency basics.", "Build a Spring Boot API with validation and persistence.", "Add integration tests and document operational behavior."],
        "project": "Create a team task service with Java, Spring Boot, and database migrations.",
    },
    {
        "role": "Data Analyst",
        "skills": ["SQL", "Data Analysis", "Python", "Data Science", "Communication"],
        "interests": ["data visualization", "research", "business insights"],
        "steps": ["Practice SQL joins, aggregations, and window functions.", "Clean a public dataset and document the analysis decisions.", "Present findings with a clear chart and limitations."],
        "project": "Analyze public transit or open civic data and publish a reproducible report.",
    },
    {
        "role": "Machine Learning Engineer",
        "skills": ["Python", "Machine Learning", "Data Science", "SQL", "Testing"],
        "interests": ["machine learning", "artificial intelligence", "research"],
        "steps": ["Build a reliable Python data preparation and evaluation workflow.", "Compare a simple baseline with a model using an appropriate metric.", "Package inference behind an API and document model limitations."],
        "project": "Create a small recommendation prototype with a documented evaluation baseline.",
    },
    {
        "role": "UI/UX Designer",
        "skills": ["UI/UX", "Figma", "Accessibility", "Communication", "Project Management"],
        "interests": ["accessible design", "figma", "product design"],
        "steps": ["Practice user interview planning and synthesis.", "Create a Figma prototype with clear interaction states.", "Test the prototype with representative users and document changes."],
        "project": "Prototype a student service flow and validate it with usability feedback.",
    },
    {
        "role": "Product Manager",
        "skills": ["Project Management", "Communication", "Data Analysis", "Public Speaking"],
        "interests": ["product strategy", "community", "education"],
        "steps": ["Practice problem framing and stakeholder interviews.", "Write a concise outcome-focused product brief with explicit assumptions.", "Prioritize a small experiment and define how results will be measured."],
        "project": "Develop a validated concept brief for improving a campus service.",
    },
    {
        "role": "Cloud and DevOps Associate",
        "skills": ["Git", "Docker", "Azure", "Testing", "Python"],
        "interests": ["cloud systems", "automation", "developer tools"],
        "steps": ["Practice version control workflows and reproducible local environments.", "Containerize a small application and document configuration.", "Create a basic deployment pipeline with clear secrets handling."],
        "project": "Package a demo API with Docker and add a repeatable health-check workflow.",
    },
]


def recommend_career_paths(
    current_skills: list[str],
    interests: list[str],
    target_role: str | None,
    experience_level: str,
) -> dict[str, Any]:
    normalized_skills = {value.strip().casefold() for value in current_skills}
    normalized_interests = {value.strip().casefold() for value in interests}
    selected_paths = [
        path for path in CAREER_PATHS
        if not target_role or path["role"].casefold() == target_role.strip().casefold()
    ]
    results = []
    for path in selected_paths:
        matched = [skill for skill in path["skills"] if skill.casefold() in normalized_skills]
        missing = [skill for skill in path["skills"] if skill.casefold() not in normalized_skills]
        matched_interests = [
            interest for interest in path["interests"]
            if any(interest in supplied or supplied in interest for supplied in normalized_interests)
        ]
        skill_score = round(75 * len(matched) / len(path["skills"]))
        interest_score = round(25 * len(matched_interests) / len(path["interests"]))
        results.append({
            "role": path["role"],
            "match_score": skill_score + interest_score,
            "matched_skills": matched,
            "skills_to_develop": missing[:4],
            "matched_interests": matched_interests,
            "learning_steps": path["steps"],
            "portfolio_project": path["project"],
            "experience_level": experience_level,
            "explanation": f"{len(matched)} of {len(path['skills'])} listed skills and {len(matched_interests)} interest areas matched your input.",
        })
    results.sort(key=lambda item: (-item["match_score"], item["role"]))
    return {
        "recommendations": results,
        "data_source": "Curated local career guides; recommendations are not placement predictions.",
        "scoring": "75% exact skill overlap and 25% related interest overlap; no AI or external profile data is used.",
    }
