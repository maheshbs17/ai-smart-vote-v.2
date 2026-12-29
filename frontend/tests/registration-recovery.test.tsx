import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import "../src/locales/i18n";
import { RegisterPage } from "../src/pages/auth/RegisterPage";
import { ApiError, authApi, consentApi, enrollmentApi } from "../src/services/api";
import { useAuthStore } from "../src/stores/authStore";
import type { UserProfile } from "../src/types";

vi.mock("../src/components/webcam/WebcamPreview", () => ({
  WebcamPreview: ({
    captureLabel,
    onCapture,
  }: {
    captureLabel?: string;
    onCapture?: (image: string) => void;
  }) => (
    <button
      onClick={() => onCapture?.("data:image/jpeg;base64,AA==")}
      type="button"
    >
      {captureLabel ?? "Capture"}
    </button>
  ),
}));

const email = "citizen@example.test";
const citizen: UserProfile = {
  id: "synthetic-citizen",
  email,
  fullName: "Test Citizen",
  role: "citizen",
  isActive: true,
  consentGranted: false,
  faceEnrolled: false,
  irisEnrolled: false,
  voterId: "ABC1234567",
  createdAt: "2026-12-02T00:00:00Z",
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAuthStore.getState().clearAuth();
});

function renderRegisterPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/register"]}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/citizen" element={<div>Citizen Portal</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function fillProfileForm() {
  const complete = await screen.findByRole("button", { name: "Complete profile" });
  fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Test Citizen" } });
  fireEvent.change(screen.getByLabelText(/EPIC number/), { target: { value: "abc1234567" } });
  fireEvent.change(screen.getByLabelText("Date of birth"), { target: { value: "1995-02-01" } });
  fireEvent.click(screen.getByRole("checkbox", { name: /acknowledge/i }));
  fireEvent.click(screen.getByRole("button", { name: "Save face image" }));
  fireEvent.click(screen.getByRole("button", { name: "Save iris image" }));
  fireEvent.click(screen.getByRole("checkbox", { name: /consent to creating encrypted/i }));
  return complete;
}

describe("citizen profile completion recovery", () => {
  it("resumes an already saved profile when the register API reports a conflict", async () => {
    vi.spyOn(authApi, "getRegistrationSessionEmail").mockResolvedValue(email);
    const registerProfile = vi.spyOn(authApi, "registerCitizenProfile").mockRejectedValue(
      new ApiError(409, "REGISTRATION_CONFLICT", "These details could not be registered."),
    );
    vi.spyOn(authApi, "me").mockResolvedValue(citizen);
    vi.spyOn(consentApi, "recordConsent").mockResolvedValue({
      consentGranted: true,
      policyVersion: "2026.1",
      timestamp: "2026-12-02T00:00:00Z",
    });
    const enroll = vi.spyOn(enrollmentApi, "enrollBiometric").mockImplementation(
      async ({ modality }) => ({ enrolled: true, modality, detail: "Template enrolled." }),
    );

    renderRegisterPage();
    const complete = await fillProfileForm();
    fireEvent.click(complete);

    expect(await screen.findByText("Citizen Portal")).toBeInTheDocument();
    expect(registerProfile).toHaveBeenCalledOnce();
    expect(enroll).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(useAuthStore.getState().user?.voterId).toBe("ABC1234567"));
  });

  it("shows the iris enrollment detail instead of a generic outage", async () => {
    vi.spyOn(authApi, "getRegistrationSessionEmail").mockResolvedValue(email);
    vi.spyOn(authApi, "registerCitizenProfile").mockResolvedValue({
      user: citizen,
      message: "Profile created",
    });
    vi.spyOn(consentApi, "recordConsent").mockResolvedValue({
      consentGranted: true,
      policyVersion: "2026.1",
      timestamp: "2026-12-02T00:00:00Z",
    });
    vi.spyOn(enrollmentApi, "enrollBiometric").mockImplementation(async ({ modality }) => {
      if (modality === "face") return { enrolled: true, modality, detail: "Template enrolled." };
      throw new ApiError(
        503,
        "IRIS_ENROLLMENT_UNAVAILABLE",
        "Iris enrollment requires Open-IRIS and an approved infrared camera.",
      );
    });

    renderRegisterPage();
    const complete = await fillProfileForm();
    fireEvent.click(complete);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/Iris enrollment requires Open-IRIS/i);
    expect(alert).toHaveTextContent(/sign in to finish biometric enrollment/i);
    expect(useAuthStore.getState().user).toBeNull();
  });
});
