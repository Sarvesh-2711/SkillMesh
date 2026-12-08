from datetime import date, timedelta

from sqlalchemy.orm import Session

from .models import (
    Opportunity,
    Profile,
    Project,
    ProjectMember,
    ProjectRequirement,
    Skill,
    StudentSkill,
)


DEMO_PROFILES = [
    {
        "name": "Demo Aisha Patel",
        "branch": "Computer Science",
        "department": "CSE",
        "academic_year": "Third Year",
        "availability": "Available",
        "bio": "Backend and data systems explorer.",
        "interests": ["AI for education", "Open source", "Data products"],
        "preferred_roles": ["Backend developer", "Data engineer"],
        "skills": {"Python": 5, "Machine Learning": 4, "SQL": 2},
    },
    {
        "name": "Demo Arjun Mehta",
        "branch": "Computer Science",
        "department": "CSE",
        "academic_year": "Final Year",
        "availability": "Available",
        "bio": "Full-stack developer interested in collaborative products.",
        "interests": ["Developer tools", "Hackathons", "Web applications"],
        "preferred_roles": ["Frontend developer", "Full-stack developer"],
        "skills": {"React": 5, "Git": 4, "Python": 3},
    },
    {
        "name": "Demo Maya Singh",
        "branch": "Information Technology",
        "department": "IT",
        "academic_year": "Third Year",
        "availability": "Weekends",
        "bio": "UI/UX designer focused on inclusive digital experiences.",
        "interests": ["Accessible design", "Figma", "Creative technology"],
        "preferred_roles": ["UI/UX designer", "Product designer"],
        "skills": {"UI/UX": 5, "Figma": 5, "React": 2},
    },
    {
        "name": "Demo Rohan Das",
        "branch": "Data Science",
        "department": "CSE",
        "academic_year": "Second Year",
        "availability": "Available",
        "bio": "Machine learning and data visualization enthusiast.",
        "interests": ["Machine learning", "Research", "Data visualization"],
        "preferred_roles": ["ML engineer", "Data scientist"],
        "skills": {"Machine Learning": 5, "Python": 4, "SQL": 3},
    },
    {
        "name": "Demo Neha Verma",
        "branch": "Business Systems",
        "department": "IT",
        "academic_year": "Final Year",
        "availability": "Evenings",
        "bio": "Product-minded collaborator and confident presenter.",
        "interests": ["Product strategy", "Community", "Education"],
        "preferred_roles": ["Product manager", "Business analyst"],
        "skills": {"Public Speaking": 5, "Communication": 5, "Product Strategy": 4},
    },
    {
        "name": "Demo Kabir Khan",
        "branch": "Computer Science",
        "department": "CSE",
        "academic_year": "Third Year",
        "availability": "Available",
        "bio": "Database, API, and cloud foundations.",
        "interests": ["Databases", "Cloud systems", "Open source"],
        "preferred_roles": ["Database engineer", "Backend developer"],
        "skills": {"SQL": 5, "Database Design": 4, "Python": 3},
    },
    {
        "name": "Demo Zoya Iyer",
        "branch": "Computer Engineering",
        "department": "CE",
        "academic_year": "Third Year",
        "availability": "Available",
        "bio": "Java developer building reliable backend services.",
        "interests": ["Java", "Distributed systems", "Developer communities"],
        "preferred_roles": ["Java developer", "Backend engineer"],
        "skills": {"Java": 5, "Spring Boot": 4, "Git": 3},
    },
    {
        "name": "Demo Dev Shah",
        "branch": "Computer Science",
        "department": "CSE",
        "academic_year": "Second Year",
        "availability": "Weekends",
        "bio": "Python API builder with a growing interest in AI.",
        "interests": ["APIs", "AI for education", "Hackathons"],
        "preferred_roles": ["Backend developer", "ML engineer"],
        "skills": {"FastAPI": 5, "Python": 4, "Machine Learning": 2},
    },
]

