import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import "../src/locales/i18n";
import { VoterProfilePage } from "../src/pages/voter/VoterProfilePage";
import { ApiError, authApi } from "../src/services/api";
import { createDemoProfile, DEMO_ROLES } from "../src/services/demoAuth";
import { useAuthStore } from "../src/stores/authStore";
import { useUiStore } from "../src/stores/uiStore";
import type { UserProfile } from "../src/types";

const citizen: UserProfile = {
  id: "citizen-profile",
  email: "citizen@example.test",
  fullName: "Current Citizen",
  dateOfBirth: "1995-02-01",
  voterId: "ABC1234567",
  mobile: "+919876543210",
  role: "citizen",
  isActive: true,
  consentGranted: false,
  faceEnrolled: false,
  irisEnrolled: false,
  electoralRollStatus: "verified",
  createdAt: "2026-01-01T00:00:00Z",
};

afterEach(() => {
  cleanup();
  useAuthStore.getState().clearAuth();
  useUiStore.setState({ toasts: [] });
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("saves a citizen name and mobile through the authenticated API", async () => {
  useAuthStore.getState().setUser(citizen);
  const updated = {
    ...citizen,
    fullName: "Updated Citizen",
    mobile: "+919876543211",
    electoralRollStatus: "pending_verification" as const,
  };
  const update = vi.spyOn(authApi, "updateMyProfile").mockResolvedValue(updated);
  render(<VoterProfilePage />);

  fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
  fireEvent.change(screen.getByLabelText("Full name"), {
    target: { value: "  Updated Citizen  " },
  });
  fireEvent.change(screen.getByLabelText("Mobile number"), {
    target: { value: "9876543211" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

  expect(await screen.findByText("Updated Citizen")).toBeInTheDocument();
  expect(update).toHaveBeenCalledWith({
    fullName: "Updated Citizen",
    mobile: "+919876543211",
  });
  expect(useAuthStore.getState().user).toEqual(updated);
  expect(useUiStore.getState().toasts[0]?.description).toMatch(
    /pending another authorized review/i,
  );
});

it("rejects an invalid mobile number before making an API request", () => {
  useAuthStore.getState().setUser(citizen);
  const update = vi.spyOn(authApi, "updateMyProfile");
  render(<VoterProfilePage />);

  fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
  fireEvent.change(screen.getByLabelText("Mobile number"), {
    target: { value: "12345" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

  expect(screen.getByRole("alert")).toHaveTextContent("valid 10-digit Indian mobile number");
  expect(update).not.toHaveBeenCalled();
  expect(useAuthStore.getState().user).toEqual(citizen);
});

it("reports a duplicate mobile number without changing the profile", async () => {
  useAuthStore.getState().setUser(citizen);
  vi.spyOn(authApi, "updateMyProfile").mockRejectedValue(
    new ApiError(409, "PROFILE_UPDATE_CONFLICT", "Profile conflict"),
  );
  render(<VoterProfilePage />);

  fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
  fireEvent.change(screen.getByLabelText("Mobile number"), {
    target: { value: "9876543211" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "already associated with another profile",
  );
  expect(useAuthStore.getState().user).toEqual(citizen);
});

it("keeps development demo profile changes local and in demo mode", async () => {
  vi.stubEnv("DEV", true);
  useAuthStore.getState().setDemoUser(createDemoProfile(DEMO_ROLES[0]));
  const update = vi.spyOn(authApi, "updateMyProfile");
  render(<VoterProfilePage />);

  fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
  fireEvent.change(screen.getByLabelText("Full name"), {
    target: { value: "Practice Citizen" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

  expect(await screen.findByText("Practice Citizen")).toBeInTheDocument();
  expect(useAuthStore.getState().isDemo).toBe(true);
  expect(useAuthStore.getState().user?.electoralRollStatus).toBe("pending_verification");
  expect(update).not.toHaveBeenCalled();
});
