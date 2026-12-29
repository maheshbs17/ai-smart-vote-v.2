from typing import Annotated, Literal

from app.services.historical_elections import (
    get_historical_election_metadata,
    search_historical_election_results,
)
from fastapi import APIRouter, Query

router = APIRouter(prefix="/historical-elections", tags=["historical elections"])


@router.get("/metadata")
def historical_election_metadata() -> dict:
    return get_historical_election_metadata()


@router.get("/results")
def historical_election_results(
    level: Literal["national", "state"],
    state: Annotated[str | None, Query(max_length=100)] = None,
    year: Annotated[int | None, Query(ge=1900, le=2100)] = None,
    search: Annotated[str | None, Query(max_length=120)] = None,
    page: Annotated[int, Query(ge=1, le=100_000)] = 1,
    page_size: Annotated[int, Query(ge=1, le=50)] = 20,
) -> dict:
    return search_historical_election_results(
        level=level,
        state=state,
        year=year,
        search=search,
        page=page,
        page_size=page_size,
    )
