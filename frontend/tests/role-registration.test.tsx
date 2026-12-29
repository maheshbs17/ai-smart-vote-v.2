import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

import "../src/locales/i18n";
import { RegisterPage } from "../src/pages/auth/RegisterPage";
import { authApi } from "../src/services/api";
import { useAuthStore } from "../src/stores/authStore";
import { ACCOUNT_ROLE_OPTIONS } from "../src/utils/authRoutes";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAuthStore.getState().clearAuth();
});

it("offers every create-account role option", () => {
  vi.spyOn(authApi, "getRegistrationSessionEmail").mockResolvedValue(null);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/register"]}>
        <RegisterPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  const roleSelect = screen.getByLabelText("Choose account role");
  expect(Array.from(roleSelect.querySelectorAll("option")).map((option) => option.value))
    .toEqual(ACCOUNT_ROLE_OPTIONS.map(({ value }) => value));
  expect(screen.getByLabelText(/EPIC number/i)).toBeInTheDocument();
  expect(screen.getByText("Face and iris enrollment")).toBeInTheDocument();
});

it("allows a confirmed-email session to switch from citizen to an official role", async () => {
  vi.spyOn(authApi, "getRegistrationSessionEmail").mockResolvedValue("confirmed@example.test");
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/register"]}>
        <RegisterPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  const roleSelect = await screen.findByLabelText("Choose account role");
  expect(roleSelect).toBeEnabled();
  expect(roleSelect).toHaveValue("citizen");
  fireEvent.change(roleSelect, { target: { value: "administrator" } });
  expect(roleSelect).toHaveValue("administrator");
  expect(screen.getByLabelText("Email address")).toHaveValue("confirmed@example.test");
  expect(screen.getByLabelText("Email address")).toHaveAttribute("readonly");
  expect(screen.getByRole("button", { name: "Create account" })).toBeInTheDocument();
});

it.each(ACCOUNT_ROLE_OPTIONS.filter(({ value }) => value !== "citizen"))(
  "directly creates selected $label role with an authorization code",
  async ({ value: selectedRole }) => {
  vi.spyOn(authApi, "getRegistrationSessionEmail").mockResolvedValue(null);
  const signUpRole = vi.spyOn(authApi, "signUpRoleRequest").mockResolvedValue("authority@example.test");
  const registerOfficial = vi.spyOn(authApi, "registerOfficialRole").mockResolvedValue({
    user: {
      id: "official-user",
      email: "authority@example.test",
      fullName: "Synthetic Administrator",
      role: selectedRole,
      isActive: true,
      consentGranted: false,
      faceEnrolled: false,
      irisEnrolled: false,
      createdAt: new Date().toISOString(),
    },
    message: "Official role account created.",
  });
  vi.spyOn(authApi, "logout").mockResolvedValue(undefined);

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/register"]}>
        <RegisterPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  fireEvent.change(screen.getByLabelText("Choose account role"), {
    target: { value: selectedRole },
  });
  fireEvent.change(screen.getByLabelText("Full name"), {
    target: { value: "Synthetic Administrator" },
  });
  fireEvent.change(screen.getByLabelText("Email address"), {
    target: { value: "authority@example.test" },
  });
  fireEvent.change(screen.getByLabelText("Password", { exact: true }), {
    target: { value: "long-test-password" },
  });
  fireEvent.change(screen.getByLabelText("Confirm password"), {
    target: { value: "long-test-password" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: /acknowledge/i }));
  const submit = await screen.findByRole("button", { name: "Create account" });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);

  await waitFor(() => expect(registerOfficial).toHaveBeenCalledOnce());
  expect(screen.queryByLabelText(/EPIC number/i)).not.toBeInTheDocument();
  expect(screen.queryByText("Face and iris enrollment")).not.toBeInTheDocument();
  expect(signUpRole).toHaveBeenCalledWith(
    "authority@example.test",
    "long-test-password",
    selectedRole,
  );
  expect(registerOfficial).toHaveBeenCalledWith({
    fullName: "Synthetic Administrator",
    email: "authority@example.test",
    requestedRole: selectedRole,
    privacyAccepted: true,
  });
  },
);

it("offers explicit confirmation resend when signup email is rate limited", async () => {
  vi.spyOn(authApi, "getRegistrationSessionEmail").mockResolvedValue(null);
  const signUpRole = vi.spyOn(authApi, "signUpRoleRequest").mockRejectedValue(
    Object.assign(new Error("Email rate limit exceeded"), {
      code: "over_email_send_rate_limit",
      status: 429,
    }),
  );
  const resend = vi.spyOn(authApi, "resendSignupConfirmation").mockResolvedValue(undefined);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/register"]}>
        <RegisterPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  fireEvent.change(screen.getByLabelText("Choose account role"), {
    target: { value: "administrator" },
  });
  fireEvent.change(screen.getByLabelText("Full name"), {
    target: { value: "Synthetic Administrator" },
  });
  fireEvent.change(screen.getByLabelText("Email address"), {
    target: { value: "authority@example.test" },
  });
  fireEvent.change(screen.getByLabelText("Password", { exact: true }), {
    target: { value: "long-test-password" },
  });
  fireEvent.change(screen.getByLabelText("Confirm password"), {
    target: { value: "long-test-password" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: /acknowledge/i }));
  fireEvent.click(await screen.findByRole("button", { name: "Create account" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(/too many confirmation email requests/i);
  expect(screen.getByRole("status")).toHaveTextContent(/Supabase email delivery and SMTP settings/i);
  expect(signUpRole).toHaveBeenCalledOnce();
  expect(resend).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Resend confirmation email" }));

  expect(await screen.findByText(/accepted the confirmation email request/i)).toBeInTheDocument();
  expect(resend).toHaveBeenCalledWith("authority@example.test", "administrator");
  expect(signUpRole).toHaveBeenCalledOnce();
});
