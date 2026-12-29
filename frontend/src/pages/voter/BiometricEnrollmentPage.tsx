import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AlertCircle, Eye, ScanFace, ShieldCheck } from "lucide-react";
import { consentApi, enrollmentApi, ApiError } from "../../services/api";
import { useAuthStore } from "../../stores/authStore";
import { useUiStore } from "../../stores/uiStore";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { StatusBadge } from "../../components/ui/Badge";
import { WebcamPreview } from "../../components/webcam/WebcamPreview";

type EnrollStep = 1 | 2 | 3 | 4 | 5;

export function BiometricEnrollmentPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const setDistractionFreeMode = useUiStore((s) => s.setDistractionFreeMode);

  const [step, setStep] = useState<EnrollStep>(user?.consentGranted ? 2 : 1);
  const [consentChecked, setConsentChecked] = useState(Boolean(user?.consentGranted));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [faceOutcome, setFaceOutcome] = useState<{
    enrolled: boolean;
    detail: string;
    qualityScore?: number;
  } | null>(
    user?.faceEnrolled
      ? { enrolled: true, detail: "Previously enrolled on backend." }
      : null,
  );
  const [irisOutcome, setIrisOutcome] = useState<{
    enrolled: boolean;
    detail: string;
    qualityScore?: number;
  } | null>(
    user?.irisEnrolled
      ? { enrolled: true, detail: "Previously enrolled on backend." }
      : null,
  );

  useEffect(() => {
    setDistractionFreeMode(true);
    return () => setDistractionFreeMode(false);
  }, [setDistractionFreeMode]);

  const handleRecordConsent = async () => {
    if (!consentChecked) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await consentApi.recordConsent({
        accepted: true,
        policyVersion: "2026.1",
      });
      if (!res.consentGranted) {
        setError("Consent was not recorded. Please review your choice before continuing.");
        return;
      }
      if (user) {
        setUser({
          ...user,
          consentGranted: res.consentGranted,
          consentPolicyVersion: res.policyVersion,
          consentTimestamp: res.timestamp,
        });
      }
      setStep(2);
    } catch (err) {
      setError(
        err instanceof ApiError && err.isEndpointUnavailable
            ? "Consent service is unavailable. Please try again later."
            : err instanceof Error
              ? err.message
              : "Failed to record consent.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEnroll = async (modality: "face" | "iris", imageBase64: string) => {
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await enrollmentApi.enrollBiometric({ modality, imageBase64 });
      if (modality === "face") {
        setFaceOutcome({
          enrolled: res.enrolled,
          detail: res.detail,
          qualityScore: res.qualityScore,
        });
        if (user && res.enrolled) setUser({ ...user, faceEnrolled: true });
      } else {
        setIrisOutcome({
          enrolled: res.enrolled,
          detail: res.detail,
          qualityScore: res.qualityScore,
        });
        if (user && res.enrolled) setUser({ ...user, irisEnrolled: true });
      }
    } catch (err) {
      const message =
        err instanceof ApiError && err.isEndpointUnavailable
          ? "The biometric enrollment service could not be reached. Please try again."
          : err instanceof Error
            ? err.message
            : "Enrollment failed quality or model checks.";
      setError(message);
      const setOutcome = modality === "face" ? setFaceOutcome : setIrisOutcome;
      setOutcome((previous) => previous?.enrolled ? previous : { enrolled: false, detail: message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const capture = (modality: "face" | "iris", image: string) => {
    void handleEnroll(modality, image);
  };

  const goToStep = (next: EnrollStep) => {
    setError(null);
    setStep(next);
  };

  const modality = step === 4 ? "iris" : "face";
  const modalityLabel = modality === "iris" ? "Iris" : "Face";
  const outcome = modality === "iris" ? irisOutcome : faceOutcome;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-olive-deep">
          Step {step} of 5
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-dark-olive">
          Biometric Enrollment Wizard
        </h1>
      </div>

      {error && (
        <div
          className="flex items-start gap-2.5 rounded-2xl border border-terracotta/40 bg-terracotta-soft p-4 text-xs font-medium text-terracotta-deep"
          role="alert"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {step === 1 && (
        <Card className="space-y-5" variant="default">
          <div className="flex items-center gap-3">
            <ShieldCheck aria-hidden="true" className="h-6 w-6 text-terracotta-deep" />
            <h2 className="font-heading text-xl font-bold">{t("biometrics.consentTitle")}</h2>
          </div>
          <p className="text-sm leading-relaxed text-dark-olive/80">
            {t("biometrics.consentBody")}
          </p>
          <div className="grid gap-3 rounded-2xl border border-soft-border bg-ivory-warm/70 p-4 text-xs leading-relaxed text-dark-olive/80 sm:grid-cols-2">
            <div>
              <p className="font-bold text-dark-olive">Purpose & Processing</p>
              <p className="mt-1">
                Face embeddings and segmented iris templates are used solely to
                verify voter identity prior to ballot issuance.
              </p>
            </div>
            <div>
              <p className="font-bold text-dark-olive">Protection & Deletion</p>
              <p className="mt-1">
                Templates are encrypted at rest. Raw images are not retained.
                Withdrawing consent deletes stored templates.
              </p>
            </div>
            <div>
              <p className="font-bold text-dark-olive">Camera or image upload</p>
              <p className="mt-1">
                Use a well-lit camera or select a JPEG or PNG. Confirming enrollment sends the image for processing.
              </p>
            </div>
            <div>
              <p className="font-bold text-dark-olive">Known Limitations</p>
              <p className="mt-1">
                Ordinary webcams may fail iris quality validation; biometric
                models are never simulated if unavailable.
              </p>
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-sm">
            <input
              checked={consentChecked}
              className="mt-1 h-4 w-4 accent-terracotta-deep"
              onChange={(e) => setConsentChecked(e.target.checked)}
              type="checkbox"
            />
            <span>
              I have read and give explicit informed consent for biometric template enrollment under Policy v2026.1.
            </span>
          </label>

          <Button
            disabled={!consentChecked}
            isLoading={isSubmitting}
            onClick={() => void handleRecordConsent()}
            variant="primary"
          >
            Record Consent &amp; Continue
          </Button>
        </Card>
      )}

      {step >= 2 && step <= 4 && (
        <Card className="space-y-5" variant="default">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {step === 3 && <ScanFace aria-hidden="true" className="h-6 w-6 text-terracotta-deep" />}
              {step === 4 && <Eye aria-hidden="true" className="h-6 w-6 text-terracotta-deep" />}
              <h2 className="font-heading text-xl font-bold">
                {step === 2 ? t("biometrics.cameraSetup") : `${modalityLabel} Enrollment`}
              </h2>
            </div>
            {step !== 2 && outcome && (
              <StatusBadge variant={outcome.enrolled ? "success" : "error"}>
                {outcome.enrolled ? `${modalityLabel} Enrolled` : "Rejected / Unavailable"}
              </StatusBadge>
            )}
          </div>
          {step === 2 && (
            <p className="text-sm text-dark-olive/75">
              Test your camera here, or continue to the face step to upload an image without camera access.
            </p>
          )}
          {step === 4 && (
            <p className="text-sm text-dark-olive/75">
              Use an approved infrared iris camera or an image from that device. Center your right eye in the guide.
            </p>
          )}
          <WebcamPreview
            key={step}
            captureLabel={`Capture & Enroll ${modalityLabel}`}
            isProcessing={isSubmitting}
            onCapture={step === 2 ? undefined : (image) => capture(modality, image)}
            overlay={modality}
          />
          {step !== 2 && outcome && (
            <p className="text-xs text-dark-olive/80">
              {outcome.detail}
              {outcome.qualityScore !== undefined && ` (Quality: ${outcome.qualityScore.toFixed(2)})`}
            </p>
          )}
          <div className="flex flex-wrap justify-between gap-3">
            <Button disabled={isSubmitting} onClick={() => goToStep(step === 2 ? 1 : step === 3 ? 2 : 3)} variant="outline">
              Back
            </Button>
            <Button
              disabled={
                isSubmitting ||
                (step === 3 && !faceOutcome?.enrolled) ||
                (step === 4 && !irisOutcome?.enrolled)
              }
              onClick={() => goToStep(step === 2 ? 3 : step === 3 ? 4 : 5)}
              variant="primary"
            >
              {step === 2
                ? "Continue to Face Enrollment"
                : step === 3
                  ? "Continue to Iris Enrollment"
                  : "View Enrollment Outcome"}
            </Button>
          </div>
        </Card>
      )}

      {step === 5 && (
        <Card className="space-y-5" variant="default">
          <h2 className="font-heading text-2xl font-bold">
            Enrollment Outcome Summary
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-soft-border p-4">
              <p className="text-xs font-bold uppercase text-dark-olive/60">Face Template</p>
              <div className="mt-2">
                <StatusBadge variant={faceOutcome?.enrolled ? "success" : "warning"}>
                  {faceOutcome?.enrolled ? "Enrolled" : "Not Enrolled"}
                </StatusBadge>
              </div>
              <p className="mt-2 text-xs text-dark-olive/75">
                {faceOutcome?.detail ?? "No face enrollment attempted."}
              </p>
            </div>
            <div className="rounded-2xl border border-soft-border p-4">
              <p className="text-xs font-bold uppercase text-dark-olive/60">Iris Template</p>
              <div className="mt-2">
                <StatusBadge variant={irisOutcome?.enrolled ? "success" : "warning"}>
                  {irisOutcome?.enrolled ? "Enrolled" : "Not Enrolled"}
                </StatusBadge>
              </div>
              <p className="mt-2 text-xs text-dark-olive/75">
                {irisOutcome?.detail ?? "No iris enrollment attempted."}
              </p>
            </div>
          </div>
          <Button onClick={() => goToStep(2)} variant="outline">
            Re-run Camera Capture
          </Button>
          <Button
            disabled={!faceOutcome?.enrolled || !irisOutcome?.enrolled}
            onClick={() => navigate("/citizen", { replace: true })}
            variant="primary"
          >
            Continue to Voter Portal
          </Button>
        </Card>
      )}
    </div>
  );
}
