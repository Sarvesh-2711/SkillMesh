from types import SimpleNamespace

from sqlalchemy import create_mock_engine
from sqlalchemy.orm import configure_mappers
from sqlalchemy.schema import CreateTable

from app import database
from app.models import ActionItem


def test_postgres_legacy_url_is_normalized() -> None:
    assert database.normalize_database_url("postgres://user:pass@localhost/skillmesh") == (
        "postgresql://user:pass@localhost/skillmesh"
    )
    assert database.normalize_database_url("postgresql://user:pass@localhost/skillmesh") == (
        "postgresql://user:pass@localhost/skillmesh"
    )


def test_sqlite_connection_options_are_only_used_for_sqlite(monkeypatch) -> None:
    calls = []

    def capture_engine(url: str, **kwargs: object) -> object:
        calls.append((url, kwargs))
        return object()

    monkeypatch.setattr(database, "create_engine", capture_engine)

    database.create_database_engine("sqlite:///./local.db")
    database.create_database_engine("postgres://user:pass@localhost/skillmesh")

    assert calls[0] == (
        "sqlite:///./local.db",
        {"connect_args": {"check_same_thread": False}},
    )
    assert calls[1] == (
        "postgresql://user:pass@localhost/skillmesh",
        {"connect_args": {}},
    )


def test_legacy_column_migration_skips_postgres(monkeypatch) -> None:
    postgres_engine = SimpleNamespace(dialect=SimpleNamespace(name="postgresql"))

    def reject_inspection(_engine: object) -> None:
        raise AssertionError("SQLite migration must not inspect PostgreSQL")

    monkeypatch.setattr(database, "engine", postgres_engine)
    monkeypatch.setattr(database, "inspect", reject_inspection)

    database.migrate_legacy_columns()


def test_model_schema_and_relationships_compile_for_postgres() -> None:
    configure_mappers()
    postgres_engine = create_mock_engine("postgresql://", lambda *_args, **_kwargs: None)

    assert ActionItem.__tablename__ in database.Base.metadata.tables
    for table in database.Base.metadata.sorted_tables:
        assert str(CreateTable(table).compile(dialect=postgres_engine.dialect))
