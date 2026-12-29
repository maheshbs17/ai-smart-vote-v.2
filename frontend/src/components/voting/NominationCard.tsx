import type { ReactNode } from "react";
import type { Nomination } from "../../types";
import { StatusBadge } from "../ui/Badge";

const statusLabels = {
  submitted: "Pending review",
  under_review: "Under review",
  approved: "Approved",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

export function isPending(nomination: Nomination) {
  return nomination.nominationStatus === "submitted" || nomination.nominationStatus === "under_review";
}

export function NominationCard({ nomination, children }: { nomination: Nomination; children?: ReactNode }) {
  const { name, electionTitle, partyOrAffiliation, constituencyName, bio, nominationStatus, submittedAt } = nomination;
  const variant = nominationStatus === "approved" ? "success" : nominationStatus === "rejected" ? "error" :
    isPending(nomination) ? "warning" : "neutral";
  return (
    <article
      aria-label={`${name} — ${electionTitle}`}
      className="min-w-0 space-y-4 rounded-2xl border border-soft-border bg-white p-4 text-sm text-dark-olive [overflow-wrap:anywhere] sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-heading text-lg font-bold">{name}</h3>
          <p className="mt-0.5 font-medium text-olive-deep">{partyOrAffiliation || "Affiliation not provided"}</p>
        </div>
        <StatusBadge variant={variant}>{statusLabels[nominationStatus]}</StatusBadge>
      </div>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-xs font-semibold text-dark-olive/70">Election</dt>
          <dd className="mt-1 font-semibold">{electionTitle}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-dark-olive/70">Constituency</dt>
          <dd className="mt-1 font-semibold">{constituencyName || "Not provided"}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-xs font-semibold text-dark-olive/70">Profile &amp; public disclosure</dt>
          <dd className="mt-1 whitespace-pre-wrap leading-relaxed">{bio || "Not provided"}</dd>
        </div>
      </dl>
      {(submittedAt || children) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-soft-border pt-3">
          {submittedAt && (
            <span className="text-xs text-dark-olive/75">
              Submitted <time dateTime={submittedAt}>{new Date(submittedAt).toLocaleString(undefined, {
                dateStyle: "medium", timeStyle: "short",
              })}</time>
            </span>
          )}
          {children}
        </div>
      )}
    </article>
  );
}
