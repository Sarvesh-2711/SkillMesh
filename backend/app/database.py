import os
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.engine.url import make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker


def normalize_database_url(database_url: str) -> str:
    if database_url.startswith("postgres://"):
        return "postgresql://" + database_url.removeprefix("postgres://")
    return database_url


def create_database_engine(database_url: str) -> Engine:
    normalized_url = normalize_database_url(database_url)
    is_sqlite = make_url(normalized_url).get_backend_name() == "sqlite"
    return create_engine(
        normalized_url,
        connect_args={"check_same_thread": False} if is_sqlite else {},
    )


DATABASE_URL = normalize_database_url(os.getenv("DATABASE_URL", "sqlite:///./skillmesh.db"))
engine = create_database_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def migrate_legacy_columns() -> None:
    if engine.dialect.name != "sqlite":
        return

    inspector = inspect(engine)
    profile_columns = {column["name"] for column in inspector.get_columns("profiles")}
    meeting_columns = (
        {column["name"] for column in inspector.get_columns("meetings")}
        if "meetings" in inspector.get_table_names()
        else set()
    )
    opportunity_columns = (
        {column["name"] for column in inspector.get_columns("opportunities")}
        if "opportunities" in inspector.get_table_names()
        else set()
    )
    with engine.begin() as connection:
        if "interests" not in profile_columns:
            connection.execute(text("ALTER TABLE profiles ADD COLUMN interests JSON NOT NULL DEFAULT '[]'"))
        if "preferred_roles" not in profile_columns:
            connection.execute(text("ALTER TABLE profiles ADD COLUMN preferred_roles JSON NOT NULL DEFAULT '[]'"))
        meeting_additions = {
            "project_id": "VARCHAR(36) REFERENCES projects(id)",
            "timezone": "VARCHAR(80) NOT NULL DEFAULT 'UTC'",
            "meeting_type": "VARCHAR(50) NOT NULL DEFAULT 'General Meeting'",
            "room_url": "VARCHAR(1000) NOT NULL DEFAULT ''",
            "created_at": "DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP",
        }
        for column, definition in meeting_additions.items():
            if column not in meeting_columns:
                connection.execute(text(f"ALTER TABLE meetings ADD COLUMN {column} {definition}"))
        opportunity_additions = {
            "eligibility": "TEXT NOT NULL DEFAULT ''",
            "required_skills": "JSON NOT NULL DEFAULT '[]'",
            "eligible_departments": "JSON NOT NULL DEFAULT '[]'",
            "eligible_years": "JSON NOT NULL DEFAULT '[]'",
            "stipend": "VARCHAR(100)",
            "source_label": "VARCHAR(100) NOT NULL DEFAULT 'Demo-only'",
            "status": "VARCHAR(20) NOT NULL DEFAULT 'open'",
        }
        for column, definition in opportunity_additions.items():
            if column not in opportunity_columns:
                connection.execute(text(f"ALTER TABLE opportunities ADD COLUMN {column} {definition}"))

