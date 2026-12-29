import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { WebcamPreview } from "../src/components/webcam/WebcamPreview";
import { BiometricVerificationPage } from "../src/pages/voter/BiometricVerificationPage";
import { verificationApi } from "../src/services/api";
import { createDemoProfile, DEMO_ROLES } from "../src/services/demoAuth";
import { useAuthStore } from "../src/stores/authStore";
import type { VerificationSession } from "../src/types";

const citizen = createDemoProfile(DEMO_ROLES[0]);
const session: VerificationSession = {
  sessionId: "owned", electionId: "practice-1", expiresAt: new Date(Date.now() + 60_000).toISOString(),
  faceStatus: "pending", irisStatus: "pending", livenessStatus: "pending", overallStatus: "in_progress",
};

function showVerification() {
  return render(
    <MemoryRouter initialEntries={["/citizen/verify/practice-1"]}>
      <Routes>
        <Route path="/citizen/verify/:electionId" element={<BiometricVerificationPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function camera(getUserMedia = vi.fn()) {
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
  return getUserMedia;
}

function imageSupport() {
  const revoke = vi.fn();
  vi.stubGlobal("URL", { createObjectURL: () => "blob:local", revokeObjectURL: revoke });
  Object.defineProperty(HTMLImageElement.prototype, "decode", { configurable: true, value: async () => {} });
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(400);
  vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockReturnValue(400);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/jpeg;base64,TEST_INPUT_ONLY");
  return revoke;
}

function choose(file: File) {
  fireEvent.change(screen.getByLabelText("Select a JPEG or PNG image"), { target: { files: [file] } });
}

const sample = () => new File(["test input"], "sample.jpg", { type: "image/jpeg" });
const button = (name: string) => screen.getByRole("button", { name });

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "mediaDevices");
  Reflect.deleteProperty(HTMLImageElement.prototype, "decode");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  useAuthStore.getState().clearAuth();
});

it("keeps practice images local, requires consent and clears previews on change or withdrawal", async () => {
  const start = vi.spyOn(verificationApi, "startSession");
  const getUserMedia = camera();
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  useAuthStore.getState().setDemoUser(citizen);
  showVerification();
  expect(screen.queryByText("Use camera")).toBeNull();
  expect(screen.queryByText("Upload image")).toBeNull();
  fireEvent.click(screen.getByRole("checkbox"));
  const revoke = imageSupport();
  choose(sample());
  expect(await screen.findByAltText("Face image preview")).toBeVisible();
  expect(revoke).toHaveBeenCalledWith("blob:local");
  fireEvent.click(button("Iris"));
  expect(screen.queryByRole("img")).toBeNull();
  choose(sample());
  await screen.findByAltText("Iris image preview");
  fireEvent.click(button("Finish Iris Practice"));
  expect(screen.getByRole("status")).toHaveTextContent("No verification was performed");
  choose(sample());
  await screen.findByAltText("Iris image preview");
  fireEvent.click(screen.getByRole("checkbox"));
  expect(screen.queryByRole("img")).toBeNull();
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(start).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

it("keeps upload available after camera denial and rejects unsupported or oversized files", async () => {
  const getUserMedia = camera(vi.fn().mockRejectedValue(new Error("Permission denied")));
  const capture = vi.fn();
  render(<WebcamPreview onCapture={capture} overlay="face" />);
  expect(getUserMedia).not.toHaveBeenCalled();
  fireEvent.click(button("Use camera"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Permission denied");
  expect(button("Upload image")).toBeEnabled();
  choose(new File(["bad"], "bad.svg", { type: "image/svg+xml" }));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("JPEG or PNG"));
  choose(new File([new Uint8Array(5 * 1024 * 1024 + 1)], "large.png", { type: "image/png" }));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("5 MB"));
  expect(capture).not.toHaveBeenCalled();
});

it("stops camera tracks on cancellation, including a late permission response", async () => {
  const stop = vi.fn();
  let release!: (stream: unknown) => void;
  const permission = new Promise((resolve) => { release = resolve; });
  const getUserMedia = camera(vi.fn().mockReturnValue(permission));
  const view = render(<WebcamPreview onCapture={vi.fn()} />);
  fireEvent.click(button("Use camera"));
  expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: false }));
  fireEvent.click(button("Cancel camera"));
  await act(async () => release({ getTracks: () => [{ stop }] }));
  expect(stop).toHaveBeenCalledOnce();
  fireEvent.click(button("Use camera"));
  await screen.findByRole("button", { name: "Stop camera" });
  view.unmount();
  expect(stop).toHaveBeenCalledTimes(2);
});

it("does not offer file input for a live challenge", () => {
  render(<WebcamPreview onSequence={vi.fn()} overlay="face" />);
  expect(button("Use camera")).toBeEnabled();
  expect(document.querySelector('input[type="file"]')).toBeNull();
  expect(screen.queryByText("Upload image")).toBeNull();
});

it("redirects citizens without consent to enrollment before creating a session", () => {
  const start = vi.spyOn(verificationApi, "startSession");
  useAuthStore.getState().setUser(citizen);
  showVerification();
  expect(screen.getByRole("link", { name: /Review consent/ })).toHaveAttribute("href", "/citizen/enrollment");
  expect(start).not.toHaveBeenCalled();
});

it("submits a file only after review and keeps the face step on a server rejection", async () => {
  useAuthStore.getState().setUser({ ...citizen, consentGranted: true });
  vi.spyOn(verificationApi, "startSession").mockResolvedValue(session);
  const submit = vi.spyOn(verificationApi, "submitFace").mockResolvedValue({
    passed: false, status: "failed", detail: "Image is blurry", session,
  });
  showVerification();
  await screen.findByText("Upload image");
  imageSupport();
  choose(sample());
  await screen.findByAltText("Face image preview");
  fireEvent.click(button("Remove image"));
  expect(submit).not.toHaveBeenCalled();
  choose(sample());
  await screen.findByAltText("Face image preview");
  expect(submit).not.toHaveBeenCalled();
  fireEvent.click(button("Verify Face"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Image is blurry");
  expect(submit).toHaveBeenCalledWith("owned", "data:image/jpeg;base64,TEST_INPUT_ONLY");
  expect(screen.queryByRole("img")).toBeNull();
  expect(button("Use camera")).toBeEnabled();
});
