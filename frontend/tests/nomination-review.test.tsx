import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AdminCandidatesPage } from "../src/pages/admin/AdminCandidatesPage";
import { CandidatePortalPage } from "../src/pages/candidate/CandidatePortalPage";
import { adminApi, candidatePortalApi, electionApi } from "../src/services/api";
import { createDemoProfile, DEMO_ROLES } from "../src/services/demoAuth";
import { useAuthStore } from "../src/stores/authStore";
import { useDemoStore } from "../src/stores/demoStore";
import { useUiStore } from "../src/stores/uiStore";
import type { Nomination, UserRole } from "../src/types";

const election = { id: "union", title: "Student council", status: "planned" as const };
const submission = {
  name: "Asha Rao", partyOrAffiliation: "Independent", constituencyName: "North campus",
  bio: "I will publish meeting minutes.",
};
const record: Nomination = {
  ...submission, id: "nom-123", electionId: election.id, electionTitle: election.title,
  electionStatus: "upcoming", nominationStatus: "submitted", submittedAt: "2026-10-20T13:00:00Z",
};

function profile(role: UserRole) {
  return createDemoProfile(DEMO_ROLES.find((entry) => entry.role === role)!);
}

function show(page: "review" | "submit") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>
    {page === "review" ? <AdminCandidatesPage /> : <CandidatePortalPage />}
  </QueryClientProvider>);
}

function fill() {
  const values = [
    ["Election", election.id], ["Candidate Full Name", submission.name],
    ["Political Party or Independent", submission.partyOrAffiliation], ["Constituency", submission.constituencyName],
    ["Candidate Profile & Public Disclosure", submission.bio],
  ];
  for (const [label, value] of values) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Submit Nomination for Review" }));
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  useAuthStore.getState().clearAuth();
  useDemoStore.getState().reset();
  useUiStore.setState({ toasts: [] });
});

it.each(["administrator", "election_authority"] as const)("shows each submission to the %s and reviews it separately", (role) => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  useDemoStore.setState({ elections: [election] });
  const { setDemoUser } = useAuthStore.getState();
  setDemoUser(profile("candidate"));
  const candidate = show("submit");
  fill();
  expect(screen.getByText("Pending review")).toBeVisible();
  fill();
  expect(screen.getByRole("alert")).toHaveTextContent("already have a nomination");
  candidate.unmount();
  useDemoStore.getState().submitNomination(election.id, { ...submission, name: "Sara Lee" }, "second");
  setDemoUser(profile(role));
  const admin = show("review");
  const first = within(screen.getByRole("article", { name: /Asha Rao/ }));
  for (const value of [...Object.values(submission), election.title]) expect(first.getByText(value)).toBeVisible();
  expect(first.getByText(/Submitted/)).toBeVisible();
  fireEvent.click(first.getByRole("button", { name: "Approve" }));
  expect(first.getByText("Approved")).toBeVisible();
  expect(first.queryByRole("button")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Pending (1)" }));
  expect(screen.queryByRole("article", { name: /Asha/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Reject" }));
  fireEvent.click(screen.getByRole("button", { name: "Rejected (1)" }));
  expect(screen.getByRole("article", { name: /Sara/ })).toHaveTextContent("Rejected");
  expect(useDemoStore.getState().candidates).toHaveLength(1);
  expect(useDemoStore.getState().candidates[0]).toMatchObject(submission);
  expect(useDemoStore.getState().activity[0].role).toBe(role === "administrator" ? "Administrator" : "Election Authority");
  admin.unmount();
  setDemoUser(profile("candidate"));
  show("submit");
  expect(screen.getByText("Approved")).toBeVisible();
  expect(screen.queryByText("Sara Lee")).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

it("shows older practice records without allowing review after opening", () => {
  useDemoStore.setState({ nominationByElection: [{ ...submission, electionId: "practice-1", status: "submitted" }] });
  useAuthStore.getState().setDemoUser(profile("administrator"));
  const admin = show("review");
  expect(screen.getByRole("article")).toHaveTextContent("Campus Practice Election");
  expect(screen.getByText("Review closed for this election")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  admin.unmount();
  useAuthStore.getState().setDemoUser(profile("candidate"));
  show("submit");
  expect(screen.getByText(/No planned practice elections/)).toBeVisible();
  expect(screen.queryByRole("button", { name: /Submit Nomination/ })).toBeNull();
});

it("reviews a live nomination by its ID and refreshes the queue", async () => {
  useAuthStore.getState().setUser(profile("election_authority"));
  vi.spyOn(adminApi, "listElections").mockResolvedValue([]);
  let current = record;
  const list = vi.spyOn(adminApi, "listNominations").mockImplementation(async () => [current]);
  const review = vi.spyOn(adminApi, "reviewNomination").mockImplementation(async (_, status) => {
    current = { ...record, nominationStatus: status };
    return current;
  });
  show("review");
  fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
  await waitFor(() => expect(review).toHaveBeenCalledWith(record.id, "approved"));
  expect(await screen.findByText("Approved")).toBeVisible();
  expect(list).toHaveBeenCalledTimes(2);
  expect(useDemoStore.getState().candidates).toHaveLength(0);
});

it("submits the chosen election and displays the saved API record", async () => {
  useAuthStore.getState().setUser(profile("candidate"));
  vi.spyOn(electionApi, "list").mockResolvedValue([{
    ...election, status: "upcoming", description: "", instructions: "", startsAt: "", endsAt: "",
  }]);
  vi.spyOn(candidatePortalApi, "getMyNominations").mockResolvedValueOnce([]).mockResolvedValue([record]);
  const submit = vi.spyOn(candidatePortalApi, "submitNomination").mockResolvedValue(record);
  show("submit");
  await screen.findByRole("option", { name: election.title });
  fill();
  expect(await screen.findByText("Pending review")).toBeVisible();
  expect(submit.mock.calls[0][0]).toEqual({ ...submission, electionId: election.id });
});
