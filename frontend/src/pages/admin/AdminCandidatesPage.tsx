import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi, ApiError } from "../../services/api";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { useUiStore } from "../../stores/uiStore";
import { NominationReview } from "./NominationReview";

export function AdminCandidatesPage() {
  const addToast = useUiStore((s) => s.addToast);
  const client = useQueryClient();
  const [electionId, setElectionId] = useState("");
  const [name, setName] = useState("");
  const [affiliation, setAffiliation] = useState("");
  const [bio, setBio] = useState("");

  const electionsQuery = useQuery({
    queryKey: ["admin-elections"],
    queryFn: () => adminApi.listElections(),
    retry: false,
  });

  const elections = electionsQuery.data ?? [];
  const candidates = (electionsQuery.data ?? []).flatMap((el) => el.candidates ?? []);
  const addMutation = useMutation({
    mutationFn: () =>
      adminApi.addCandidate(electionId || electionsQuery.data?.[0]?.id || "", {
        name,
        partyOrAffiliation: affiliation,
        bio,
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["admin-elections"] });
      void client.invalidateQueries({ queryKey: ["public-elections"] });
      setName("");
      setAffiliation("");
      setBio("");
      addToast({ title: "Candidate added", variant: "success" });
    },
    onError: (err) => {
      addToast({
        title: "Failed to add candidate",
        description: err instanceof Error ? err.message : "Backend error.",
        variant: "error",
      });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    addMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold text-dark-olive">
        Candidate Management
      </h1>

      <NominationReview />

      {electionsQuery.isError ? (
        <EmptyState
          description={
            electionsQuery.error instanceof ApiError &&
            electionsQuery.error.isEndpointUnavailable
              ? "Admin elections endpoint is not yet available on the backend."
              : "Unable to load elections for candidate assignment."
          }
          title="Candidate Management Unavailable"
        />
      ) : (
        <>
        <Card variant="default">
          <h2 className="font-heading text-lg font-bold">Add Candidate to Election</h2>
          <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
            <Select
              label="Election"
              onChange={(e) => setElectionId(e.target.value)}
              options={elections.map((el) => ({
                value: el.id,
                label: el.title,
              }))}
              value={electionId || elections[0]?.id || ""}
            />
            <Input
              label="Candidate Name"
              onChange={(e) => setName(e.target.value)}
              required
              value={name}
            />
            <Input
              label="Affiliation / Department"
              onChange={(e) => setAffiliation(e.target.value)}
              required
              value={affiliation}
            />
            <Input
              label="Short Biography"
              onChange={(e) => setBio(e.target.value)}
              required
              value={bio}
            />
            <Button disabled={!elections.length} isLoading={addMutation.isPending} type="submit" variant="primary">
              Add Candidate
            </Button>
          </form>
        </Card>
        {candidates.length > 0 && (
          <Card variant="default">
            <h2 className="font-heading text-lg font-bold">Approved candidates</h2>
            <div className="mt-3 space-y-2">
              {candidates.map((candidate) => (
                <div className="rounded-xl border border-soft-border p-3 [overflow-wrap:anywhere]" key={candidate.id}>
                  <p className="font-heading font-bold text-dark-olive">{candidate.name}</p>
                  <p className="text-sm text-dark-olive/80">
                    {[candidate.partyOrAffiliation, candidate.constituencyName,
                      elections.find((el) => el.id === candidate.electionId)?.title].filter(Boolean).join(" · ")}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        )}
        </>
      )}
    </div>
  );
}
