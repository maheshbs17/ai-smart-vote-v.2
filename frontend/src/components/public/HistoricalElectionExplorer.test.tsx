import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { historicalElectionApi } from "../../services/api";
import { HistoricalElectionExplorer } from "./HistoricalElectionExplorer";

vi.mock("../../services/api", () => ({
  ApiError: class ApiError extends Error {
    status = 503;
  },
  historicalElectionApi: {
    getMetadata: vi.fn(),
    search: vi.fn(),
  },
}));

const result = {
  id: 1,
  level: "national" as const,
  state: "Chattisgarh",
  year: 2014,
  constituencyNumber: "1",
  constituencyName: "Raipur",
  constituencyType: "GEN",
  candidateName: "Candidate One",
  partyName: "Party One",
  partyAbbreviation: "P1",
  votes: 100,
  electors: 200,
};

const mapData = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { ST_CODE: "CG", ST_NAME: "Chhattisgarh" },
      geometry: {
        type: "Polygon",
        coordinates: [[[80, 20], [81, 20], [81, 21], [80, 20]]],
      },
    },
  ],
};

function renderExplorer() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <HistoricalElectionExplorer />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(historicalElectionApi.getMetadata).mockResolvedValue({
    national: { totalRecords: 1, states: ["Chattisgarh"], years: [2014] },
    state: { totalRecords: 1, states: ["Chattisgarh"], years: [2014] },
  });
  vi.mocked(historicalElectionApi.search).mockResolvedValue({
    results: [result],
    totalRecords: 20,
    page: 1,
    pageSize: 10,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mapData,
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("historical election explorer", () => {
  it("searches results and filters map selection using the dataset's state spelling", async () => {
    renderExplorer();
    expect(await screen.findByText("Candidate One")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Search results"), {
      target: { value: "Party One" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => {
      expect(historicalElectionApi.search).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: "Party One" }),
        expect.anything(),
      );
    });

    fireEvent.click(await screen.findByRole("button", { name: "Select Chhattisgarh" }));
    await waitFor(() => {
      expect(historicalElectionApi.search).toHaveBeenLastCalledWith(
        expect.objectContaining({ state: "Chattisgarh", search: "Party One" }),
        expect.anything(),
      );
    });
    expect(await screen.findByText("Page 1 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  });
});
