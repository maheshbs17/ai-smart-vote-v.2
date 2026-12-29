import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { AuthFormError } from "../../components/auth/AuthFormError";
import { AuthSplitLayout } from "../../components/layout/AuthSplitLayout";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { ApiError, authApi } from "../../services/api";
import { useAuthStore } from "../../stores/authStore";
import { ACCOUNT_ROLE_OPTIONS, getPortalPath, isAccountRole } from "../../utils/authRoutes";
import type { UserRole } from "../../types";
import { getAuthServiceErrorKey, isAuthRateLimited, isSupabaseSetupError } from "../../utils/authErrors";
import { isValidEmail } from "../../utils/authValidation";
import { createDemoProfile, DEMO_PASSWORD, DEMO_ROLES } from "../../services/demoAuth";

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedRole, setSelectedRole] = useState<UserRole>(() => {
    const requestedRole = searchParams.get("role");
    return ACCOUNT_ROLE_OPTIONS.find(({ value }) => value === requestedRole)?.value ?? "citizen";
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const setUser = useAuthStore((state) => state.setUser);
  const setDemoUser = useAuthStore((state) => state.setDemoUser);

  const enterDemo = (demoRole: (typeof DEMO_ROLES)[number]) => {
    setError(null);
    setDemoUser(createDemoProfile(demoRole));
    navigate(getPortalPath(demoRole.role), { replace: true });
  };

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const normalizedEmail = email.trim().toLowerCase();
    if (!isValidEmail(normalizedEmail)) {
      setError(t("auth.invalidEmail"));
      return;
    }
    if (!password) {
      setError(t("auth.passwordRequired"));
      return;
    }

    const authState = useAuthStore.getState();
    authState.setProfileRegistrationPending(true);
    setSubmitting(true);
    try {
      const user = await authApi.authenticateAccount(normalizedEmail, password, selectedRole);
      setUser(user);
      navigate(getPortalPath(user.role), { replace: true });
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.code === "PROFILE_NOT_PROVISIONED") {
        navigate("/register", { replace: true });
        return;
      }
      const code = (requestError as { code?: string } | null)?.code;
      const serviceError = getAuthServiceErrorKey(requestError);
      if (code === "email_not_confirmed") {
        setError(t("auth.emailConfirmationRequired"));
      } else if (
        requestError instanceof ApiError &&
        ["ROLE_REQUEST_PENDING", "ROLE_REQUEST_REJECTED"].includes(requestError.code)
      ) {
        setError(requestError.detail);
      } else if (requestError instanceof ApiError && requestError.code === "ACCOUNT_ROLE_MISMATCH") {
        setError(requestError.detail);
      } else if (isAuthRateLimited(requestError)) {
        setError(t("auth.authRateLimited"));
      } else if (isSupabaseSetupError(requestError)) {
        setError(requestError.message);
      } else if (serviceError) {
        setError(t(serviceError));
      } else {
        setError(t("auth.loginFailed"));
      }
    } finally {
      authState.setProfileRegistrationPending(false);
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout>
      <Card className="p-6 sm:p-8" variant="default">
        <p className="font-heading text-xs font-bold uppercase tracking-[0.2em] text-terracotta-deep">
          {t("auth.citizenAccess")}
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-dark-olive sm:text-4xl">
          {t("auth.loginTitle")}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-dark-olive/70">
          {t("auth.loginSubtitle")}
        </p>

        <form autoComplete="off" className="mt-6 space-y-5" noValidate onSubmit={(event) => void signIn(event)}>
          <Select
            label="Select your account role"
            onChange={(event) => {
              if (isAccountRole(event.target.value)) setSelectedRole(event.target.value);
            }}
            options={ACCOUNT_ROLE_OPTIONS.map(({ value, label }) => ({ value, label }))}
            value={selectedRole}
          />
          <Input
            autoComplete="off"
            label={t("auth.email")}
            maxLength={255}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
            type="email"
            value={email}
          />
          <Input
            autoComplete="off"
            label={t("auth.password")}
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
          <Link
            className="block text-sm font-semibold text-terracotta-deep hover:underline"
            to="/forgot-password"
          >
            {t("auth.forgotPassword")}
          </Link>
          <AuthFormError message={error} />
          <Button className="w-full" isLoading={submitting} type="submit" variant="primary">
            <LockKeyhole aria-hidden="true" className="h-4 w-4" />
            {t("auth.signIn")}
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Button>
        </form>

        {import.meta.env.DEV && (
          <div className="mt-6 border-t border-soft-border pt-5">
            <p className="text-xs font-bold uppercase tracking-wider text-dark-olive/70">
              Demo Role Login
            </p>
            <p className="mt-2 text-xs text-dark-olive/60">
              Password: <code>{DEMO_PASSWORD}</code>
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {DEMO_ROLES.map((demoRole) => (
                <button
                  className="rounded-xl border border-dark-olive/15 px-3 py-2 text-left text-xs font-semibold text-dark-olive transition-colors hover:border-olive-deep/40 hover:bg-olive-pale/40"
                  key={demoRole.role}
                  type="button"
                  onClick={() => enterDemo(demoRole)}
                >
                  {demoRole.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <p className="mt-6 border-t border-soft-border pt-5 text-center text-sm text-dark-olive/70">
          {t("auth.noAccount")}{" "}
          <Link
            className="font-semibold text-terracotta-deep hover:underline"
            to={`/register?role=${encodeURIComponent(selectedRole)}`}
          >
            {t("auth.createAccount")}
          </Link>
        </p>
      </Card>
    </AuthSplitLayout>
  );
}
