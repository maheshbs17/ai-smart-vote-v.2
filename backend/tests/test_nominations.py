from datetime import UTC, datetime, timedelta

import pytest
from app.db import get_db
from app.dependencies.auth import get_supabase_claims
from app.main import app
from app.models import Base, User
from app.models.election import Candidate, Election
from app.models.governance import AuditEvent
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

ADMIN = "/api/v1/admin/nominations"
MINE = "/api/v1/candidate/nominations"
SUBMISSION = {
    "electionId": "union",
    "name": "Asha Rao",
    "partyOrAffiliation": "Independent",
    "constituencyName": "North campus",
    "bio": "I will publish meeting minutes.",
}


@pytest.fixture
def portal():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        for role in ("candidate", "administrator", "election_authority", "auditor", "citizen"):
            db.add(User(id=role, role=role))
        db.add(User(id="second", role="candidate"))
        for key, state in (("union", "upcoming"), ("past", "closed")):
            db.add(Election(
                id=key, title=f"Student {key}", status=state, description="College",
                instructions="Select a representative", starts_at=datetime.now(UTC) + timedelta(days=1),
                ends_at=datetime.now(UTC) + timedelta(days=2),
            ))
        db.commit()

    def get_session():
        with Session(engine) as db:
            yield db

    def login(user_id):
        app.dependency_overrides[get_supabase_claims] = lambda: {"sub": user_id}

    app.dependency_overrides[get_db] = get_session
    try:
        yield TestClient(app), login, engine
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


@pytest.mark.parametrize("role", ["administrator", "election_authority"])
def test_review_only_the_selected_nomination(portal, role):
    client, login, engine = portal
    login("candidate")
    response = client.post(MINE, json=SUBMISSION)
    assert response.status_code == 201
    first = response.json()
    assert client.post(MINE, json=SUBMISSION).status_code == 409
    login("second")
    second = client.post(MINE, json={**SUBMISSION, "name": "Sara Lee"}).json()
    assert client.get(MINE).json() == [second]
    public = "/api/v1/elections/union"
    assert client.get(public).json()["candidates"] == []
    login(role)
    listings = client.get(ADMIN).json()
    assert len(listings) == 2 and first in listings and second in listings
    assert first == {
        **SUBMISSION, "id": first["id"], "electionTitle": "Student union",
        "electionStatus": "upcoming", "nominationStatus": "submitted", "submittedAt": first["submittedAt"],
    }
    assert datetime.fromisoformat(first["submittedAt"])
    approval = {"nominationId": first["id"], "status": "approved"}
    assert client.patch(ADMIN, json=approval).json()["nominationStatus"] == "approved"
    assert client.patch(ADMIN, json={**approval, "status": "rejected"}).status_code == 409
    assert client.patch(ADMIN, json={"nominationId": second["id"], "status": "rejected"}).status_code == 200
    assert [c["id"] for c in client.get(public).json()["candidates"]] == [first["id"]]
    login("second")
    assert client.get(MINE).json()[0]["nominationStatus"] == "rejected"
    with Session(engine) as db:
        events = db.scalars(select(AuditEvent)).all()
        assert {e.action for e in events} == {"NOMINATION_APPROVED", "NOMINATION_REJECTED"}
        assert all(e.actor_role == role and e.resource_id == "union" for e in events)


def test_unauthorized_reviews_and_locked_records(portal):
    client, login, engine = portal
    assert client.get(ADMIN).status_code == 401
    login("candidate")
    assert client.post(MINE, json={**SUBMISSION, "electionId": "missing"}).status_code == 404
    assert client.post(MINE, json={**SUBMISSION, "electionId": "past"}).status_code == 409
    first = client.post(MINE, json=SUBMISSION).json()
    approval = {"nominationId": first["id"], "status": "approved"}
    for role in ("candidate", "auditor", "citizen"):
        login(role)
        assert client.get(ADMIN).status_code == 403
        assert client.patch(ADMIN, json=approval).status_code == 403
    login("administrator")
    assert client.patch(ADMIN, json={**approval, "status": "submitted"}).status_code == 422
    with Session(engine) as db:
        db.get(Election, "union").status = "closed"
        db.add(Candidate(id="direct", election_id="union", name="Direct", party_or_affiliation="Club", bio="Bio"))
        db.commit()
    assert client.patch(ADMIN, json=approval).status_code == 409
    assert client.patch(ADMIN, json={**approval, "nominationId": "direct"}).status_code == 404
    assert [n["nominationStatus"] for n in client.get(ADMIN).json()] == ["submitted"]
