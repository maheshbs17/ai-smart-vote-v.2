import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { candidatePortalApi, electionApi } from "../../services/api";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Button } from "../../components/ui/Button";
import { Select } from "../../components/ui/Select";
import { NominationCard } from "../../components/voting/NominationCard";
import { EmptyState } from "../../components/ui/EmptyState";
import { useUiStore } from "../../stores/uiStore";
import { useAuthStore } from "../../stores/authStore";

export function CandidatePortalPage() {
  const qc = useQueryClient();
  const addToast = useUiStore((s) => s.addToast);
  const userId = useAuthStore((s) => s.user?.id);
  const [electionId, setElectionId] = useState("");
  const [name, setName] = useState("");
  const [partyOrAffiliation, setPartyOrAffiliation] = useState("");
  const [constituencyName, setConstituencyName] = useState("");
  const [bio, setBio] = useState("");
  const [error, setError] = useState("");

  const electionsQuery = useQuery({
    queryKey: ["public-elections"],
    queryFn: ({ signal }) => electionApi.list(signal),
    retry: false,
  });
  const nominationsQuery = useQuery({
    queryKey: ["candidate-nominations", userId],
    queryFn: () => candidatePortalApi.getMyNominations(),
    retry: false,
    enabled: Boolean(userId),
    gcTime: 0,
  });
  const nominations = nominationsQuery.data ?? [];
  const elections = (electionsQuery.data ?? []).filter((el) => ["draft", "upcoming", "scheduled", "open"].includes(el.status));

  function submitted() {
    setElectionId("");
    setName("");
    setPartyOrAffiliation("");
    setConstituencyName("");
    setBio("");
    addToast({ title: "Nomination submitted for review", variant: "success" });
  }

  const submitMutation = useMutation({
    mutationFn: candidatePortalApi.submitNomination,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["candidate-nominations"] });
      void qc.invalidateQueries({ queryKey: ["admin-nominations"] });
      submitted();
    },
    onError: (err) => {
      setError(err.message);
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!userId || !elections.some((el) => el.id === electionId)) {
      setError("Choose an election accepting nominations.");
      return;
    }
    const details = {
      name: name.trim(), partyOrAffiliation: partyOrAffiliation.trim(),
      constituencyName: constituencyName.trim(), bio: bio.trim(),
    };
    if ([details.name, details.partyOrAffiliation, details.constituencyName].some((v) => v.length < 2) || details.bio.length < 3) {
      setError("Enter a full name, affiliation, constituency and public disclosure.");
      return;
    }
    if (nominations.some((nom) => nom.electionId === electionId &&
      !["rejected", "withdrawn"].includes(nom.nominationStatus))) {
      setError("You already have a nomination for this election.");
      return;
    }
    submitMutation.mutate({ electionId, ...details });
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-olive-deep">
          Nomination & Disclosure Portal
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-dark-olive">
          Candidate Management Portal
        </h1>
        <p className="mt-1 text-xs text-dark-olive/75">
          An administrator or election authority reviews each nomination. Approved candidates appear on the ballot.
        </p>
      </div>

      <Card variant="default">
        <h2 className="font-heading text-lg font-bold">Submit Election Nomination</h2>
        {electionsQuery.isLoading ? (
          <p className="mt-3 text-sm" role="status">Loading elections…</p>
        ) : electionsQuery.isError ? (
          <p className="mt-3 text-sm" role="alert">Unable to load elections. Please refresh and try again.</p>
        ) : elections.length === 0 ? (
          <p className="mt-3 text-sm" role="status">No elections are accepting nominations.</p>
        ) : (
        <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={handleSubmit}>
          <Select
            label="Election"
            onChange={(e) => { setElectionId(e.target.value); setError(""); }}
            options={[{ value: "", label: "Choose an election" }, ...elections.map((el) => ({ value: el.id, label: el.title }))]}
            required
            value={electionId}
          />
          <Input
            label="Candidate Full Name"
            maxLength={150}
            onChange={(e) => setName(e.target.value)}
            required
            value={name}
          />
          <Input
            label="Political Party or Independent"
            maxLength={150}
            onChange={(e) => setPartyOrAffiliation(e.target.value)}
            required
            value={partyOrAffiliation}
          />
          <Input
            label="Constituency"
            maxLength={150}
            onChange={(e) => setConstituencyName(e.target.value)}
            required
            value={constituencyName}
          />
          <div className="sm:col-span-2">
            <label className="text-sm font-medium text-dark-olive" htmlFor="nomination-disclosure">Candidate Profile &amp; Public Disclosure</label>
            <textarea
              className="mt-1.5 w-full rounded-xl border border-soft-border bg-white p-3 text-sm focus-visible:ring-2 focus-visible:ring-terracotta-deep"
              id="nomination-disclosure"
              rows={4}
              onChange={(e) => setBio(e.target.value)}
              required
              value={bio}
            />
          </div>
          <div className="sm:col-span-2">
            {error && <p className="mb-3 text-sm text-terracotta-deep" role="alert">{error}</p>}
            <Button isLoading={submitMutation.isPending} type="submit" variant="primary">
              Submit Nomination for Review
            </Button>
          </div>
        </form>
        )}
      </Card>

      <section className="space-y-3">
        <h2 className="font-heading text-lg font-bold">My nominations</h2>
        {nominationsQuery.isError ? (
          <EmptyState description="Unable to load nominations." title="Nominations unavailable" />
        ) : nominationsQuery.isLoading ? (
          <p role="status">Loading nominations…</p>
        ) : nominations.length === 0 ? (
          <p className="text-sm">You have not submitted a nomination yet.</p>
        ) : nominations.map((nom) => <NominationCard key={nom.id} nomination={nom} />)}
      </section>
    </div>
  );
}
