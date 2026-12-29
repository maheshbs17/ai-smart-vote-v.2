import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PublicElectionListings } from "../src/pages/public/PublicElectionListings";
import { electionApi } from "../src/services/api";
import { useAuthStore } from "../src/stores/authStore";
import { useDemoStore } from "../src/stores/demoStore";
import { createDemoProfile, DEMO_ROLES } from "../src/services/demoAuth";
import type { Election } from "../src/types";

const hours = (offset: number) => new Date(Date.now() + offset * 3_600_000).toISOString();

function election(title: string, overrides: Partial<Election> = {}): Election {
  return {
    id: title, title, scope: "local", description: "Council representative", instructions: "Choose one",
    status: "open", startsAt: hours(-1), endsAt: hours(1), ...overrides,
  };
}

function renderView(view: "home" | "elections" | "schedule") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><PublicElectionListings view={view} /></QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAuthStore.getState().clearAuth();
  useDemoStore.getState().reset();
});

it("uses actual start and end times, keeps public totals separate and omits the built-in sample", async () => {
  const current = election("North Council", {
    constituency: "Ward 7",
    candidates: [
      { id: "one", electionId: "north", name: "One", partyOrAffiliation: "Club", bio: "", nominationStatus: "approved" },
      { id: "two", electionId: "north", name: "Two", partyOrAffiliation: "Team", bio: "", nominationStatus: "submitted" },
    ],
  });
  const future = election("Next session", { startsAt: hours(4), endsAt: hours(6) });
  const list = vi.spyOn(electionApi, "list").mockResolvedValue([
    election("Later session", { status: "upcoming", startsAt: hours(8), endsAt: hours(9) }),
    future, current, election("Private draft", { status: "draft" }),
    election("Finished", { startsAt: hours(-3), endsAt: hours(-2) }),
    election("Closed early", { status: "closed" }), election("Invalid dates", { startsAt: "unknown" }),
  ]);
  useAuthStore.getState().setDemoUser(createDemoProfile(DEMO_ROLES[0]));
  useDemoStore.getState().addElection("administrator", {
    title: "Browser election", description: "Practice only", startsAt: hours(2), endsAt: hours(3),
    instructions: "Choose one", scope: "local", notaEnabled: true,
  });
  renderView("home");
  const feed = within(screen.getByRole("region", { name: "Public elections" }));
  expect(await feed.findByText("North Council")).toBeVisible();
  expect(list).toHaveBeenCalledOnce();
  expect(feed.getByText(/1 active · 2 upcoming/)).toBeVisible();
  expect(feed.getByText(/Last checked/).querySelector("time")).toHaveAttribute("datetime");
  expect(feed.getByText("Ward 7")).toBeVisible();
  expect(feed.getByText("1 approved candidate")).toBeVisible();
  expect(feed.getByText("Next session")).toBeVisible();
  expect(feed.getAllByRole("heading").map((h) => h.textContent)).toEqual(["North Council", "Next session"]);
  expect(feed.queryByText("Browser election")).toBeNull();
  const practice = within(screen.getByRole("region", { name: "Practice elections" }));
  expect(practice.getByText("Browser election")).toBeVisible();
  expect(practice.getByText("0 active · 1 upcoming")).toBeVisible();
  expect(practice.queryByText(/Last checked/)).toBeNull();
  expect(practice.queryByText("North Council")).toBeNull();
  expect(screen.queryByText("Campus Practice Election")).toBeNull();
});

it("filters the full list by scope, including future elections marked open", async () => {
  vi.spyOn(electionApi, "list").mockResolvedValue([
    election("Local vote"), election("State vote", { scope: "state", startsAt: hours(1), endsAt: hours(2) }),
  ]);
  renderView("elections");
  expect(await screen.findByText("Local vote")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /state/i }));
  expect(screen.getByText("State vote")).toBeVisible();
  expect(screen.getByText("Upcoming")).toBeVisible();
  expect(screen.queryByText("Local vote")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /national/i }));
  expect(screen.getByText("No matching public elections")).toBeVisible();
});