DEMO_SKILL_CATEGORIES = {
    "Python": "Programming",
    "React": "Frontend",
    "UI/UX": "Design",
    "Figma": "Design",
    "SQL": "Database",
    "Database Design": "Database",
    "FastAPI": "Backend",
    "Java": "Programming",
    "Spring Boot": "Backend",
    "Machine Learning": "Artificial Intelligence",
    "Public Speaking": "Professional",
    "Communication": "Professional",
    "Product Strategy": "Business",
    "Git": "Tooling",
}

DEMO_PROJECTS = [
    {
        "title": "Demo Campus Insight Dashboard",
        "description": "A demo analytics product connecting campus skills, projects, and opportunity data.",
        "category": "Hackathon",
        "team_size": 5,
        "required_skills": [
            ("Python", 1.0), ("React", 0.9), ("SQL", 0.9), ("UI/UX", 0.7), ("Communication", 0.5),
        ],
        "members": [
            ("Demo Aisha Patel", "Backend"),
            ("Demo Maya Singh", "Design"),
            ("Demo Neha Verma", "Presentation"),
        ],
    },
    {
        "title": "Demo Smart Study Companion",
        "description": "A demo study companion that combines machine learning, accessible product design, and a web interface.",
        "category": "AI for education",
        "team_size": 4,
        "required_skills": [
            ("Machine Learning", 1.0), ("Python", 0.9), ("Figma", 0.7), ("React", 0.6),
        ],
        "members": [
            ("Demo Rohan Das", "Machine Learning"),
            ("Demo Maya Singh", "Design"),
            ("Demo Arjun Mehta", "Frontend"),
        ],
    },
]


def seed_database(db: Session) -> None:
    try:
        _seed_database(db)
        db.commit()
    except Exception:
        db.rollback()
        raise


