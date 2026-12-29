import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, MapPin, RefreshCw, Users } from "lucide-react";
import { StatusBadge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Skeleton } from "../../components/ui/Skeleton";
import { electionApi } from "../../services/api";
import type { Election, ElectionScope } from "../../types";

type View = "home" | "elections" | "schedule";
type Scope = ElectionScope | "all";
type Listing = Pick<Election, "id" | "title" | "scope" | "constituency" | "description" | "startsAt" | "endsAt"> & {
  status: string;
  candidateCount?: number;
};

const dateFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
});

function period(entry: Listing, now: number) {
  const start = Date.parse(entry.startsAt);
  const end = Date.parse(entry.endsAt);
  if (!(start < end)) return null;
  if (entry.status === "published") return "Results published";
  if (entry.status === "closed") return "Closed";
  if (!["open", "upcoming", "scheduled", "planned"].includes(entry.status)) return null;
  if (end <= now) return "Ended";
  if (start > now) return "Upcoming";
  return entry.status === "open" ? "Active" : "Awaiting opening";
}

function getListings(items: Listing[], now: number, view: View, scope: Scope) {
  return items.flatMap((entry) => {
    if (scope !== "all" && entry.scope !== scope) return [];
    const label = period(entry, now);
    if (!label || (view !== "schedule" && label !== "Active" && label !== "Upcoming")) return [];
    return [{ ...entry, label }];
  }).sort((a, b) => {
    if (view !== "schedule") {
      if (a.label !== b.label) return a.label === "Active" ? -1 : 1;
      if (a.label === "Active") return Date.parse(a.endsAt) - Date.parse(b.endsAt);
    }
    return Date.parse(a.startsAt) - Date.parse(b.startsAt);
  });
}

function ElectionCards({ entries, view, checkedAt, emptyState }: {
  entries: ReturnType<typeof getListings>;
  view: View;
  checkedAt?: number;
  emptyState?: ReactNode;
}) {
  const active = entries.filter((entry) => entry.label === "Active");
  const upcoming = entries.filter((entry) => entry.label === "Upcoming");
  const visible = view !== "home" ? entries : active.length && upcoming.length
    ? [active[0], upcoming[0]] : entries.slice(0, 2);
  return (
    <div className="space-y-4">
      {view !== "schedule" && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-dark-olive">
          <p className="font-semibold" aria-live="polite">
            {active.length} active · {upcoming.length} upcoming
            {entries.length > visible.length && <span className="font-normal"> · Showing {visible.length} of {entries.length}</span>}
          </p>
          {checkedAt !== undefined && (
            <p className="text-xs text-dark-olive/75">
              Last checked{" "}
              <time dateTime={new Date(checkedAt).toISOString()}>{new Date(checkedAt).toLocaleString()}</time>
            </p>
          )}
        </div>
      )}
      {!visible.length ? emptyState : <div className={`grid gap-4 ${visible.length > 1 ? "md:grid-cols-2" : ""}`}>
        {visible.map((entry) => (
          <Card key={entry.id} className="min-w-0 space-y-4 text-dark-olive [overflow-wrap:anywhere]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge variant={entry.label === "Active" ? "success" : entry.label === "Upcoming" ? "info" : "neutral"}>
                {entry.label}
              </StatusBadge>
              {entry.scope && <span className="text-xs font-bold uppercase tracking-wider text-olive-deep">{entry.scope}</span>}
            </div>
            <div>
              <h3 className="font-heading text-xl font-bold">{entry.title}</h3>
              {entry.description && view !== "schedule" && (
                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-dark-olive/80">{entry.description}</p>
              )}
            </div>
            <dl className="grid gap-2 border-t border-soft-border pt-3 text-sm">
              {(["startsAt", "endsAt"] as const).map((field) => (
                <div key={field} className="flex flex-wrap gap-x-3">
                  <dt className="w-12 font-semibold">{field === "startsAt" ? "Starts" : "Ends"}</dt>
                  <dd><time dateTime={entry[field]}>{dateFormat.format(new Date(entry[field]))}</time></dd>
                </div>
              ))}
            </dl>
            {(entry.constituency || entry.candidateCount !== undefined) && (
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-dark-olive/80">
                {entry.constituency && (
                  <span className="flex items-center gap-1.5"><MapPin aria-hidden="true" className="h-4 w-4 shrink-0" />{entry.constituency}</span>
                )}
                {entry.candidateCount !== undefined && (
                  <span className="flex items-center gap-1.5">
                    <Users aria-hidden="true" className="h-4 w-4" />
                    {entry.candidateCount} approved {entry.candidateCount === 1 ? "candidate" : "candidates"}
                  </span>
                )}
              </div>
            )}
          </Card>
        ))}
      </div>}
    </div>
  );
}

function EmptyPublicSchedule({ view, scope }: { view: View; scope: Scope }) {
  return (
    <div role="status" className="flex items-center gap-4 rounded-2xl border border-soft-border bg-ivory-warm p-4 text-dark-olive">
      <CalendarDays aria-hidden="true" className="h-6 w-6 shrink-0 text-olive-deep" />
      <div>
        <p className="font-heading font-semibold">
          {scope !== "all" ? "No matching public elections" : view === "schedule" ? "No public schedule available" : "No upcoming or active public elections"}
        </p>
        <p className="mt-1 text-sm text-dark-olive/80">
          {scope !== "all" ? "Select another scope to see other elections."
            : "Check the schedule again when the election authority announces new dates."}
        </p>
      </div>
    </div>
  );
}

export function PublicElectionListings({ view }: { view: View }) {
  const [scope, setScope] = useState<Scope>("all");
  const [now, setNow] = useState(Date.now);
  const query = useQuery({
    queryKey: ["public-elections"],
    queryFn: ({ signal }) => electionApi.list(signal),
    retry: false,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const listings = (query.data ?? []).map((el) => ({
    ...el, candidateCount: el.candidates?.filter((c) => c.nominationStatus === "approved").length,
  }));
  const entries = getListings(listings, Math.max(now, query.dataUpdatedAt), view, scope);
  return (
    <div className="space-y-6">
      <section aria-label="Public elections" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {view === "elections" ? (
            <div role="group" aria-label="Election scope" className="flex flex-wrap gap-2">
              {(["all", "national", "state", "municipal", "local"] as const).map((option) => (
                <Button key={option} className="capitalize" size="sm" variant={scope === option ? "primary" : "outline"}
                  aria-pressed={scope === option} onClick={() => setScope(option)}>{option}</Button>
              ))}
            </div>
          ) : <span className="text-sm font-medium text-dark-olive/75">Times shown in your local time zone</span>}
          <Button size="sm" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh
          </Button>
        </div>
        {query.isError || query.fetchStatus === "paused" ? (
          <p role="alert" className="rounded-xl bg-terracotta-soft p-4 text-dark-olive">
            Unable to load public elections. Refresh to try again.
          </p>
        ) : query.isPending ? (
          <div role="status"><span className="sr-only">Loading public elections</span><Skeleton className="h-48" /></div>
        ) : (
          <ElectionCards
            entries={entries}
            view={view}
            checkedAt={query.dataUpdatedAt}
            emptyState={<EmptyPublicSchedule view={view} scope={scope} />}
          />
        )}
      </section>
    </div>
  );
}
