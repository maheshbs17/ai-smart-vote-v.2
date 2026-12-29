#!/usr/bin/env python3
"""Import user-provided election CSVs into a local, ignored SQLite search cache."""

import argparse
import csv
import os
import sqlite3
import tempfile
from contextlib import closing
from decimal import Decimal, InvalidOperation
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUTPUT = ROOT / "database" / "local" / "historical_elections.sqlite3"
FIELDS = (
    "level",
    "state",
    "year",
    "constituency_number",
    "constituency_name",
    "constituency_type",
    "candidate_name",
    "party_name",
    "party_abbreviation",
    "votes",
    "electors",
)
SOURCES = {
    "national": {
        "state": "st_name",
        "year": "year",
        "number": "pc_no",
        "name": "pc_name",
        "type": "pc_type",
    },
    "state": {
        "state": "st_name",
        "year": "year",
        "number": "ac_no",
        "name": "ac_name",
        "type": "ac_type",
    },
}


def clean_text(value: str | None) -> str | None:
    if value is None:
        return None
    normalized = value.strip()
    return None if normalized.casefold() in {"", "nan", "none", "null"} else normalized


def parse_integer(value: str | None) -> int | None:
    normalized = clean_text(value)
    if normalized is None:
        return None
    try:
        number = Decimal(normalized.replace(",", ""))
    except InvalidOperation:
        return None
    if not number.is_finite() or number != number.to_integral_value():
        return None
    return int(number)


def parse_year(value: str | None) -> int | None:
    year = parse_integer(value)
    return year if year is not None and 1900 <= year <= 2100 else None


def insert_file(connection: sqlite3.Connection, level: str, path: Path) -> tuple[int, int]:
    mapping = SOURCES[level]
    imported = 0
    skipped = 0
    required_columns = {mapping["state"], mapping["year"], mapping["name"], "cand_name"}
    with path.open("r", encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        actual_columns = set(reader.fieldnames or ())
        missing_columns = required_columns - actual_columns
        if missing_columns:
            raise ValueError(
                f"{path.name} is missing required columns: {', '.join(sorted(missing_columns))}",
            )

        batch: list[tuple[object, ...]] = []
        for row in reader:
            state = clean_text(row.get(mapping["state"]))
            year = parse_year(row.get(mapping["year"]))
            constituency_name = clean_text(row.get(mapping["name"]))
            if not state or year is None or constituency_name is None:
                skipped += 1
                continue
            batch.append(
                (
                    level,
                    state,
                    year,
                    clean_text(row.get(mapping["number"])),
                    constituency_name,
                    clean_text(row.get(mapping["type"])),
                    clean_text(row.get("cand_name")),
                    clean_text(row.get("partyname")),
                    clean_text(row.get("partyabbre")),
                    parse_integer(row.get("totvotpoll")),
                    parse_integer(row.get("electors")),
                ),
            )
            if len(batch) >= 2000:
                connection.executemany(
                    f"""
                    INSERT INTO historical_results ({", ".join(FIELDS)})
                    VALUES ({", ".join("?" for _ in FIELDS)})
                    """,
                    batch,
                )
                imported += len(batch)
                batch.clear()

        if batch:
            connection.executemany(
                f"""
                INSERT INTO historical_results ({", ".join(FIELDS)})
                VALUES ({", ".join("?" for _ in FIELDS)})
                """,
                batch,
            )
            imported += len(batch)
    return imported, skipped


def create_database(
    output: Path,
    national_csv: Path,
    state_csv: Path,
) -> tuple[int, int, int, int]:
    output.parent.mkdir(parents=True, exist_ok=True)
    handle, temp_name = tempfile.mkstemp(prefix="historical-elections-", suffix=".sqlite3", dir=output.parent)
    os.close(handle)
    temp_path = Path(temp_name)
    try:
        with closing(sqlite3.connect(temp_path)) as connection, connection:
            connection.execute(
                """
                CREATE TABLE historical_results (
                    id INTEGER PRIMARY KEY,
                    level TEXT NOT NULL CHECK (level IN ('national', 'state')),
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
            national_imported, national_skipped = insert_file(
                connection,
                "national",
                national_csv,
            )
            state_imported, state_skipped = insert_file(connection, "state", state_csv)
            connection.executescript(
                """
                CREATE INDEX historical_results_level_state_year
                    ON historical_results (level, state, year DESC);
                CREATE INDEX historical_results_level_constituency
                    ON historical_results (level, constituency_name COLLATE NOCASE);
                """,
            )
        os.replace(temp_path, output)
    finally:
        temp_path.unlink(missing_ok=True)
    return national_imported, national_skipped, state_imported, state_skipped


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--national-csv", type=Path, required=True)
    parser.add_argument("--state-csv", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    national = args.national_csv.expanduser().resolve()
    state = args.state_csv.expanduser().resolve()
    if not national.is_file() or not state.is_file():
        raise FileNotFoundError("Both national and state election CSV files must exist.")
    (
        imported_national,
        skipped_national,
        imported_state,
        skipped_state,
    ) = create_database(args.output.resolve(), national, state)
    print(f"National records imported: {imported_national}; rows skipped: {skipped_national}")
    print(f"State records imported: {imported_state}; rows skipped: {skipped_state}")
    print(f"Local search database created: {args.output.resolve()}")


if __name__ == "__main__":
    main()
