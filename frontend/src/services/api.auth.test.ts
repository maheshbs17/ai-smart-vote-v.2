import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  resend: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("./supabase", () => ({
  getSupabaseClient: () => ({ auth: authMocks }),
  isSupabaseConfigured: () => true,
}));

import {
  adminApi,
  ApiError,
  authApi,
} from "./api";
import { useAuthStore } from "../stores/authStore";

const email = "citizen@example.test";
const password = "a-test-password";
const authUser = { email, email_confirmed_at: "2026-12-02T00:00:00Z" };
const profile = { id: "synthetic-user", email, role: "citizen" };

describe("citizen email and password authentication", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    authMocks.getSession.mockResolvedValue({
      data: { session: { access_token: "test-token", user: authUser } },
      error: null,
    });

    authMocks.signInWithPassword.mockResolvedValue({ data: { user: authUser }, error: null });
    authMocks.signOut.mockResolvedValue({ error: null });
  });

  describe("demo session API errors", () => {
    afterEach(() => {
      useAuthStore.getState().clearAuth();
      vi.unstubAllGlobals();
    });

    it("does not expire a demo session when a protected API returns 401", async () => {
      useAuthStore.getState().setDemoUser({
        id: "demo-administrator",
        email: "administrator@demo.local",
        fullName: "Demo Administrator",
        role: "administrator",
        isActive: true,
        consentGranted: false,
        faceEnrolled: false,
        irisEnrolled: false,
        createdAt: new Date().toISOString(),
      });
      authMocks.getSession.mockResolvedValue({
        data: { session: null },
        error: null,
      });
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
        Response.json({ detail: "Authentication required." }, { status: 401 }),
      ));

      await expect(adminApi.getOverview()).rejects.toMatchObject({ status: 401 });
      expect(useAuthStore.getState().sessionExpired).toBe(false);
      expect(useAuthStore.getState().user?.id).toBe("demo-administrator");
    });
  });

  afterEach(() => {
    useAuthStore.getState().clearAuth();
    vi.unstubAllGlobals();
  });

  it("sends credentials only to Supabase during sign-up and requests a confirmation link", async () => {
    authMocks.signUp.mockResolvedValue({ data: { session: null }, error: null });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(authApi.signUpCitizen(email, password)).resolves.toBeNull();
    expect(authMocks.signUp).toHaveBeenCalledWith({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/register` },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("preserves the requested role through email confirmation", async () => {
    authMocks.signUp.mockResolvedValue({ data: { session: null }, error: null });

    await expect(authApi.signUpRoleRequest(email, password, "administrator")).resolves.toBeNull();

    expect(authMocks.signUp).toHaveBeenCalledWith({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/register?role=administrator`,
      },
    });

  });

  it("returns an immediate session email when confirmation is disabled", async () => {
    authMocks.signUp.mockResolvedValue({
      data: {
        session: {
          user: { email, email_confirmed_at: null },
        },
      },
      error: null,
    });

    await expect(authApi.signUpRoleRequest(email, password, "administrator"))
      .resolves.toBe(email);
  });

  it("resends signup confirmation to the selected role route", async () => {
    authMocks.resend.mockResolvedValue({ error: null });

    await expect(authApi.resendSignupConfirmation(email, "administrator")).resolves.toBeUndefined();

    expect(authMocks.resend).toHaveBeenCalledWith({
      type: "signup",
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/register?role=administrator`,
      },
    });
  });

  it("uses a confirmed email from the session when a confirmation link returns", async () => {
    await expect(authApi.getRegistrationSessionEmail()).resolves.toBe(email);
    authMocks.getSession.mockResolvedValue({
      data: { session: { user: { email, email_confirmed_at: null } } },
      error: null,
    });
    await expect(authApi.getRegistrationSessionEmail()).resolves.toBeNull();
  });

  it("returns an unconfirmed session email when registration recovery allows it", async () => {
    authMocks.getSession.mockResolvedValue({
      data: { session: { user: { email, email_confirmed_at: null } } },
      error: null,
    });
    await expect(authApi.getRegistrationSessionEmail(true)).resolves.toBe(email);
  });

  it.each(["citizen", "voter"])("loads the provisioned %s profile after password sign-in", async (role) => {
    const signedInProfile = { ...profile, role };
    const fetchMock = vi.fn().mockResolvedValue(Response.json(signedInProfile));
    vi.stubGlobal("fetch", fetchMock);

    await expect(authApi.authenticateCitizen(email, password)).resolves.toEqual(signedInProfile);

    expect(authMocks.signInWithPassword).toHaveBeenCalledWith({ email, password });
    expect(authMocks.signUp).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/auth/me",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("preserves the database error from the profile API after successful Auth", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      Response.json({ detail: "database_not_configured" }, { status: 503 }),
    ));
    await expect(authApi.authenticateCitizen(email, password)).rejects.toMatchObject({
      status: 503,
      detail: "database_not_configured",
    });
    expect(authMocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("authenticates a provisioned official only when its backend role matches the selected role", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      Response.json({ ...profile, role: "administrator" }),
    ));

    await expect(authApi.authenticateAccount(email, password, "administrator"))
      .resolves.toMatchObject({ role: "administrator" });
    expect(authMocks.signInWithPassword).toHaveBeenCalledWith({ email, password });
  });

  it("signs out when the selected login role does not match the backend role", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      Response.json({ ...profile, role: "auditor" }),
    ));

    await expect(authApi.authenticateAccount(email, password, "administrator"))
      .rejects.toMatchObject({ code: "ACCOUNT_ROLE_MISMATCH" });
    expect(authMocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("shows pending role-request status instead of authenticating an inactive account", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(Response.json(
        { code: "ACCOUNT_INACTIVE", detail: "This application account is inactive." },
        { status: 403 },
      ))
      .mockResolvedValueOnce(Response.json({
        requestedRole: "administrator",
        status: "pending",
      })));

    await expect(authApi.authenticateAccount(email, password, "administrator"))
      .rejects.toMatchObject({ code: "ROLE_REQUEST_PENDING" });
    expect(authMocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("keeps the confirmed session for an unfinished citizen profile", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      Response.json({ code: "PROFILE_NOT_PROVISIONED", detail: "profile missing" }, { status: 403 }),
    ));

    await expect(authApi.authenticateCitizen(email, password)).rejects.toMatchObject({
      code: "PROFILE_NOT_PROVISIONED",
    });
    expect(authMocks.signOut).not.toHaveBeenCalled();
  });

  it("keeps the confirmed session when the login page routes to profile completion", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      Response.json({ code: "PROFILE_NOT_PROVISIONED", detail: "profile missing" }, { status: 403 }),
    ));

    await expect(authApi.authenticateAccount(email, password, "citizen")).rejects.toMatchObject({
      code: "PROFILE_NOT_PROVISIONED",
    });
    expect(authMocks.signOut).not.toHaveBeenCalled();
  });

  it("rejects official profiles through citizen sign-in", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      Response.json({ ...profile, role: "administrator" }),
    ));

    await expect(authApi.authenticateCitizen(email, password)).rejects.toMatchObject({
      code: "CITIZEN_ROLE_REQUIRED",
    });
    expect(authMocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("posts the citizen profile without a password or a required phone field", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ user: profile }, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const details = {
      email,
      fullName: "Synthetic Citizen",
      voterId: "ABC1234567",
      dateOfBirth: "1995-02-01",
      legacyEpicReviewRequested: false,
      privacyAccepted: true as const,
    };

    await authApi.registerCitizenProfile(details);

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/auth/register", expect.objectContaining({
      method: "POST",
      body: JSON.stringify(details),
    }));
  });

  it("submits a non-citizen role request without assigning that role", async () => {
    const payload = {
      email,
      fullName: "Synthetic Administrator",
      requestedRole: "administrator" as const,
      privacyAccepted: true as const,
    };
    const fetchMock = vi.fn().mockResolvedValue(Response.json({
      requestedRole: "administrator",
      status: "pending",
      message: "Pending review",
    }, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(authApi.registerRoleRequest(payload)).resolves.toMatchObject({
      requestedRole: "administrator",
      status: "pending",
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/auth/role-request", expect.objectContaining({
      method: "POST",
      body: JSON.stringify(payload),
    }));
  });

  it("sends the official's local schedule to the API as unambiguous timestamps", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ id: "union" }));
    vi.stubGlobal("fetch", fetchMock);
    const startsAt = "2027-04-02T09:15";
    const endsAt = "2027-04-02T18:00";
    await adminApi.createElection({
      title: "Union", scope: "local", description: "Council", instructions: "Choose one", startsAt, endsAt,
    });
    const payload = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(payload.startsAt).toBe(new Date(startsAt).toISOString());
    expect(payload.endsAt).toBe(new Date(endsAt).toISOString());
  });

  it("does not report service unavailability as a missing endpoint", () => {
    expect(new ApiError(503, "SERVICE_UNAVAILABLE", "Try again later.").isEndpointUnavailable).toBe(false);
  });
});
