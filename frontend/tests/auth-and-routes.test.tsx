import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthRetryableFetchError } from "@supabase/supabase-js";

import "../src/locales/i18n";
import { ApiError, authApi } from "../src/services/api";
import type { UserProfile } from "../src/types";
import { useAuthStore } from "../src/stores/authStore";
import { useDemoStore } from "../src/stores/demoStore";
import { ProtectedRoute, RoleRoute } from "../src/routes/ProtectedRoute";
import { LoginPage } from "../src/pages/auth/LoginPage";
import { RegisterPage } from "../src/pages/auth/RegisterPage";
import { VoterProfilePage } from "../src/pages/voter/VoterProfilePage";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  useAuthStore.getState().clearAuth();
  useDemoStore.getState().reset();
});

function renderWithRouter(ui: React.ReactNode, initialEntries = ["/"]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const citizen: UserProfile = {
  id: "synthetic-citizen",
  email: "citizen@example.test",
  fullName: "Test Citizen",
  role: "citizen",
  isActive: true,
  consentGranted: false,
  faceEnrolled: false,
  irisEnrolled: false,
  createdAt: "2026-12-02T00:00:00Z",
};

function fillProfileDetails() {
  fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Test Citizen" } });
  fireEvent.change(screen.getByLabelText(/EPIC number/), { target: { value: "abc1234567" } });
  fireEvent.change(screen.getByLabelText("Date of birth"), { target: { value: "1995-02-01" } });
  fireEvent.click(screen.getByRole("checkbox", { name: /acknowledge/i }));
}

function fillLogin() {
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "Citizen@Example.Test" } });
  fireEvent.change(screen.getByLabelText("Password", { exact: true }), {
    target: { value: "long-test-password" },
  });
}

function fillRegistration() {
  fillProfileDetails();
  fillLogin();
  fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "long-test-password" } });
}

async function registrationButton() {
  const button = screen.getByRole("button", { name: "Create account" });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}