def _seed_database(db: Session) -> None:
    skills = {skill.name: skill for skill in db.query(Skill).all()}
    for name, category in DEMO_SKILL_CATEGORIES.items():
        if name not in skills:
            skills[name] = Skill(name=name, category=category)
            db.add(skills[name])
    db.flush()

    demo_profiles: dict[str, Profile] = {}
    for data in DEMO_PROFILES:
        profile = (
            db.query(Profile)
            .filter(Profile.is_demo.is_(True), Profile.name == data["name"])
            .order_by(Profile.created_at.asc(), Profile.id.asc())
            .first()
        )
        if profile is None:
            profile = Profile(is_demo=True)
            db.add(profile)
        profile.name = data["name"]
        profile.branch = data["branch"]
        profile.department = data["department"]
        profile.academic_year = data["academic_year"]
        profile.availability = data["availability"]
        profile.bio = data["bio"]
        profile.interests = data["interests"]
        profile.preferred_roles = data["preferred_roles"]
        profile.is_demo = True
        demo_profiles[profile.name] = profile
    db.flush()

    for data in DEMO_PROFILES:
        profile = demo_profiles[data["name"]]
        db.query(StudentSkill).filter(StudentSkill.profile_id == profile.id).delete(synchronize_session=False)
        db.add_all(
            StudentSkill(profile_id=profile.id, skill_id=skills[name].id, proficiency=level)
            for name, level in data["skills"].items()
        )

    for data in DEMO_PROJECTS:
        project = (
            db.query(Project)
            .filter(Project.is_demo.is_(True), Project.title == data["title"])
            .order_by(Project.id.asc())
            .first()
        )
        if project is None:
            project = Project(is_demo=True)
            db.add(project)
        project.title = data["title"]
        project.description = data["description"]
        project.category = data["category"]
        project.team_size = data["team_size"]
        project.is_demo = True
        db.flush()
        db.query(ProjectRequirement).filter(ProjectRequirement.project_id == project.id).delete(synchronize_session=False)
        db.add_all(
            ProjectRequirement(project_id=project.id, skill_id=skills[name].id, importance=importance)
            for name, importance in data["required_skills"]
        )
        db.query(ProjectMember).filter(ProjectMember.project_id == project.id).delete(synchronize_session=False)
        db.add_all(
            ProjectMember(project_id=project.id, profile_id=demo_profiles[name].id, role=role)
            for name, role in data["members"]
        )

    demo_opportunities = [
        {
            "company": "Demo Systems",
            "title": "Software Engineering Intern",
            "description": "Demo-only internship listing for local application workflow testing.",
            "category": "Engineering",
            "location": "Remote",
            "job_type": "Internship",
            "deadline": date.today() + timedelta(days=30),
            "eligibility": "Fictional demo listing. Verify eligibility and details with a real provider before applying.",
            "required_skills": ["Python", "React", "SQL"],
            "eligible_departments": ["CSE", "IT"],
            "eligible_years": ["Second Year", "Third Year", "Final Year"],
            "stipend": "Not specified",
        },
        {
            "company": "Demo Labs",
            "title": "Data Analyst",
            "description": "Demo-only analyst role with a transparent list of role skills.",
            "category": "Data",
            "location": "Bengaluru",
            "job_type": "Internship",
            "deadline": date.today() + timedelta(days=40),
            "eligibility": "Fictional demo listing. Verify eligibility and details with a real provider before applying.",
            "required_skills": ["SQL", "Data Analysis", "Python"],
            "eligible_departments": ["CSE", "IT"],
            "eligible_years": ["Third Year", "Final Year"],
            "stipend": "Not specified",
        },
        {
            "company": "Demo Opportunity Board",
            "title": "Demo Accessibility Design Jam",
            "description": "A fictional, demo-only design challenge to prototype a more accessible student service.",
            "category": "Design",
            "location": "Online",
            "job_type": "Hackathon",
            "deadline": date.today() + timedelta(days=50),
            "eligibility": "Demo scenario for all student departments; no real organizer or registration is connected.",
            "required_skills": ["UI/UX", "Figma", "Accessibility", "Communication"],
            "eligible_departments": [],
            "eligible_years": [],
            "stipend": None,
        },
        {
            "company": "Demo Opportunity Board",
            "title": "Demo Data Storytelling Workshop",
            "description": "A fictional, demo-only workshop scenario for practicing data analysis and presentation.",
            "category": "Learning",
            "location": "Online",
            "job_type": "Workshop",
            "deadline": date.today() + timedelta(days=60),
            "eligibility": "Demo scenario; no real organizer, registration, or attendance is connected.",
            "required_skills": ["SQL", "Data Analysis", "Communication"],
            "eligible_departments": [],
            "eligible_years": [],
            "stipend": None,
        },
        {
            "company": "Demo Opportunity Board",
            "title": "Demo Student Project Microgrant",
            "description": "A fictional example of a student project funding opportunity for demonstrating filters.",
            "category": "Funding",
            "location": "Campus demo",
            "job_type": "Scholarship",
            "deadline": date.today() + timedelta(days=70),
            "eligibility": "Demo scenario only. This is not a real grant or campus partnership.",
            "required_skills": ["Project Management", "Communication"],
            "eligible_departments": [],
            "eligible_years": [],
            "stipend": "Example only",
        },
        {
            "company": "Demo Opportunity Board",
            "title": "Demo Open Source Fellowship",
            "description": "A fictional example of a project-based fellowship for trying the guest application tracker.",
            "category": "Software",
            "location": "Remote",
            "job_type": "Fellowship",
            "deadline": date.today() + timedelta(days=80),
            "eligibility": "Demo scenario only; no real sponsor or application submission is connected.",
            "required_skills": ["Git", "Python", "JavaScript"],
            "eligible_departments": [],
            "eligible_years": [],
            "stipend": "Not specified",
        },
    ]
    for data in demo_opportunities:
        existing_demo = (
            db.query(Opportunity)
            .filter(Opportunity.is_demo.is_(True), Opportunity.title == data["title"])
            .order_by(Opportunity.id.asc())
            .first()
        )
        if existing_demo is None:
            db.add(Opportunity(
                **data,
                source_label="Fictional demo data",
                status="open",
                is_demo=True,
            ))
