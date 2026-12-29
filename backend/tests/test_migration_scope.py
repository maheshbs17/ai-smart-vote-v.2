from pathlib import Path
from unittest.mock import MagicMock

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from app.core import config as app_config
from app.models import Base
from sqlalchemy import create_engine, inspect


def migration(number):
    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    return ScriptDirectory.from_config(config).get_revision(f"20261201_{number:04}").module


def test_bootstrap_privileges_only_target_project_tables(monkeypatch):
    statements = []
    for number in (2, 5, 7):
        module = migration(number)
        ops = MagicMock()
        ops.get_bind.return_value.execute.return_value.scalar_one_or_none.return_value = True
        monkeypatch.setattr(module, "op", ops)
        module.upgrade()
        statements.extend(call.args[0].strip() for call in ops.execute.call_args_list)

    tables = set(Base.metadata.tables) | {"auth_sessions", "alembic_version"}
    expected = {
        f'REVOKE ALL ON TABLE public."{name}" FROM PUBLIC, anon, authenticated'
        for name in tables
    } | {
        f'ALTER TABLE public."{name}" ENABLE ROW LEVEL SECURITY'
        for name in tables
    }
    bucket_writes = [s for s in statements if s.startswith("INSERT INTO storage.buckets")]
    assert len(bucket_writes) == 6
    assert all("ON CONFLICT" not in s for s in bucket_writes)
    assert set(statements) - set(bucket_writes) == expected


def test_storage_setup_stops_if_managed_rls_is_missing(monkeypatch):
    module = migration(2)
    ops = MagicMock()
    ops.get_bind.return_value.execute.return_value.scalar_one_or_none.return_value = False
    monkeypatch.setattr(module, "op", ops)
    with pytest.raises(RuntimeError, match="RLS"):
        module.upgrade()
    assert all("storage.buckets" not in call.args[0] for call in ops.execute.call_args_list)


def test_alembic_check_ignores_unrelated_tables_and_uses_caller_transaction(monkeypatch):
    settings = app_config.Settings(database_url="sqlite://", _env_file=None)
    monkeypatch.setattr(app_config, "get_settings", lambda: settings)
    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    engine = create_engine("sqlite://")
    with engine.connect() as connection:
        config.attributes["connection"] = connection
        Base.metadata.create_all(connection)
        connection.exec_driver_sql("CREATE TABLE unrelated (id INTEGER PRIMARY KEY)")
        connection.commit()
        transaction = connection.begin()
        command.stamp(config, "head")
        command.check(config)
        assert connection.get_transaction() is transaction
        assert inspect(connection).has_table("unrelated")
        transaction.rollback()
        assert not connection.exec_driver_sql("SELECT * FROM alembic_version").all()

