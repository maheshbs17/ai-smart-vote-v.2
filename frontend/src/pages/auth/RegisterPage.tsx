import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight } from "lucide-react";
import { AuthFormError } from "../../components/auth/AuthFormError";
import { AuthSplitLayout } from "../../components/layout/AuthSplitLayout";
import { WebcamPreview } from "../../components/webcam/WebcamPreview";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { ApiError, authApi, consentApi, enrollmentApi } from "../../services/api";
import { ACCOUNT_ROLE_OPTIONS, getPortalPath, isAccountRole } from "../../utils/authRoutes";
import type { UserProfile, UserRole } from "../../types";
import type { CitizenRegistrationProfile } from "../../types/auth";
import { useAuthStore } from "../../stores/authStore";
import {
  isLegacyEpicReviewFormat,
  isModernEpic,
  isValidEmail,
  isValidIndianMobile,
  MIN_CITIZEN_PASSWORD_LENGTH,
  normalizeEpic,
  toIndiaE164,
} from "../../utils/authValidation";
import { getAuthServiceErrorKey, isAuthRateLimited, isSupabaseSetupError } from "../../utils/authErrors";

export function RegisterPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const user = useAuthStore((state) => state.user);
  const [selectedRole, setSelectedRole] = useState<UserRole>(() => {
    const requestedRole = searchParams.get("role");
    return ACCOUNT_ROLE_OPTIONS.find(({ value }) => value === requestedRole)?.value ?? "citizen";
  });
  const [fullName, setFullName] = useState("");
  const [voterId, setVoterId] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [faceImage, setFaceImage] = useState<string | null>(null);
  const [irisImage, setIrisImage] = useState<string | null>(null);
  const [biometricConsent, setBiometricConsent] = useState(false);
  const [legacyEpicReviewRequested, setLegacyEpicReviewRequested] = useState(false);
  const [confirmedEmail, setConfirmedEmail] = useState<string | null>(null);
  const [waitingForConfirmation, setWaitingForConfirmation] = useState(false);
  const [signupRateLimited, setSignupRateLimited] = useState(false);
  const [resendingConfirmation, setResendingConfirmation] = useState(false);
  const [confirmationResent, setConfirmationResent] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) navigate(getPortalPath(user.role), { replace: true });
  }, [navigate, user]);

  useEffect(() => {
    let active = true;
    void authApi.getRegistrationSessionEmail(true)
      .then((sessionEmail) => {
        if (!active || !sessionEmail) return;
        setConfirmedEmail(sessionEmail);
        setEmail(sessionEmail);
      })
      .catch((requestError) => {
        if (active && isSupabaseSetupError(requestError)) {
          setError(requestError.message);
        }
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => { active = false; };
  }, []);

  const epicIsModern = isModernEpic(voterId);
  const epicCanBeReviewed = isLegacyEpicReviewFormat(voterId) && !epicIsModern;

  const resendSignupConfirmation = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!isValidEmail(normalizedEmail) || resendingConfirmation) return;
    setError(null);
    setResendingConfirmation(true);
    try {
      const requestedRole = selectedRole === "citizen" || selectedRole === "voter"
        ? undefined
        : selectedRole;
      await authApi.resendSignupConfirmation(normalizedEmail, requestedRole);
      setConfirmationResent(true);
    } catch (requestError) {
      const serviceError = getAuthServiceErrorKey(requestError);
      if (isAuthRateLimited(requestError)) {
        setError(t("auth.emailSignupRateLimited"));
      } else if (isSupabaseSetupError(requestError)) {
        setError(requestError.message);
      } else if (serviceError) {
        setError(t(serviceError));
      } else {
        setError(t("auth.emailDeliveryUnavailable"));
      }
    } finally {
      setResendingConfirmation(false);
    }
  };

  const registerOrResumeCitizenProfile = async (
    payload: CitizenRegistrationProfile,
  ): Promise<UserProfile> => {
    try {
      const result = await authApi.registerCitizenProfile(payload);
      return result.user;
    } catch (requestError) {
      if (!(requestError instanceof ApiError) || requestError.code !== "REGISTRATION_CONFLICT") {
        throw requestError;
      }
      // An earlier attempt may have saved this profile before biometric enrollment failed.
      const existing = await authApi.me().catch(() => null);
      if (existing?.voterId?.toUpperCase() === payload.voterId) {
        return existing;
      }
      throw requestError;
    }
  };

  const submitRegistration = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (checkingSession || submitting || user) return;
    setError(null);
    const normalizedName = fullName.trim();
    const normalizedEmail = confirmedEmail ?? email.trim().toLowerCase();
    const parsedDob = dateOfBirth ? new Date(`${dateOfBirth}T00:00:00`) : null;
    const requestedRole = selectedRole === "citizen" || selectedRole === "voter"
      ? null
      : selectedRole;

    if (normalizedName.length < 2) {
      setError(t("auth.fullNameRequired"));
      return;
    }
    if (selectedRole === "citizen" && (
      !parsedDob ||
      Number.isNaN(parsedDob.getTime()) ||
      parsedDob.getTime() >= new Date().setHours(0, 0, 0, 0)
    )) {
      setError(t("auth.invalidDateOfBirth"));
      return;
    }
    if (selectedRole === "citizen" && !epicIsModern && !(epicCanBeReviewed && legacyEpicReviewRequested)) {
      setError(t(epicCanBeReviewed ? "auth.legacyEpicReviewRequired" : "auth.invalidEpicFormat"));
      return;
    }
    if (selectedRole === "citizen" && mobile && !isValidIndianMobile(mobile)) {
      setError(t("auth.invalidIndianMobile"));
      return;
    }
    if (!isValidEmail(normalizedEmail)) {
      setError(t("auth.invalidEmail"));
      return;
    }
    if (!confirmedEmail && password.length < MIN_CITIZEN_PASSWORD_LENGTH) {
      setError(t("auth.passwordMinimumLength"));
      return;
    }
    if (!confirmedEmail && password !== confirmPassword) {
      setError(t("auth.passwordsDoNotMatch"));
      return;
    }
    if (!privacyAccepted) {
      setError(t("auth.privacyAcknowledgmentRequired"));
      return;
    }
    if (selectedRole === "citizen" && !faceImage) {
      setError("Upload or capture a face image before creating the account.");
      return;
    }
    if (selectedRole === "citizen" && !irisImage) {
      setError("Upload or capture an iris image before creating the account.");
      return;
    }
    if (selectedRole === "citizen" && !biometricConsent) {
      setError("Consent to encrypted face and iris template enrollment before creating the account.");
      return;
    }

    const authState = useAuthStore.getState();
    authState.setProfileRegistrationPending(true);
    setSubmitting(true);
    let requestingSignupConfirmation = false;
    try {
      if (!confirmedEmail) {
        requestingSignupConfirmation = true;
        const sessionEmail = requestedRole
          ? await authApi.signUpRoleRequest(normalizedEmail, password, requestedRole)
          : await authApi.signUpCitizen(normalizedEmail, password);
        requestingSignupConfirmation = false;
        setPassword("");
        setConfirmPassword("");
        if (!sessionEmail) {
          setWaitingForConfirmation(true);
          setSignupRateLimited(false);
          return;
        }
        if (sessionEmail !== normalizedEmail) {
          setError(t("auth.signOutBeforeRegistration"));
          return;
        }
        setEmail(sessionEmail);
        setConfirmedEmail(sessionEmail);
      }

      if (requestedRole) {
        const result = await authApi.registerOfficialRole({
          fullName: normalizedName,
          email: normalizedEmail,
          requestedRole,
          privacyAccepted: true,
        });
        authState.setUser(result.user);
        navigate(getPortalPath(result.user.role), { replace: true });
        return;
      }

      if (selectedRole !== "citizen") {
        setError(t("auth.registrationDetailsInvalid"));
        return;
      }
      if (!faceImage || !irisImage) {
        throw new ApiError(422, "BIOMETRIC_CAPTURE_REQUIRED", "Face and iris captures are required.");
      }

      const registeredUser = await registerOrResumeCitizenProfile({
        fullName: normalizedName,
        voterId: normalizeEpic(voterId),
        dateOfBirth,
        email: normalizedEmail,
        ...(mobile ? { mobile: toIndiaE164(mobile) } : {}),
        legacyEpicReviewRequested: !epicIsModern && legacyEpicReviewRequested,
        privacyAccepted: true,
      });
      await consentApi.recordConsent({
        accepted: true,
        policyVersion: "2026.1",
      });
      const faceResult = await enrollmentApi.enrollBiometric({
        modality: "face",
        imageBase64: faceImage,
      });
      if (!faceResult.enrolled) {
        throw new ApiError(422, "FACE_ENROLLMENT_FAILED", faceResult.detail);
      }
      const irisResult = await enrollmentApi.enrollBiometric({
        modality: "iris",
        imageBase64: irisImage,
      });
      if (!irisResult.enrolled) {
        throw new ApiError(422, "IRIS_ENROLLMENT_FAILED", irisResult.detail);
      }
      authState.setUser({
        ...registeredUser,
        consentGranted: true,
        faceEnrolled: true,
        irisEnrolled: true,
      });
      navigate(getPortalPath(registeredUser.role), { replace: true });
    } catch (requestError) {
      const code = (requestError as { code?: string } | null)?.code;
      const serviceError = getAuthServiceErrorKey(requestError);
      if (isAuthRateLimited(requestError)) {
        if (requestingSignupConfirmation) {
          setEmail(normalizedEmail);
          setWaitingForConfirmation(true);
          setSignupRateLimited(true);
          setError(t("auth.emailSignupRateLimited"));
        } else {
          setError(t("auth.authRateLimited"));
        }
      } else if (isSupabaseSetupError(requestError)) {
        setError(requestError.message);
      } else if (code === "email_address_invalid") {
        setError(t("auth.invalidEmail"));
      } else if (code === "weak_password") {
        setError(t("auth.weakPassword"));
      } else if (code === "email_not_confirmed" || code === "EMAIL_VERIFICATION_REQUIRED") {
        setError(t("auth.emailConfirmationRequired"));
      } else if (code === "AUTH_VERIFICATION_REQUIRED") {
        setError(t("auth.authVerificationRequired"));
      } else if (code === "user_already_exists" || code === "email_exists") {
        setError(t("auth.accountAlreadyExists"));
      } else if (code === "signup_disabled" || code === "email_provider_disabled") {
        setError(t("auth.emailSignupUnavailable"));
      } else if (
        code === "email_address_not_authorized" ||
        (requestError instanceof Error && /error sending (a )?confirmation email/i.test(requestError.message))
      ) {
        setError(t("auth.emailDeliveryUnavailable"));
      } else if (code === "AUTH_VERIFICATION_UNAVAILABLE") {
        setError(t("auth.emailVerificationUnavailable"));
      } else if (
        code === "IRIS_ENROLLMENT_UNAVAILABLE" ||
        code === "IRIS_ENROLLMENT_REJECTED" ||
        code === "IRIS_ENROLLMENT_FAILED" ||
        code === "FACE_ENROLLMENT_FAILED" ||
        code === "INSUFFICIENT_IMAGE_QUALITY"
      ) {
        const detail = requestError instanceof ApiError ? requestError.detail : "";
        setError(
          `${detail} Your profile is saved — sign in to finish biometric enrollment.`.trim(),
        );
      } else if (serviceError) {
        setError(t(serviceError));
      } else if (code === "REGISTRATION_CONFLICT") {
        setError(t("auth.registrationConflict"));
      } else if (requestError instanceof ApiError && requestError.status === 422) {
        setError(t("auth.registrationDetailsInvalid"));
      } else {
        setError(t("auth.registrationFailed"));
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
          {selectedRole === "citizen" ? t("auth.citizenAccess") : "OFFICIAL ACCESS"}
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-dark-olive sm:text-4xl">
          {confirmedEmail && selectedRole !== "citizen"
            ? "Create your official role account"
            : t("auth.registerTitle")}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-dark-olive/70">
          {confirmedEmail
            ? selectedRole === "citizen"
              ? t("auth.completeProfileDescription")
              : "Enter your details to create your official role account."
            : t("auth.registerDescription")}
        </p>

        <Select
          className="mt-6"
          label="Choose account role"
          onChange={(event) => {
            if (isAccountRole(event.target.value)) setSelectedRole(event.target.value);
          }}
          options={ACCOUNT_ROLE_OPTIONS.map(({ value, label }) => ({ value, label }))}
          value={selectedRole}
        />

        {waitingForConfirmation ? (
          <div className="mt-6 space-y-4">
            <p className="rounded-xl bg-ivory-warm p-4 text-sm text-dark-olive" role="status">
              {t(confirmationResent ? "auth.confirmationEmailResent" : "auth.emailConfirmationInstructions")}
            </p>
            <AuthFormError message={error} />
            <Button
              className="w-full"
              disabled={resendingConfirmation}
              isLoading={resendingConfirmation}
              onClick={() => void resendSignupConfirmation()}
              type="button"
              variant="outline"
            >
              {t("auth.resendConfirmationEmail")}
            </Button>
            {signupRateLimited && (
              <Button
                className="w-full"
                onClick={() => {
                  setWaitingForConfirmation(false);
                  setSignupRateLimited(false);
                  setConfirmationResent(false);
                  setError(null);
                }}
                type="button"
                variant="ghost"
              >
                {t("auth.backToRegistration")}
              </Button>
            )}
          </div>
        ) : (
          <>
          {selectedRole !== "citizen" && selectedRole !== "voter" && (
            <p className="mt-4 text-sm leading-relaxed text-dark-olive/75">
              This official role is assigned directly to the account.
            </p>
          )}
          <form
            autoComplete="off"
            className="mt-6 space-y-4"
            noValidate
            onSubmit={(event) => void submitRegistration(event)}
          >
            <Input
              autoComplete="name"
              label={t("auth.fullName")}
              maxLength={150}
              onChange={(event) => setFullName(event.target.value)}
              placeholder={t("auth.fullNamePlaceholder")}
              required
              value={fullName}
            />

            {selectedRole === "citizen" && (
            <div className="space-y-1.5">
              <Input
                autoCapitalize="characters"
                autoComplete="off"
                hint={t("auth.epicFormatHint")}
                label={t("auth.epicNumber")}
                maxLength={64}
                onChange={(event) => {
                  setVoterId(normalizeEpic(event.target.value));
                  setLegacyEpicReviewRequested(false);
                }}
                placeholder="ABC1234567"
                required
                value={voterId}
              />
              {epicCanBeReviewed && (
                <label className="flex items-start gap-2.5 rounded-xl bg-lavender-grey/25 p-3 text-xs leading-relaxed text-dark-olive/80">
                  <input
                    checked={legacyEpicReviewRequested}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-terracotta-deep"
                    onChange={(event) =>
                      setLegacyEpicReviewRequested(event.target.checked)
                    }
                    type="checkbox"
                  />
                  <span>{t("auth.legacyEpicReviewConsent")}</span>
                </label>
              )}
              {epicIsModern && (
                <p className="text-xs text-olive-deep">
                  {t("auth.modernEpicFormatValid")}
                </p>
              )}
            </div>
            )}

            {selectedRole === "citizen" && (
            <Input
              autoComplete="bday"
              label={t("auth.dateOfBirth")}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(event) => setDateOfBirth(event.target.value)}
              required
              type="date"
              value={dateOfBirth}
            />
            )}

            {selectedRole === "citizen" && (
            <div className="space-y-1.5">
              <label
                className="block text-sm font-medium text-dark-olive"
                htmlFor="register-mobile"
              >
                {t("auth.optionalMobile")}
              </label>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-0 flex h-11 items-center border-r border-soft-border px-4 text-sm font-semibold text-dark-olive"
                >
                  +91
                </span>
                <Input
                  autoComplete="tel-national"
                  className="pl-[4.25rem]"
                  hint={t("auth.optionalMobileHint")}
                  id="register-mobile"
                  inputMode="numeric"
                  maxLength={10}
                  onChange={(event) =>
                    setMobile(event.target.value.replace(/\D/g, "").slice(0, 10))
                  }
                  placeholder="98765 43210"
                  type="tel"
                  value={mobile}
                />
              </div>
            </div>
            )}

            <div className="space-y-1.5">
              <Input
                autoComplete="off"
                label={t("auth.email")}
                maxLength={255}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                readOnly={Boolean(confirmedEmail)}
                required
                type="email"
                value={email}
              />
              {confirmedEmail && (
                <button
                  className="text-xs font-semibold text-terracotta-deep underline underline-offset-2 hover:text-dark-olive"
                  onClick={() => {
                    void authApi.logout().finally(() => {
                      setConfirmedEmail(null);
                      setEmail("");
                      setPassword("");
                      setConfirmPassword("");
                      setError(null);
                    });
                  }}
                  type="button"
                >
                  {t("auth.useDifferentEmail")}
                </button>
              )}
            </div>
            {!confirmedEmail && (
              <>
                <Input
                  autoComplete="new-password"
                  hint={t("auth.passwordRegistrationHint")}
                  label={t("auth.password")}
                  minLength={MIN_CITIZEN_PASSWORD_LENGTH}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  type="password"
                  value={password}
                />
                <Input
                  autoComplete="new-password"
                  label={t("auth.confirmPassword")}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                  type="password"
                  value={confirmPassword}
                />
              </>
            )}

            <label className="flex items-start gap-2.5 pt-1 text-sm leading-relaxed text-dark-olive">
              <input
                checked={privacyAccepted}
                className="mt-1 h-4 w-4 shrink-0 accent-terracotta-deep"
                onChange={(event) => setPrivacyAccepted(event.target.checked)}
                type="checkbox"
              />
              <span>
                {t("auth.acknowledge")}{" "}
                <Link className="font-semibold underline underline-offset-2" to="/privacy">
                  {t("auth.privacyPolicy")}
                </Link>{" "}
                {t("auth.and")}{" "}
                <Link className="font-semibold underline underline-offset-2" to="/terms">
                  {t("auth.terms")}
                </Link>
                .
              </span>
            </label>

            {selectedRole === "citizen" && (
            <div className="space-y-4 rounded-2xl border border-soft-border bg-ivory-warm/60 p-4">
              <div>
                <p className="font-heading text-base font-bold text-dark-olive">
                  Face and iris enrollment
                </p>
                <p className="mt-1 text-xs leading-relaxed text-dark-olive/70">
                  Upload or capture both images now. Raw images are not retained; encrypted templates are used later to verify your identity before ballot access.
                </p>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-dark-olive">Face image</p>
                  {faceImage ? (
                    <div className="space-y-2">
                      <img
                        alt="Face registration preview"
                        className="max-h-48 w-full rounded-xl bg-dark-olive object-contain"
                        src={faceImage}
                      />
                      <Button type="button" variant="outline" onClick={() => setFaceImage(null)}>
                        Remove face image
                      </Button>
                    </div>
                  ) : (
                    <WebcamPreview
                      captureLabel="Save face image"
                      onCapture={(image) => setFaceImage(image)}
                      overlay="face"
                    />
                  )}
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-dark-olive">Iris image</p>
                  {irisImage ? (
                    <div className="space-y-2">
                      <img
                        alt="Iris registration preview"
                        className="max-h-48 w-full rounded-xl bg-dark-olive object-contain"
                        src={irisImage}
                      />
                      <Button type="button" variant="outline" onClick={() => setIrisImage(null)}>
                        Remove iris image
                      </Button>
                    </div>
                  ) : (
                    <WebcamPreview
                      captureLabel="Save iris image"
                      onCapture={(image) => setIrisImage(image)}
                      overlay="iris"
                    />
                  )}
                </div>
              </div>
              <label className="flex items-start gap-2.5 text-sm leading-relaxed text-dark-olive">
                <input
                  checked={biometricConsent}
                  className="mt-1 h-4 w-4 shrink-0 accent-terracotta-deep"
                  onChange={(event) => setBiometricConsent(event.target.checked)}
                  type="checkbox"
                />
                <span>I consent to creating encrypted face and iris templates for voter identity verification.</span>
              </label>
            </div>
            )}

            <AuthFormError message={error} />
            <Button
              className="w-full"
              disabled={checkingSession}
              isLoading={submitting}
              type="submit"
              variant="primary"
            >
              {t(confirmedEmail && selectedRole === "citizen"
                ? "auth.completeProfile"
                : "auth.createAccount")}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Button>
          </form>
          </>
        )}

        <p className="mt-6 border-t border-soft-border pt-5 text-center text-sm text-dark-olive/70">
          {t("auth.alreadyHaveAccount")}{" "}
          <Link
            className="font-semibold text-terracotta-deep hover:underline"
            to={`/login?role=${encodeURIComponent(selectedRole)}`}
          >
            {t("auth.loginTitle")}
          </Link>
        </p>
      </Card>
    </AuthSplitLayout>
  );
}