it("distinguishes an unavailable service from an empty result and refreshes after failure", async () => {
  vi.spyOn(electionApi, "list").mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([]);
  renderView("home");
  expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load public elections");
  expect(screen.queryByText("0 active · 0 upcoming")).toBeNull();
  expect(screen.queryByText(/Last checked/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
  expect(await screen.findByText("No upcoming or active public elections")).toBeVisible();
  expect(screen.getByText("0 active · 0 upcoming")).toBeVisible();
  expect(screen.getByText(/Last checked/)).toBeVisible();
  expect(screen.getByText(/Supabase returned 0 elections/)).toBeVisible();
  expect(screen.getByText(/No practice elections saved in this browser/)).toBeVisible();
  expect(screen.queryByRole("region", { name: "Practice elections" })).toBeNull();
});

it("updates the public totals and actual record after an empty first check", async () => {
  const fresh = election("Central campus election", { constituency: "South campus" });
  vi.spyOn(electionApi, "list").mockResolvedValueOnce([]).mockResolvedValue([fresh]);
  renderView("home");
  expect(await screen.findByText("0 active · 0 upcoming")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
  expect(await screen.findByText(fresh.title)).toBeVisible();
  expect(screen.getByText("1 active · 0 upcoming")).toBeVisible();
  expect(screen.getByText("South campus")).toBeVisible();
  expect(screen.queryByText(/Supabase returned 0 elections/)).toBeNull();
});

it("keeps saved practice elections visible when only past or unopened records exist", async () => {
  vi.spyOn(electionApi, "list").mockResolvedValue([]);
  useDemoStore.setState({ elections: [
    { ...election("Awaiting review"), status: "planned" },
    { ...election("Older practice"), status: "closed" },
  ] });
  renderView("home");
  expect(await screen.findByText(/Supabase returned 0 elections/)).toBeVisible();
  const practice = within(screen.getByRole("region", { name: "Practice elections" }));
  expect(practice.getByText("Awaiting review")).toBeVisible();
  expect(practice.getByText("Awaiting opening")).toBeVisible();
  expect(practice.getByText("Older practice")).toBeVisible();
  expect(practice.getByText("Closed")).toBeVisible();
  expect(practice.queryByText("Active")).toBeNull();
});

it("shows all locally saved elections, including older records without dates, without affecting the public count", async () => {
  vi.spyOn(electionApi, "list").mockResolvedValue([]);
  useDemoStore.setState({ elections: [
    ...useDemoStore.getState().elections,
    { id: "practice-2", title: "Earlier council", status: "planned" },
    ...["First", "Second", "Third"].map((title) => ({ ...election(title), status: "open" as const })),
    { ...election("Previous council"), status: "closed" },
  ] });
  renderView("home");
  const feed = within(screen.getByRole("region", { name: "Public elections" }));
  expect(await feed.findByText("0 active · 0 upcoming")).toBeVisible();
  const practice = within(screen.getByRole("region", { name: "Practice elections" }));
  expect(practice.getByText("3 active · 0 upcoming")).toBeVisible();
  for (const title of ["Earlier council", "First", "Second", "Third", "Previous council"]) {
    expect(practice.getByText(title)).toBeVisible();
    expect(feed.queryByText(title)).toBeNull();
  }
  expect(practice.getByText(/Schedule unavailable/)).toBeVisible();
  expect(practice.queryByText("Campus Practice Election")).toBeNull();
  const link = practice.getByRole("link", { name: /Check elections saved on/ });
  expect(new URL((link as HTMLAnchorElement).href).hostname).not.toBe(window.location.hostname);
});

it("shows historical schedules with the saved dates, including practice elections after sign-out", async () => {
  const past = election("Past council", { startsAt: hours(-4), endsAt: hours(-2) });
  vi.spyOn(electionApi, "list").mockResolvedValue([past, election("Hidden", { status: "draft" })]);
  useDemoStore.setState({ elections: [{ ...past, title: "Practice council", status: "closed" }] });
  renderView("schedule");
  expect(await screen.findByText("Past council")).toBeVisible();
  expect(screen.getByText("Ended")).toBeVisible();
  expect(screen.queryByText("Hidden")).toBeNull();
  const practice = screen.getByRole("region", { name: "Practice elections" });
  expect(practice).toHaveTextContent("Practice council");
  expect(practice).toHaveTextContent("Closed");
  expect(practice.querySelector("time")).toHaveAttribute("datetime", past.startsAt);
});
