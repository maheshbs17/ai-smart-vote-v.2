import sqlite3
from contextlib import closing
from pathlib import Path

import pytest
from app.core.exceptions import AppError
from app.main import app
from app.services import historical_elections
from fastapi.testclient import TestClient

from scripts.import_historical_elections import create_database


def _create_reference_database(path: Path) -> None:
    with sqlite3.connect(path) as connection:
        connection.execute(
            """
            CREATE TABLE historical_results (
                id INTEGER PRIMARY KEY,
                level TEXT NOT NULL,
                state TEXT NOT NULL,
                year INTEGER NOT NULL,
                constituency_number TEXT,
                constituency_name TEXT NOT NULL,
                constituency_type TEXT,
                candidate_name TEXT,
                party_name TEXT,
                party_abbreviation TEXT,
                votes INTEGER,
                electors INTEGER
            )
            """,
        )
        connection.executemany(
            """
            INSERT INTO historical_results
                (level, state, year, constituency_name, candidate_name, party_name, votes)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            [
                ("national", "Chattisgarh", 2014, "Raipur", "Candidate A", "Party A", 120),
                ("national", "Chattisgarh", 2014, "Durg", "Candidate B", "Party B", 90),
                ("national", "Odisha", 2009, "Cuttack", "Candidate C", "Party C", 80),
            ],
        )


def test_historical_metadata_and_search_use_filtered_pagination(tmp_path, monkeypatch):
    database_path = tmp_path / "historical.sqlite3"
    _create_reference_database(database_path)
    monkeypatch.setattr(historical_elections, "_database_path", lambda: database_path)

    metadata = historical_elections.get_historical_election_metadata()
    page = historical_elections.search_historical_election_results(
        level="national",
        state="Chattisgarh",
        year=2014,
        search="Candidate",
        page=2,
        page_size=1,
    )

    assert metadata["national"] == {
        "totalRecords": 3,
        "states": ["Chattisgarh", "Odisha"],
        "years": [2014, 2009],
    }
    assert page["totalRecords"] == 2
    assert page["page"] == 2
    assert page["results"][0]["constituencyName"] == "Raipur"
    with (
        pytest.raises(sqlite3.OperationalError),
        closing(historical_elections._connect_read_only()) as connection,
    ):
        connection.execute("DELETE FROM historical_results")


def test_historical_search_escapes_like_wildcards(tmp_path, monkeypatch):
    database_path = tmp_path / "historical.sqlite3"
    _create_reference_database(database_path)
    monkeypatch.setattr(historical_elections, "_database_path", lambda: database_path)

    response = historical_elections.search_historical_election_results(
        level="national",
        state=None,
        year=None,
        search="%",
        page=1,
        page_size=10,
    )

    assert response["totalRecords"] == 0
    assert response["results"] == []


def test_missing_historical_cache_returns_explicit_unavailable_error(tmp_path, monkeypatch):
    monkeypatch.setattr(
        historical_elections,
        "_database_path",
        lambda: tmp_path / "missing.sqlite3",
    )

    with pytest.raises(AppError) as error:
        historical_elections.get_historical_election_metadata()

    assert error.value.status_code == 503
    assert error.value.code == "HISTORICAL_DATA_NOT_CONFIGURED"


def test_public_results_endpoint_validates_and_returns_paginated_data(tmp_path, monkeypatch):
    database_path = tmp_path / "historical.sqlite3"
    _create_reference_database(database_path)
    monkeypatch.setattr(historical_elections, "_database_path", lambda: database_path)
    client = TestClient(app)

    response = client.get(
        "/api/v1/historical-elections/results",
        params={"level": "national", "state": "Chattisgarh", "page": 2, "page_size": 1},
    )
    invalid_response = client.get(
        "/api/v1/historical-elections/results",
        params={"level": "national", "page_size": 51},
    )

    assert response.status_code == 200
    assert response.json()["results"][0]["constituencyName"] == "Raipur"
    assert response.json()["totalRecords"] == 2
    assert invalid_response.status_code == 422


def test_csv_import_reports_imported_and_skipped_rows(tmp_path):
    headers = (
        "st_name,year,pc_no,pc_name,pc_type,ac_no,ac_name,ac_type,"
        "cand_name,partyname,partyabbre,totvotpoll,electors\n"
    )
    national = tmp_path / "national.csv"
    national.write_text(
        headers
        + "Test State,2014,1,North,GEN,,, ,Candidate,Party,P,100,200\n"
        + "Test State,not-a-year,2,South,GEN,,, ,Candidate,Party,P,50,100\n",
        encoding="utf-8",
    )
    state = tmp_path / "state.csv"
    state.write_text(
        headers
        + "Test State,1985.0,,North,,1,North,GEN,Candidate,Party,P,100,200\n"
        + "Test State,1985.0,, , ,2,,GEN,Candidate,Party,P,50,100\n",
        encoding="utf-8",
    )
    output = tmp_path / "cache.sqlite3"

    result = create_database(output, national, state)

    assert result == (1, 1, 1, 1)
    with sqlite3.connect(output) as connection:
        assert connection.execute("SELECT COUNT(*) FROM historical_results").fetchone()[0] == 2
