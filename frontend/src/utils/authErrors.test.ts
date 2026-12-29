import { describe, expect, it } from "vitest";
import { getAuthErrorKind, getAuthServiceErrorKey } from "./authErrors";

describe("Supabase authentication error classification", () => {
  it("directs local profile database failures to the API configuration", () => {
    expect(
      getAuthServiceErrorKey({ status: 503, detail: "database_unavailable" }),
    ).toBe("auth.databaseConnectionFailed");
  });

  it("recognizes provider rate limits and cooldowns", () => {
    expect(
      getAuthErrorKind(
        Object.assign(new Error("Too many requests"), {
          code: "over_sms_send_rate_limit",
          status: 429,
        }),
      ),
    ).toBe("rateLimited");
    expect(
      getAuthErrorKind({ code: "OTP_COOLDOWN", status: 429 }),
    ).toBe("rateLimited");
  });

  it("distinguishes expired and invalid OTPs", () => {
    expect(getAuthErrorKind({ code: "otp_expired" })).toBe("expiredOtp");
    expect(getAuthErrorKind({ message: "Invalid OTP" })).toBe("invalidOtp");
  });
});
