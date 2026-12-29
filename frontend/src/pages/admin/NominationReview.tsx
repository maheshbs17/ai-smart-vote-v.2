import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, RefreshCw, X } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { NominationCard, isPending } from "../../components/voting/NominationCard";
import { adminApi } from "../../services/api";
import { useAuthStore } from "../../stores/authStore";
import { useUiStore } from "../../stores/uiStore";
import type { Nomination, NominationDecision } from "../../types";

const filters = ["All", "Pending", "Approved", "Rejected"] as const;
type Filter = typeof filters[number];

function matches(entry: Nomination, filter: Filter) {
  if (filter === "All") return true;
  return filter === "Pending" ? isPending(entry) : entry.nominationStatus === filter.toLowerCase();
}

export function NominationReview() {
  const { user } = useAuthStore();
  const addToast = useUiStore((s) => s.addToast);
  const [filter, setFilter] = useState<Filter>("All");
  const client = useQueryClient();
  const queryKey = ["admin-nominations", user?.id];
  const query = useQuery({
    queryKey,
    queryFn: adminApi.listNominations,
    retry: false,
    gcTime: 0,
  });
  const nominations = query.data ?? [];
  const visible = nominations.filter((entry) => matches(entry, filter))
    .sort((a, b) => Number(isPending(b)) - Number(isPending(a)));

  const decision = useMutation({
    mutationFn: ({ id, status }: { id: string; status: NominationDecision }) =>
      adminApi.reviewNomination(id, status),
    onSuccess: (updated) => {
      client.setQueryData<Nomination[]>(queryKey, (current) =>
        current?.map((entry) => entry.id === updated.id ? updated : entry));
      addToast({ title: `Nomination ${updated.nominationStatus}`, variant: "success" });
      for (const key of ["candidate-nominations", "admin-elections", "public-elections", "voter-elections", "ballot-election"]) {
        void client.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (err) => addToast({ title: "Decision not saved", description: err.message, variant: "error" }),
    onSettled: () => client.invalidateQueries({ queryKey }),
  });

  function decide(id: string, status: NominationDecision) {
    if (!user || (user.role !== "administrator" && user.role !== "election_authority")) return;
    decision.mutate({ id, status });
  }

  return (
    <Card className="space-y-4 p-4 sm:p-6" variant="ivory">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-xl font-bold text-dark-olive">Candidate nominations</h2>
        <Button disabled={query.isFetching || decision.isPending} onClick={() => void query.refetch()} size="sm" variant="outline">
          <RefreshCw aria-hidden="true" className="h-4 w-4" /> Refresh
        </Button>
      </div>
      {query.isLoading ? (
        <p role="status">Loading nominations…</p>
      ) : query.isError ? (
        <p role="alert">Unable to load nominations. Refresh to try again.</p>
      ) : nominations.length === 0 ? (
        <p className="text-sm text-dark-olive/75">
          No nominations have been submitted yet.
        </p>
      ) : (
        <>
          <div aria-label="Filter nominations" className="flex flex-wrap gap-2" role="group">
            {filters.map((option) => (
              <Button key={option} aria-pressed={filter === option} size="sm" onClick={() => setFilter(option)}
                variant={filter === option ? "secondary" : "outline"}>
                {option} ({nominations.filter((entry) => matches(entry, option)).length})
              </Button>
            ))}
          </div>
          {visible.length === 0 && <p className="text-sm" role="status">No {filter.toLowerCase()} nominations.</p>}
          {visible.map((entry) => {
            const editable = ["draft", "upcoming", "scheduled", "open"].includes(entry.electionStatus);
            return (
              <NominationCard key={entry.id} nomination={entry}>
                {isPending(entry) && (editable ? (
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={decision.isPending} onClick={() => decide(entry.id, "approved")} size="sm" variant="olive">
                      <Check aria-hidden="true" className="h-4 w-4" /> Approve
                    </Button>
                    <Button disabled={decision.isPending} onClick={() => decide(entry.id, "rejected")} size="sm" variant="outline">
                      <X aria-hidden="true" className="h-4 w-4" /> Reject
                    </Button>
                  </div>
                ) : <p className="text-xs font-semibold">Review closed for this election</p>)}
              </NominationCard>
            );
          })}
        </>
      )}
    </Card>
  );
}
