import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Pencil } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { StatusBadge } from "../../components/ui/Badge";
import { Input } from "../../components/ui/Input";
import { ApiError, authApi } from "../../services/api";
import { useAuthStore } from "../../stores/authStore";
import { useUiStore } from "../../stores/uiStore";
import { isValidIndianMobile, toIndiaE164 } from "../../utils/authValidation";

export function VoterProfilePage() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const addToast = useUiStore((s) => s.addToast);
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const canEdit = user?.role === "citizen" || user?.role === "voter";

  const startEditing = () => {
    if (!user) return;
    setFullName(user.fullName);
    setMobile(user.mobile?.replace(/^\+91/, "") ?? "");
    setError(null);
    setEditing(true);
  };

  const cancelEditing = () => {
    setEditing(false);
    setError(null);
  };

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;

    const normalizedName = fullName.trim();
    const normalizedMobile = mobile.trim();
    if (normalizedName.length < 2) {
      setError(t("profile.invalidName"));
      return;
    }
    if (normalizedMobile && !isValidIndianMobile(normalizedMobile)) {
      setError(t("profile.invalidMobile"));
      return;
    }

    const nameChanged = normalizedName !== user.fullName;
    const mobileValue = normalizedMobile ? toIndiaE164(normalizedMobile) : null;
    setError(null);
    setSaving(true);
    try {
      setUser(await authApi.updateMyProfile({
        fullName: normalizedName,
        mobile: mobileValue,
      }));
      setEditing(false);
      addToast({
        title: t("profile.saved"),
        description: nameChanged
          ? t("profile.nameReverification")
          : t("profile.savedDescription"),
        variant: "success",
      });
    } catch (requestError) {
      setError(
        requestError instanceof ApiError && requestError.code === "PROFILE_UPDATE_CONFLICT"
          ? t("profile.mobileConflict")
          : t("profile.updateFailed"),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-3xl font-semibold text-dark-olive">
          {t("profile.title")}
        </h1>
        {canEdit && !editing && (
          <Button onClick={startEditing} type="button" variant="outline">
            <Pencil aria-hidden="true" className="h-4 w-4" />
            {t("profile.edit")}
          </Button>
        )}
      </div>

      {editing && (
        <Card className="p-6" variant="default">
          <form className="space-y-5" noValidate onSubmit={(event) => void saveProfile(event)}>
            <Input
              autoComplete="name"
              label={t("profile.fullName")}
              maxLength={150}
              onChange={(event) => setFullName(event.target.value)}
              required
              value={fullName}
            />
            <Input
              autoComplete="tel-national"
              inputMode="numeric"
              label={t("profile.mobile")}
              maxLength={10}
              hint={t("profile.mobileHint")}
              onChange={(event) => setMobile(event.target.value)}
              placeholder="9876543210"
              type="tel"
              value={mobile}
            />
            <p className="text-sm leading-relaxed text-dark-olive/70" role="note">
              {t("profile.nameChangeNotice")}
            </p>
            {error && <p className="text-sm font-medium text-terracotta-deep" role="alert">{error}</p>}
            <div className="flex flex-wrap justify-end gap-3">
              <Button disabled={saving} onClick={cancelEditing} type="button" variant="outline">
                {t("profile.cancel")}
              </Button>
              <Button isLoading={saving} type="submit">
                {t("profile.save")}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="grid gap-6 sm:grid-cols-2" variant="default">
        {!editing && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-dark-olive/60">
              {t("profile.fullName")}
            </p>
            <p className="mt-1 font-heading text-base font-bold">{user?.fullName}</p>
          </div>
        )}
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-dark-olive/60">
            {t("profile.institutionalEmail")}
          </p>
          <p className="mt-1 text-sm">{user?.email}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-dark-olive/60">
            {t("auth.dateOfBirth")}
          </p>
          <p className="mt-1 text-sm">{user?.dateOfBirth ?? "—"}</p>
        </div>
        {!editing && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-dark-olive/60">
              {t("profile.mobile")}
            </p>
            <p className="mt-1 text-sm">{user?.mobile ?? "—"}</p>
          </div>
        )}
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-dark-olive/60">
            {t("profile.voterId")}
          </p>
          <p className="mt-1 text-sm font-mono">{user?.voterId ?? "—"}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-dark-olive/60">
            {t("profile.constituency")}
          </p>
          <p className="mt-1 text-sm">{user?.constituency ?? "—"}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-dark-olive/60">
            {t("profile.enrollmentStatus")}
          </p>
          <div className="mt-2 flex gap-2">
            <StatusBadge variant={user?.faceEnrolled ? "success" : "neutral"}>
              {t("profile.face")}: {user?.faceEnrolled ? t("profile.enrolled") : t("profile.notEnrolled")}
            </StatusBadge>
            <StatusBadge variant={user?.irisEnrolled ? "success" : "neutral"}>
              {t("profile.iris")}: {user?.irisEnrolled ? t("profile.enrolled") : t("profile.notEnrolled")}
            </StatusBadge>
          </div>
        </div>
      </Card>
    </div>
  );
}
