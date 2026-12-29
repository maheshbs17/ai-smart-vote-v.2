import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { ApiError, historicalElectionApi } from "../../services/api";
import type { HistoricalElectionResult } from "../../types";
import { Card } from "../ui/Card";
import { EmptyState } from "../ui/EmptyState";
import { Skeleton } from "../ui/Skeleton";
import { normalizeStateName, StateOutlineMap } from "./StateOutlineMap";

const NUMBER_FORMAT = new Intl.NumberFormat("en-IN");

function formatNumber(value: number | null): string {
  return value === null ? "—" : NUMBER_FORMAT.format(value);
}

function unavailableMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 503) {
    return "Historical data is not available yet. Import both supplied CSV files to the local reference database.";
  }
  return "Unable to load historical election records. Please try again later.";
}

function ResultRows({ rows }: { rows: HistoricalElectionResult[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-soft-border text-xs uppercase tracking-wide text-dark-olive/65">
            <th className="px-3 py-3 font-semibold">Year</th>
            <th className="px-3 py-3 font-semibold">State</th>
            <th className="px-3 py-3 font-semibold">Constituency</th>
            <th className="px-3 py-3 font-semibold">Candidate</th>
            <th className="px-3 py-3 font-semibold">Party</th>
            <th className="px-3 py-3 text-right font-semibold">Electors</th>
            <th className="px-3 py-3 text-right font-semibold">Votes</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((result) => (
            <tr className="border-b border-soft-border/70 last:border-0" key={result.id}>
              <td className="px-3 py-3">{result.year}</td>
              <td className="px-3 py-3">{result.state}</td>
              <td className="px-3 py-3">
                {result.constituencyName}
                {result.constituencyType ? ` (${result.constituencyType})` : ""}
              </td>
              <td className="px-3 py-3">{result.candidateName ?? "Not recorded"}</td>
              <td className="px-3 py-3">
                {result.partyAbbreviation ?? result.partyName ?? "Not recorded"}
              </td>
              <td className="px-3 py-3 text-right tabular-nums">{formatNumber(result.electors)}</td>
              <td className="px-3 py-3 text-right tabular-nums">{formatNumber(result.votes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function HistoricalElectionExplorer({
  variant = "full",
}: {
  variant?: "full" | "preview";
}) {
  const isPreview = variant === "preview";
  const [level, setLevel] = useState<"national" | "state">("national");
  const [state, setState] = useState("");
  const [year, setYear] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const metadataQuery = useQuery({
    queryKey: ["historical-elections", "metadata"],
    queryFn: ({ signal }) => historicalElectionApi.getMetadata(signal),
    enabled: !isPreview,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const resultsQuery = useQuery({
    queryKey: [
      "historical-elections",
      isPreview ? "preview" : "results",
      level,
      state,
      year,
      search,
      page,
    ],
    queryFn: ({ signal }) =>
      historicalElectionApi.search(
        {
          level,
          state: isPreview ? undefined : state || undefined,
          year: isPreview || !year ? undefined : Number(year),
          search: isPreview ? undefined : search,
          page: isPreview ? 1 : page,
          pageSize: isPreview ? 3 : 10,
        },
        signal,
      ),
    retry: false,
    staleTime: 60 * 1000,
  });

  const metadata = metadataQuery.data?.[level];
  const pageCount = Math.max(
    1,
    Math.ceil((resultsQuery.data?.totalRecords ?? 0) / (resultsQuery.data?.pageSize ?? 10)),
  );

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  }

  function changeLevel(nextLevel: "national" | "state") {
    setLevel(nextLevel);
    setState("");
    setYear("");
    setPage(1);
  }

  function changeState(nextState: string) {
    const matchingState = metadata?.states.find(
      (item) => normalizeStateName(item) === normalizeStateName(nextState),
    );
    setState(nextState ? matchingState ?? nextState : "");
    setPage(1);
  }

  function changeYear(nextYear: string) {
    setYear(nextYear);
    setPage(1);
  }

  if (isPreview) {
    return (
      <Card className="space-y-5" variant="ivory">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-heading text-xs font-bold uppercase tracking-[0.18em] text-olive-deep">
              Historical election archive
            </p>
            <h2
              className="mt-2 font-display text-3xl font-semibold text-dark-olive"
              id="historical-elections-heading"
            >
              Explore past results
            </h2>
          </div>
          <Link
            className="font-semibold text-terracotta-deep underline-offset-4 hover:underline"
            to="/constituencies"
          >
            Search records and view map
          </Link>
        </div>
        <p className="max-w-3xl text-sm text-dark-olive/75">
          Browse aggregated national and state election records from the supplied datasets.
          These are historical references, not current results or eligibility records.
        </p>
        {resultsQuery.isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : resultsQuery.isError ? (
          <p className="text-sm text-terracotta-deep" role="alert">
            {unavailableMessage(resultsQuery.error)}
          </p>
        ) : resultsQuery.data?.results.length ? (
          <ResultRows rows={resultsQuery.data.results} />
        ) : (
          <p className="text-sm text-dark-olive/70">No historical records are available.</p>
        )}
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="space-y-5" variant="ivory">
        <div>
          <p className="font-heading text-xs font-bold uppercase tracking-[0.18em] text-olive-deep">
            Historical election archive
          </p>
          <h2
            className="mt-2 font-display text-3xl font-semibold text-dark-olive"
            id="historical-elections-heading"
          >
            Search past election results
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-dark-olive/75">
            Results are aggregated historical records from the supplied datasets. They are not
            current or official election results and are not used for voter eligibility or voting.
          </p>
        </div>

        <form
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_2fr_auto]"
          onSubmit={submitSearch}
          role="search"
        >
          <label className="sr-only" htmlFor="historical-level">Election level</label>
          <select
            className="rounded-xl border border-soft-border bg-white px-3 py-2.5 text-sm"
            id="historical-level"
            onChange={(event) =>
              changeLevel(event.target.value === "state" ? "state" : "national")
            }
            value={level}
          >
            <option value="national">National election</option>
            <option value="state">State election</option>
          </select>
          <label className="sr-only" htmlFor="historical-state">State</label>
          <select
            className="rounded-xl border border-soft-border bg-white px-3 py-2.5 text-sm"
            disabled={!metadata}
            id="historical-state"
            onChange={(event) => changeState(event.target.value)}
            value={state}
          >
            <option value="">All states</option>
            {(metadata?.states ?? []).map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
          <label className="sr-only" htmlFor="historical-year">Election year</label>
          <select
            className="rounded-xl border border-soft-border bg-white px-3 py-2.5 text-sm"
            disabled={!metadata}
            id="historical-year"
            onChange={(event) => changeYear(event.target.value)}
            value={year}
          >
            <option value="">All years</option>
            {(metadata?.years ?? []).map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
          <label className="sr-only" htmlFor="historical-search">Search results</label>
          <input
            className="min-w-0 rounded-xl border border-soft-border bg-white px-3 py-2.5 text-sm"
            id="historical-search"
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Candidate, party, constituency…"
            value={searchInput}
          />
          <button
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-dark-olive px-4 py-2.5 text-sm font-semibold text-white hover:bg-olive-deep"
            type="submit"
          >
            <Search aria-hidden="true" className="h-4 w-4" />
            Search
          </button>
        </form>
        {metadataQuery.isError && (
          <p className="text-sm text-terracotta-deep" role="alert">
            {unavailableMessage(metadataQuery.error)}
          </p>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(18rem,0.8fr)]">
        <Card className="min-w-0" variant="default">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-lg font-bold text-dark-olive">
              Election records
            </h3>
            {resultsQuery.data && (
              <p className="text-xs text-dark-olive/65" aria-live="polite">
                {NUMBER_FORMAT.format(resultsQuery.data.totalRecords)} records
              </p>
            )}
          </div>
          {resultsQuery.isLoading ? (
            <Skeleton className="h-56 w-full" />
          ) : resultsQuery.isError ? (
            <p className="py-8 text-center text-sm text-terracotta-deep" role="alert">
              {unavailableMessage(resultsQuery.error)}
            </p>
          ) : resultsQuery.data?.results.length ? (
            <>
              <ResultRows rows={resultsQuery.data.results} />
              <div className="mt-5 flex items-center justify-between gap-4">
                <button
                  className="rounded-xl border border-soft-border px-4 py-2 text-sm font-semibold text-dark-olive disabled:opacity-40"
                  disabled={page <= 1 || resultsQuery.isFetching}
                  onClick={() => setPage((current) => current - 1)}
                  type="button"
                >
                  Previous
                </button>
                <p className="text-sm text-dark-olive/70" aria-live="polite">
                  Page {page} of {pageCount}
                </p>
                <button
                  className="rounded-xl border border-soft-border px-4 py-2 text-sm font-semibold text-dark-olive disabled:opacity-40"
                  disabled={page >= pageCount || resultsQuery.isFetching}
                  onClick={() => setPage((current) => current + 1)}
                  type="button"
                >
                  Next
                </button>
              </div>
            </>
          ) : (
            <EmptyState
              description="Try a different search term or remove a filter."
              title="No matching historical records"
            />
          )}
        </Card>

        <Card className="space-y-3" variant="lavender">
          <div>
            <h3 className="font-heading text-lg font-bold text-dark-olive">State map context</h3>
            <p className="mt-1 text-xs leading-relaxed text-dark-olive/70">
              Select a state to filter. Boundaries are approximate state outlines only, not
              constituency boundaries.
            </p>
          </div>
          <StateOutlineMap selectedState={state} onSelectState={changeState} />
          {state && (
            <button
              className="text-left text-xs font-semibold text-terracotta-deep underline underline-offset-2"
              onClick={() => changeState("")}
              type="button"
            >
              Clear state filter
            </button>
          )}
          <p className="text-[11px] leading-relaxed text-dark-olive/65">
            Boundary data: India Electoral Boundaries contributors (Whistling Citizen),
            CC BY-SA 4.0.{" "}
            <a
              className="underline underline-offset-2"
              href="https://github.com/Marma-Fintech-Organization/india-electoral-boundaries/tree/3e4e9f347b260040278c36f563fb2efa28e2a476"
              rel="noreferrer"
              target="_blank"
            >
              View source
            </a>
          </p>
        </Card>
      </div>
    </div>
  );
}