describe("authentication and route guards", () => {
  it("saves and finds a newly registered demo account", () => {
    useDemoStore.getState().registerAccount({
      role: "administrator",
      email: "registered-admin@example.test",
      password: "registered-test-password",
      fullName: "Registered Administrator",
      voterId: "ADM1234567",
      dateOfBirth: "1990-01-01",
    });

    expect(
      useDemoStore.getState().findAccount(
        "registered-admin@example.test",
        "registered-test-password",
      ),
    ).toEqual(expect.objectContaining({
      role: "administrator",
      email: "registered-admin@example.test",
      fullName: "Registered Administrator",
      voterId: "ADM1234567",
    }));
  });

  it("offers development-only demo role sessions for every portal", () => {
    vi.stubEnv("DEV", true);
    renderWithRouter(<LoginPage />);

    expect(
      screen.getByText(/Sign in with your email address and password/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Citizen" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Election Authority" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Polling Officer" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Candidate" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Auditor" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Security Officer" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Researcher" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Administrator" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Auditor" }));
    expect(useAuthStore.getState().user?.role).toBe("auditor");
  });

  it("redirects unauthenticated users from protected routes to /login", () => {
    useAuthStore.getState().setInitialized(true);
    renderWithRouter(
      <Routes>
        <Route element={<div>Login Page</div>} path="/login" />
        <Route element={<ProtectedRoute />}>
          <Route element={<div>Voter Portal</div>} path="/voter" />
        </Route>
      </Routes>,
      ["/voter"],
    );

    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

  it("redirects voters away from administrator routes to /unauthorized", () => {
    useAuthStore.getState().setUser({
      id: "u1",
      email: "voter@edu.test",
      fullName: "Test Voter",
      role: "voter",
      isActive: true,
      consentGranted: false,
      faceEnrolled: false,
      irisEnrolled: false,
      createdAt: new Date().toISOString(),
    });

    renderWithRouter(
      <Routes>
        <Route element={<div>Unauthorized Page</div>} path="/unauthorized" />
        <Route element={<RoleRoute allowedRoles={["administrator"]} />}>
          <Route element={<div>Admin Portal</div>} path="/admin" />
        </Route>
      </Routes>,
      ["/admin"],
    );

    expect(screen.getByText("Unauthorized Page")).toBeInTheDocument();
  });

  it("shows a clear setup error when Supabase auth is not configured", async () => {
    vi.stubEnv("VITE_SUPABASE_URL", "");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "");
    renderWithRouter(<LoginPage />);

    fillLogin();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY/i,
    );
  });

  it("shows a focused outage alert and allows a citizen to retry sign-in", async () => {
    const signIn = vi.spyOn(authApi, "authenticateAccount")
      .mockRejectedValueOnce(new AuthRetryableFetchError("Failed to fetch", 0))
      .mockResolvedValueOnce(citizen);
    renderWithRouter(<LoginPage />);
    fillLogin();
    const submit = screen.getByRole("button", { name: "Sign in" });
    fireEvent.click(submit);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/account service is unavailable/i);
    expect(alert).toHaveFocus();
    expect(useAuthStore.getState().user).toBeNull();
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    await waitFor(() => expect(useAuthStore.getState().user).toEqual(citizen));
    expect(signIn).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([
    [{ status: 400, code: "invalid_credentials" }, /sign-in could not be completed/i],
    [{ status: 429 }, /too many attempts/i],
    [{ status: 403, code: "email_not_confirmed" }, /confirm your email address/i],
  ] as const)("preserves sign-in feedback for %o", async (error, expected) => {
    vi.spyOn(authApi, "authenticateAccount").mockRejectedValue(error);
    renderWithRouter(<LoginPage />);
    fillLogin();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(expected);
  });

  it.each([true, false])("identifies a missing profile database during sign-in (dev=%s)", async (dev) => {
    vi.stubEnv("DEV", dev);
    vi.spyOn(authApi, "authenticateAccount").mockRejectedValue(
      new ApiError(503, "HTTP_503", "database_not_configured"),
    );
    renderWithRouter(<LoginPage />);
    fillLogin();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    const alert = await screen.findByRole("alert");
    if (dev) {
      expect(alert).toHaveTextContent(/DATABASE_URL.*restart FastAPI/i);
    } else {
      expect(alert).toHaveTextContent(/cannot access your profile/i);
      expect(alert).not.toHaveTextContent(/DATABASE_URL|\.env|FastAPI/);
    }
    expect(useAuthStore.getState().user).toBeNull();
  });

  it("distinguishes a missing database from a signup outage after confirmation", async () => {
    vi.stubEnv("DEV", true);
    vi.spyOn(authApi, "getRegistrationSessionEmail").mockResolvedValue(citizen.email);
    vi.spyOn(authApi, "registerCitizenProfile").mockRejectedValue(
      new ApiError(503, "HTTP_503", "database_not_configured"),
    );
    const signUp = vi.spyOn(authApi, "signUpCitizen");
    renderWithRouter(<RegisterPage />);
    const submit = await screen.findByRole("button", { name: "Complete profile" });
    fillProfileDetails();
    fireEvent.click(submit);
    expect(await screen.findByRole("alert")).toHaveTextContent(/DATABASE_URL/);
    expect(signUp).not.toHaveBeenCalled();
    expect(useAuthStore.getState().user).toBeNull();
  });

  it("keeps registration details available after an outage without writing a profile", async () => {
    vi.spyOn(authApi, "getRegistrationSessionEmail").mockResolvedValue(null);
    vi.spyOn(authApi, "signUpCitizen").mockRejectedValue(new AuthRetryableFetchError("Failed to fetch", 0));
    const registerProfile = vi.spyOn(authApi, "registerCitizenProfile");
    renderWithRouter(<RegisterPage />);
    fillRegistration();
    const submit = await registrationButton();
    fireEvent.click(submit);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/account service is unavailable/i);
    expect(alert).toHaveFocus();
    expect(screen.getByLabelText("Full name")).toHaveValue("Test Citizen");
    expect(submit).toBeEnabled();
    expect(registerProfile).not.toHaveBeenCalled();
    expect(useAuthStore.getState().user).toBeNull();
  });

  it("requires a full name before starting citizen registration", async () => {
    vi.spyOn(authApi, "getRegistrationSessionEmail").mockResolvedValue(null);
    renderWithRouter(<RegisterPage />);

    expect(screen.queryByRole("button", { name: "Election Officer" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Administrator" })).not.toBeInTheDocument();
    fireEvent.click(await registrationButton());
    expect(screen.getByRole("alert")).toHaveTextContent(/Enter your full name/i);
  });

  it("requires a valid phone number only if one is entered", async () => {
    vi.spyOn(authApi, "getRegistrationSessionEmail").mockResolvedValue(null);
    const signUp = vi.spyOn(authApi, "signUpCitizen");
    renderWithRouter(<RegisterPage />);

    fillRegistration();
    fireEvent.change(screen.getByLabelText(/Indian mobile number/), {
      target: { value: "12345" },
    });
    fireEvent.click(await registrationButton());

    expect(screen.getByRole("alert")).toHaveTextContent(/valid 10-digit Indian mobile number/i);
    expect(signUp).not.toHaveBeenCalled();
  });

  it("rejects a short password and mismatching confirmation before sign-up", async () => {
    vi.spyOn(authApi, "getRegistrationSessionEmail").mockResolvedValue(null);
    const signUp = vi.spyOn(authApi, "signUpCitizen");
    renderWithRouter(<RegisterPage />);

    fillRegistration();
    fireEvent.change(screen.getByLabelText("Password", { exact: true }), { target: { value: "short" } });
    const button = await registrationButton();
    fireEvent.click(button);
    expect(screen.getByRole("alert")).toHaveTextContent(/at least 10 characters/i);
    fireEvent.change(screen.getByLabelText("Password", { exact: true }), { target: { value: "different-password" } });
    fireEvent.click(button);
    expect(screen.getByRole("alert")).toHaveTextContent(/Passwords do not match/i);
    expect(signUp).not.toHaveBeenCalled();
  });

  it("requests email confirmation without a phone number or an application profile write", async () => {
    vi.spyOn(authApi, "getRegistrationSessionEmail").mockResolvedValue(null);
    const registerProfile = vi.spyOn(authApi, "registerCitizenProfile");
    const signUp = vi.spyOn(authApi, "signUpCitizen").mockResolvedValue(null);
    renderWithRouter(<RegisterPage />);

    fillRegistration();
    expect(screen.getByLabelText(/Indian mobile number/)).not.toBeRequired();
    expect(screen.queryByText(/Residential location/i)).not.toBeInTheDocument();
    fireEvent.click(await registrationButton());

    expect(await screen.findByText(/Check your inbox for a confirmation link/i)).toBeInTheDocument();
    expect(signUp).toHaveBeenCalledWith("citizen@example.test", "long-test-password");
    expect(registerProfile).not.toHaveBeenCalled();
  });

  it.each([
    { code: "email_address_not_authorized" },
    new AuthRetryableFetchError("Error sending confirmation email", 500),
  ])("explains when the provider cannot send a confirmation email (%o)", async (failure) => {
    vi.spyOn(authApi, "getRegistrationSessionEmail").mockResolvedValue(null);
    const signUp = vi.spyOn(authApi, "signUpCitizen").mockRejectedValue(failure);
    renderWithRouter(<RegisterPage />);

    fillRegistration();
    fireEvent.click(await registrationButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not send a confirmation email/i);
    expect(signUp).toHaveBeenCalledOnce();
  });

  it("completes the citizen profile after returning with a confirmed email", async () => {
    vi.spyOn(authApi, "getRegistrationSessionEmail").mockResolvedValue("citizen@example.test");
    const signUp = vi.spyOn(authApi, "signUpCitizen");
    const registerProfile = vi.spyOn(authApi, "registerCitizenProfile").mockResolvedValue({
      user: citizen,
      message: "Profile created",
    });
    renderWithRouter(
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/citizen" element={<div>Citizen Portal</div>} />
        <Route path="/citizen/enrollment" element={<div>Biometric Enrollment</div>} />
      </Routes>,
      ["/register"],
    );

    const complete = await screen.findByRole("button", { name: "Complete profile" });
    expect(screen.getByLabelText("Email address")).toBeRequired();
    expect(screen.getByLabelText("Email address")).toHaveValue("citizen@example.test");
    expect(screen.queryByLabelText("Password", { exact: true })).not.toBeInTheDocument();
    fillProfileDetails();
    fireEvent.click(complete);

    expect(await screen.findByText("Biometric Enrollment")).toBeInTheDocument();
    expect(signUp).not.toHaveBeenCalled();
    expect(registerProfile).toHaveBeenCalledWith({
      email: "citizen@example.test",
      fullName: "Test Citizen",
      dateOfBirth: "1995-02-01",
      voterId: "ABC1234567",
      legacyEpicReviewRequested: false,
      privacyAccepted: true,
    });
  });

  it("saves an optional phone number when sign-up returns a confirmed session", async () => {
    vi.spyOn(authApi, "getRegistrationSessionEmail").mockResolvedValue(null);
    vi.spyOn(authApi, "signUpCitizen").mockResolvedValue("citizen@example.test");
    const registerProfile = vi.spyOn(authApi, "registerCitizenProfile").mockResolvedValue({
      user: citizen,
      message: "Profile created",
    });
    renderWithRouter(<RegisterPage />);

    fillRegistration();
    fireEvent.change(screen.getByLabelText(/Indian mobile number/), {
      target: { value: "9876543210" },
    });
    fireEvent.click(await registrationButton());

    await waitFor(() => {
      expect(registerProfile).toHaveBeenCalledWith(expect.objectContaining({
        mobile: "+919876543210",
      }));
    });
    expect(useDemoStore.getState().accounts).toEqual([]);
  });

  it("uses the server profile on citizen login even with a stale demo copy", async () => {
    vi.stubEnv("DEV", true);
    useDemoStore.getState().registerAccount({
      role: "citizen", email: "citizen@example.test", password: "long-test-password",
      fullName: "Outdated Demo Name", voterId: "OLD1234567", dateOfBirth: "1990-01-01",
    });
    const saved = { ...citizen, fullName: "Saved Citizen", voterId: "ABC1234567",
      dateOfBirth: "1995-02-01", mobile: "+919876543210" };
    const signIn = vi.spyOn(authApi, "authenticateAccount").mockResolvedValue(saved);
    renderWithRouter(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/citizen" element={<VoterProfilePage />} />
      </Routes>, ["/login"],
    );
    fillLogin();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Saved Citizen")).toBeInTheDocument();
    expect(screen.getByText("ABC1234567")).toBeInTheDocument();
    expect(screen.getByText("1995-02-01")).toBeInTheDocument();
    expect(screen.getByText("+919876543210")).toBeInTheDocument();
    expect(signIn).toHaveBeenCalledOnce();
    expect(useAuthStore.getState().isDemo).toBe(false);
  });

  it("uses email and password to sign in and opens the citizen portal", async () => {
    const signIn = vi.spyOn(authApi, "authenticateAccount").mockResolvedValue(citizen);
    renderWithRouter(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/citizen" element={<div>Citizen Portal</div>} />
      </Routes>,
      ["/login"],
    );

    expect(screen.queryByLabelText(/mobile number/i)).not.toBeInTheDocument();
    fillLogin();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Citizen Portal")).toBeInTheDocument();
    expect(signIn).toHaveBeenCalledWith("citizen@example.test", "long-test-password");
  });

  it("directs an authenticated citizen to complete an unfinished profile", async () => {
    vi.spyOn(authApi, "authenticateAccount").mockRejectedValue(
      new ApiError(403, "PROFILE_NOT_PROVISIONED", "Profile missing"),
    );
    renderWithRouter(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<div>Profile Setup</div>} />
      </Routes>,
      ["/login"],
    );

    fillLogin();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Profile Setup")).toBeInTheDocument();
  });
});
