import logging
import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Any, NoReturn

from app.core.config import get_settings
from app.core.exceptions import AppError

logger = logging.getLogger(__name__)
LEVELS = ("national", "state")


def _database_path() -> Path:
    configured_path = Path(get_settings().historical_elections_db_path)
    project_root = Path(__file__).resolve().parents[3]
    resolved_path = configured_path if configured_path.is_absolute() else project_root / configured_path
    return resolved_path.resolve()


def _connect_read_only() -> sqlite3.Connection:
    path = _database_path()
    if not path.is_file():
        raise AppError(
            503,
            "HISTORICAL_DATA_NOT_CONFIGURED",
            "Historical election data is unavailable. Import the supplied CSV files to enable it.",
        )

    connection = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=5)
    connection.row_factory = sqlite3.Row
    return connection


def _raise_data_unavailable(exc: sqlite3.Error) -> NoReturn:
    logger.exception("Historical election reference data could not be read")
    raise AppError(
        503,
        "HISTORICAL_DATA_UNAVAILABLE",
        "Historical election data could not be read. Re-import the supplied CSV files.",
    ) from exc


def get_historical_election_metadata() -> dict[str, Any]:
    try:
        with closing(_connect_read_only()) as connection:
            metadata: dict[str, Any] = {}
            for level in LEVELS:
                states = connection.execute(
                    """
                    SELECT DISTINCT state
                    FROM historical_results
                    WHERE level = ?
                    ORDER BY state COLLATE NOCASE
                    """,
                    (level,),
                ).fetchall()
                years = connection.execute(
                    """
                    SELECT DISTINCT year
                    FROM historical_results
                    WHERE level = ?
                    ORDER BY year DESC
                    """,
                    (level,),
                ).fetchall()
                total = connection.execute(
                    "SELECT COUNT(*) FROM historical_results WHERE level = ?",
                    (level,),
                ).fetchone()[0]
                metadata[level] = {
                    "totalRecords": total,
                    "states": [row["state"] for row in states],
                    "years": [row["year"] for row in years],
                }
            return metadata
    except sqlite3.Error as exc:
        _raise_data_unavailable(exc)


def _where_clause(
    level: str,
    state: str | None,
    year: int | None,
    search: str | None,
) -> tuple[str, list[Any]]:
    clauses = ["level = ?"]
    parameters: list[Any] = [level]
    if state:
        clauses.append("state = ?")
        parameters.append(state)
    if year is not None:
        clauses.append("year = ?")
        parameters.append(year)
    if search and search.strip():
        escaped_search = (
            search.strip()
            .replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_")
        )
        search_pattern = f"%{escaped_search}%"
        clauses.append(
            "("
            "state LIKE ? ESCAPE '\\' OR "
            "constituency_name LIKE ? ESCAPE '\\' OR "
            "candidate_name LIKE ? ESCAPE '\\' OR "
            "party_name LIKE ? ESCAPE '\\' OR "
            "party_abbreviation LIKE ? ESCAPE '\\'"
            ")",
        )
        parameters.extend([search_pattern] * 5)
    return " AND ".join(clauses), parameters


def search_historical_election_results(
    *,
    level: str,
    state: str | None,
    year: int | None,
    search: str | None,
    page: int,
    page_size: int,
) -> dict[str, Any]:
    where, parameters = _where_clause(level, state, year, search)
    offset = (page - 1) * page_size
    try:
        with closing(_connect_read_only()) as connection:
            total = connection.execute(
                f"SELECT COUNT(*) FROM historical_results WHERE {where}",
                parameters,
            ).fetchone()[0]
            rows = connection.execute(
                f"""
                SELECT
                    id, level, state, year, constituency_number,
                    constituency_name, constituency_type, candidate_name,
                    party_name, party_abbreviation, votes, electors
                FROM historical_results
                WHERE {where}
                ORDER BY year DESC, state COLLATE NOCASE,
                    constituency_name COLLATE NOCASE, votes DESC
                LIMIT ? OFFSET ?
                """,
                [*parameters, page_size, offset],
            ).fetchall()
    except sqlite3.Error as exc:
        _raise_data_unavailable(exc)

    results = [
        {
            "id": row["id"],
            "level": row["level"],
            "state": row["state"],
            "year": row["year"],
            "constituencyNumber": row["constituency_number"],
            "constituencyName": row["constituency_name"],
            "constituencyType": row["constituency_type"],
            "candidateName": row["candidate_name"],
            "partyName": row["party_name"],
            "partyAbbreviation": row["party_abbreviation"],
            "votes": row["votes"],
            "electors": row["electors"],
        }
        for row in rows
    ]
    return {
        "results": results,
        "totalRecords": total,
        "page": page,
        "pageSize": page_size,
    }
