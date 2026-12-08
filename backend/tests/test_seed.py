import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import (
    Opportunity,
    Profile,
    Project,
    ProjectMember,
    ProjectRequirement,
    Skill,
    StudentSkill,
)
from app.seed import DEMO_PROFILES, DEMO_PROJECTS, seed_database


@pytest.fixture
def db():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    test_session = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    with test_session() as session:
        yield session
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def _profile(name: str, *, is_demo: bool = False, bio: str = "User-authored profile.") -> Profile:
    return Profile(
        name=name,
        branch="Computer Science",
        department="CSE",
        academic_year="Third Year",
        bio=bio,
        interests=["Personal research"],
        preferred_roles=["Researcher"],
        is_demo=is_demo,
    )


def _demo_counts(db: Session) -> tuple[int, int, int, int, int, int]:
    return (
        db.query(Profile).filter(Profile.is_demo.is_(True)).count(),
        db.query(Project).filter(Project.is_demo.is_(True)).count(),
        db.query(Opportunity).filter(Opportunity.is_demo.is_(True)).count(),
        db.query(StudentSkill).join(Profile).filter(Profile.is_demo.is_(True)).count(),
        db.query(ProjectRequirement).join(Project).filter(Project.is_demo.is_(True)).count(),
        db.query(ProjectMember).join(Project).filter(Project.is_demo.is_(True)).count(),
    )


def test_seed_is_idempotent(db: Session) -> None:
    seed_database(db)
    first_counts = _demo_counts(db)

    seed_database(db)

    assert _demo_counts(db) == first_counts
    assert first_counts[:3] == (
        len(DEMO_PROFILES),
        len(DEMO_PROJECTS),
        6,
    )
    assert all(profile.is_demo for profile in db.query(Profile).all())
    assert all(project.is_demo for project in db.query(Project).all())
    assert all(opportunity.is_demo for opportunity in db.query(Opportunity).all())


def test_seed_does_not_modify_non_demo_records_with_matching_names(db: Session) -> None:
    real_profile = _profile("Demo Aisha Patel", bio="Profile owned by a real user.")
    project_owner = _profile("User Project Owner")
    user_skill = Skill(name="User-created skill", category="Custom")
    db.add_all([real_profile, project_owner, user_skill])
    db.flush()
    user_skill_record = StudentSkill(
        profile_id=real_profile.id,
        skill_id=user_skill.id,
        proficiency=2,
    )
    db.add(user_skill_record)

    real_project = Project(
        title="Demo Campus Insight Dashboard",
        description="A user-owned project.",
        category="User category",
        team_size=2,
        is_demo=False,
    )
    db.add(real_project)
    db.flush()
    real_requirement = ProjectRequirement(
        project_id=real_project.id,
        skill_id=user_skill.id,
        importance=0.25,
    )
    real_member = ProjectMember(
        project_id=real_project.id,
        profile_id=project_owner.id,
        role="User-selected role",
    )
    real_opportunity = Opportunity(
        company="Real Organization",
        title="Software Engineering Intern",
        description="A user-managed listing.",
        category="Engineering",
        location="On site",
        job_type="Internship",
        eligibility="User-defined eligibility.",
        required_skills=["User-created skill"],
        eligible_departments=["CSE"],
        eligible_years=["Third Year"],
        stipend="User-defined stipend",
        source_label="User-submitted",
        status="open",
        is_demo=False,
    )
    db.add_all([real_requirement, real_member, real_opportunity])
    db.commit()

    seed_database(db)

    db.refresh(real_profile)
    db.refresh(real_project)
    db.refresh(real_opportunity)
    assert real_profile.is_demo is False
    assert real_profile.bio == "Profile owned by a real user."
    assert db.get(StudentSkill, user_skill_record.id) is not None
    assert db.query(Profile).filter(
        Profile.name == "Demo Aisha Patel",
        Profile.is_demo.is_(True),
    ).count() == 1

    assert real_project.is_demo is False
    assert real_project.description == "A user-owned project."
    assert db.get(ProjectRequirement, real_requirement.id) is not None
    assert db.get(ProjectMember, real_member.id) is not None
    assert db.query(Project).filter(
        Project.title == "Demo Campus Insight Dashboard",
        Project.is_demo.is_(True),
    ).count() == 1

    assert real_opportunity.is_demo is False
    assert real_opportunity.company == "Real Organization"
    assert real_opportunity.description == "A user-managed listing."
    assert db.query(Opportunity).filter(
        Opportunity.title == "Software Engineering Intern",
        Opportunity.is_demo.is_(True),
    ).count() == 1

    counts_after_first_seed = _demo_counts(db)
    seed_database(db)
    assert _demo_counts(db) == counts_after_first_seed
    assert db.get(StudentSkill, user_skill_record.id) is not None
    assert db.get(ProjectRequirement, real_requirement.id) is not None
    assert db.get(ProjectMember, real_member.id) is not None


def test_seed_rolls_back_all_changes_when_seeding_fails(db: Session) -> None:
    def fail_when_opportunity_is_flushed(
        session: Session,
        _flush_context: object,
        _instances: object,
    ) -> None:
        if any(isinstance(record, Opportunity) for record in session.new):
            raise RuntimeError("Simulated seed failure")

    event.listen(db, "before_flush", fail_when_opportunity_is_flushed)
    try:
        with pytest.raises(RuntimeError, match="Simulated seed failure"):
            seed_database(db)
    finally:
        event.remove(db, "before_flush", fail_when_opportunity_is_flushed)

    assert _demo_counts(db) == (0, 0, 0, 0, 0, 0)
    assert db.query(Skill).count() == 0
