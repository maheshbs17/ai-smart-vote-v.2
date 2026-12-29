import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AdminElectionsPage } from "../src/pages/admin/AdminElectionsPage";
import { adminApi } from "../src/services/api";
import { createDemoProfile, DEMO_ROLES } from "../src/services/demoAuth";
import { useAuthStore } from "../src/stores/authStore";
import { useDemoStore } from "../src/stores/demoStore";
import { useUiStore } from "../src/stores/uiStore";

const details = {
  title: "Student Union",
  description: "Choose a representative",
  scope: "local",
  startsAt: "2027-01-01T08:00",
  endsAt: "2027-01-01T18:00",
  instructions: "Choose one candidate",
  notaEnabled: false,
} as const;

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["admin-elections"], [{ id: "live", title: "Cached live election", status: "closed" }]);
  return render(<QueryClientProvider client={client}><AdminElectionsPage /></QueryClientProvider>);
}

function fillElection() {
  const values = [
    ["Election Title", details.title],
    ["Election Scope", details.scope],
    ["Description", details.description],
    ["Start Date & Time", details.startsAt],
    ["End Date & Time", details.endsAt],
    ["Ballot Instructions", details.instructions],
  ];
  for (const [label, value] of values) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole("checkbox", { name: /Enable NOTA/ }));
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  useAuthStore.getState().clearAuth();
  useDemoStore.getState().reset();
  useUiStore.setState({ toasts: [] });
});

it.each(["election_authority", "administrator"])("keeps %s practice elections in the demo session", (role) => {
  useAuthStore.getState().setDemoUser(createDemoProfile(DEMO_ROLES.find((r) => r.role === role)!));
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const liveCalls = (["listElections", "createElection", "closeElection", "publishResults"] as const)
    .map((key) => vi.spyOn(adminApi, key));
  const view = renderPage();
  expect(screen.queryByText("Cached live election")).not.toBeInTheDocument();
  fillElection();
  fireEvent.click(screen.getByRole("button", { name: "Create Practice Election" }));
  expect(useDemoStore.getState().elections[0]).toMatchObject({ ...details, status: "planned" });
  view.unmount();
  renderPage();
  const card = within(screen.getByRole("heading", { name: details.title }).parentElement!.parentElement!);
  fireEvent.click(card.getByRole("button", { name: "Open Practice Election" }));
  expect(card.getByText("open")).toBeInTheDocument();
  fireEvent.click(card.getByRole("button", { name: "Close Practice Election" }));
  expect(card.getByText("closed")).toBeInTheDocument();
  expect(screen.queryByText("Authorize Result Publication")).not.toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
  for (const call of liveCalls) expect(call).not.toHaveBeenCalled();
  cleanup();
  useAuthStore.getState().clearAuth();
  expect(useDemoStore.getState().elections.some((e) => e.title === details.title)).toBe(true);
});

it("uses the live admin API for authorized non-demo sessions only", async () => {
  const existing = { ...details, id: "saved", status: "open" as const };
  vi.spyOn(adminApi, "listElections").mockResolvedValue([existing]);
  const create = vi.spyOn(adminApi, "createElection").mockResolvedValue(existing);
  useAuthStore.getState().setUser({ ...createDemoProfile(DEMO_ROLES[1]), id: "test-official" });
  renderPage();
  fillElection();
  fireEvent.change(screen.getByLabelText("End Date & Time"), { target: { value: details.startsAt } });
  fireEvent.click(screen.getByRole("button", { name: "Create Election" }));
  expect(screen.getByRole("alert")).toHaveTextContent(/after the start/i);
  expect(create).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("End Date & Time"), { target: { value: details.endsAt } });
  fireEvent.click(screen.getByRole("button", { name: "Create Election" }));
  await waitFor(() => expect(create).toHaveBeenCalledOnce());
  expect(create.mock.calls[0][0]).toEqual(details);
  expect(useDemoStore.getState().elections).toHaveLength(1);
});
