from datetime import UTC

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.models.auth import User
from app.models.election import Candidate, Election
from app.schemas.common import NominationSubmitRequest
from app.services.audit_service import record_audit_event


def _nominations():
    # Direct ballot entries created by officials have no submitting account.
    return (
        select(Candidate, Election)
        .join(Election, Candidate.election_id == Election.id)
        .where(Candidate.user_id.is_not(None))
    )


def _serialize(candidate: Candidate, election: Election) -> dict:
    submitted = candidate.created_at
    if submitted.tzinfo is None:
        submitted = submitted.replace(tzinfo=UTC)
    return {
        "id": candidate.id,
        "electionId": election.id,
        "electionTitle": election.title,
        "electionStatus": election.status,
        "name": candidate.name,
        "partyOrAffiliation": candidate.party_or_affiliation,
        "constituencyName": candidate.constituency_name,
        "bio": candidate.bio,
        "nominationStatus": candidate.nomination_status,
        "submittedAt": submitted.astimezone(UTC).isoformat(),
    }


def list_nominations(db: Session, *, owner_id: str | None = None) -> list[dict]:
    query = _nominations()
    if owner_id is not None:
        query = query.where(Candidate.user_id == owner_id)
    rows = db.execute(query.order_by(Candidate.created_at.desc(), Candidate.id))
    return [_serialize(candidate, election) for candidate, election in rows]


def _require_editable(election: Election) -> None:
    if election.status not in {"draft", "upcoming", "scheduled", "open"} or election.closed_at:
        raise AppError(409, "ELECTION_LOCKED", "Nominations are closed for this election.")


def submit_nomination(db: Session, actor: User, payload: NominationSubmitRequest) -> dict:
    election = db.scalar(select(Election).where(Election.id == payload.electionId).with_for_update())
    if election is None:
        raise AppError(404, "ELECTION_NOT_FOUND", "Election not found.")
    _require_editable(election)
    existing = db.scalar(
        select(Candidate.id).where(
            Candidate.election_id == election.id,
            Candidate.user_id == actor.id,
            Candidate.nomination_status.in_(("submitted", "under_review", "approved")),
        )
    )
    if existing:
        raise AppError(409, "DUPLICATE_NOMINATION", "You already have a nomination for this election.")
    candidate = Candidate(
        election_id=election.id,
        user_id=actor.id,
        name=payload.name,
        party_or_affiliation=payload.partyOrAffiliation,
        constituency_name=payload.constituencyName,
        bio=payload.bio,
        nomination_status="submitted",
    )
    db.add(candidate)
    db.flush()
    result = _serialize(candidate, election)
    db.commit()
    return result


def review_nomination(db: Session, actor: User, nomination_id: str, status: str) -> dict:
    # Lock the nomination and its election until both the decision and audit event commit.
    row = db.execute(_nominations().where(Candidate.id == nomination_id).with_for_update()).one_or_none()
    if row is None:
        raise AppError(404, "NOMINATION_NOT_FOUND", "Nomination not found.")
    candidate, election = row
    _require_editable(election)
    if candidate.nomination_status not in {"submitted", "under_review"}:
        raise AppError(409, "NOMINATION_DECIDED", "This nomination is no longer pending review.")
    candidate.nomination_status = status
    record_audit_event(
        db,
        actor_role=actor.role,
        actor_id=actor.id,
        action=f"NOMINATION_{status.upper()}",
        resource_type="election",
        resource_id=election.id,
        detail=f"Candidate nomination {status}.",
    )
    result = _serialize(candidate, election)
    db.commit()
    return result
