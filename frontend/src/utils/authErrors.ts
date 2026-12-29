export type AuthErrorKind = "rateLimited" | "expiredOtp" | "invalidOtp" | "generic";

export function isAuthRateLimited(error: unknown): boolean {
  return getAuthErrorKind(error) === "rateLimited";
}

export function getAuthServiceErrorKey(error: unknown) {
  if (typeof error !== "object" || error === null || !("status" in error)) return null;
  if (error.status === 503 && "detail" in error) {
    if (error.detail === "database_not_configured" && import.meta.env.DEV) {
      return "auth.databaseSetupRequired";
    }
    if (error.detail === "database_unavailable" && import.meta.env.DEV) {
      return "auth.databaseConnectionFailed";
    }
    if (error.detail === "database_not_configured" || error.detail === "database_unavailable") {
      return "auth.profileDatabaseUnavailable";
    }
  }
  // Supabase Auth and the API client both use status 0 for transport failures.
  const { status } = error;
  return status === 0 || (typeof status === "number" && status >= 500 && status < 600)
    ? "auth.serviceUnavailable"
    : null;
}

export function isSupabaseSetupError(error: unknown): error is Error {
  return (
    error instanceof Error &&
    /VITE_SUPABASE_URL|VITE_SUPABASE_PUBLISHABLE_KEY/.test(error.message)
  );
}

export function getAuthErrorKind(error: unknown): AuthErrorKind {
  if (typeof error !== "object" || error === null) return "generic";
  const candidate = error as {
    code?: unknown;
    status?: unknown;
    message?: unknown;
  };
  const code = typeof candidate.code === "string" ? candidate.code.toLowerCase() : "";
  const message =
    typeof candidate.message === "string" ? candidate.message.toLowerCase() : "";

  if (
    candidate.status === 429 ||
    code.includes("rate_limit") ||
    code === "otp_cooldown" ||
    /too many requests|rate limit exceeded/.test(message)
  ) {
    return "rateLimited";
  }
  if (code.includes("otp_expired") || /expired|has expired/.test(message)) {
    return "expiredOtp";
  }
  if (
    code.includes("otp") ||
    code.includes("token") ||
    /invalid code|invalid otp|token is invalid/.test(message)
  ) {
    return "invalidOtp";
  }
  return "generic";
}
