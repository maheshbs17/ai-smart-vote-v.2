import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, RefreshCw, Upload, VideoOff, X } from "lucide-react";
import { Button } from "../ui/Button";
import { Select } from "../ui/Select";
import { encodeFrame, readImageFile } from "./imageInput";

export interface WebcamPreviewProps {
  overlay?: "face" | "iris" | "none";
  onCapture?: (imageBase64: string) => void;
  onSequence?: (frames: string[]) => void;
  captureLabel?: string;
  isProcessing?: boolean;
}

export function WebcamPreview({
  overlay = "none",
  onCapture,
  onSequence,
  captureLabel = "Capture frame",
  isProcessing = false,
}: WebcamPreviewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [recording, setRecording] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraRequest = useRef(0);

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [cameraState, setCameraState] = useState<
    "idle" | "requesting" | "active" | "denied" | "unavailable"
  >("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasFrame, setHasFrame] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (deviceId?: string) => {
      const request = ++cameraRequest.current;
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraState("unavailable");
        setErrorMessage("Camera access requires HTTPS or localhost and a supported browser.");
        return;
      }

      stopStream();
      setHasFrame(false);
      setCameraState("requesting");
      setErrorMessage(null);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });

        if (request !== cameraRequest.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraState("active");

        if (navigator.mediaDevices.enumerateDevices) {
          const all = await navigator.mediaDevices.enumerateDevices().catch(() => []);
          if (request !== cameraRequest.current) return;
          const cams = all.filter((d) => d.kind === "videoinput");
          setDevices(cams);
          setSelectedDeviceId(stream.getVideoTracks()[0]?.getSettings().deviceId ?? deviceId ?? "");
        }
      } catch (err) {
        if (request !== cameraRequest.current) return;
        stopStream();
        setCameraState("denied");
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Camera permission was denied or no camera device is available.",
        );
      }
    },
    [stopStream],
  );

  useEffect(() => {
    return () => {
      cameraRequest.current++;
      stopStream();
    };
  }, [stopStream]);

  function closeCamera() {
    cameraRequest.current++;
    stopStream();
    setHasFrame(false);
    setRecording(false);
    setCameraState("idle");
    setErrorMessage(null);
  }

  async function chooseFile(file: File) {
    closeCamera();
    const request = cameraRequest.current;
    setReading(true);
    try {
      const image = await readImageFile(file);
      if (request === cameraRequest.current) setPreview(image);
    } catch (err) {
      if (request === cameraRequest.current) {
        setErrorMessage(err instanceof Error ? err.message : "Unable to open this image.");
      }
    } finally {
      if (request === cameraRequest.current) setReading(false);
    }
  }

  async function capture() {
    const video = videoRef.current;
    if (!video || !hasFrame || isProcessing || recording) return;
    const request = cameraRequest.current;
    setErrorMessage(null);
    try {
      if (onSequence) {
        setRecording(true);
        const frames: string[] = [];
        let lastTime = -1;
        for (let i = 0; i < 12; i++) {
          if (i) await new Promise((resolve) => window.setTimeout(resolve, 150));
          if (request !== cameraRequest.current) return;
          if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.currentTime <= lastTime) {
            throw new Error("Camera feed stopped. Restart the camera to try again.");
          }
          lastTime = video.currentTime;
          frames.push(encodeFrame(video, true));
        }
        closeCamera();
        onSequence(frames);
      } else if (onCapture) {
        if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
        const image = encodeFrame(video);
        closeCamera();
        setPreview(image);
      }
    } catch (err) {
      setRecording(false);
      setErrorMessage(err instanceof Error ? err.message : "Unable to capture the image.");
    }
  }

  const canUpload = Boolean(onCapture && !onSequence);
  const active = cameraState === "active";
  const requesting = cameraState === "requesting";
  const unavailable = cameraState === "denied" || cameraState === "unavailable";

  return (
    <div className="space-y-4">
      {preview && onCapture ? (
        <>
          <img alt={`${overlay === "iris" ? "Iris" : "Face"} image preview`} src={preview}
            className="max-h-80 w-full rounded-2xl bg-dark-olive object-contain" />
          <div className="flex flex-wrap gap-3">
            <Button type="button" isLoading={isProcessing} onClick={() => {
              setPreview(null);
              onCapture(preview);
            }}>{captureLabel}</Button>
            <Button type="button" variant="outline" onClick={() => setPreview(null)}>
              <X aria-hidden="true" className="h-4 w-4" /> Remove image
            </Button>
          </div>
        </>
      ) : (
        <>
          {active && devices.length > 1 && (
            <Select
              label="Camera device"
              disabled={recording || isProcessing}
              onChange={(e) => {
                setSelectedDeviceId(e.target.value);
                void startCamera(e.target.value);
              }}
              options={devices.map((device, i) => ({
                value: device.deviceId,
                label: device.label || `Camera ${i + 1}`,
              }))}
              value={selectedDeviceId}
            />
          )}
          <div className={active ? "relative aspect-video w-full overflow-hidden rounded-2xl bg-dark-olive" : "hidden"}>
            <video
              ref={videoRef}
              aria-label="Live camera preview"
              autoPlay muted playsInline
              className="h-full w-full -scale-x-100 object-contain"
              onCanPlay={() => setHasFrame(true)}
              onLoadedData={() => setHasFrame(true)}
            />
            {active && overlay !== "none" && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className={overlay === "face"
                  ? "aspect-[4/5] h-[84%] rounded-[50%] border-2 border-dashed border-ivory/90 shadow-[0_0_0_9999px_rgba(48,56,42,0.35)]"
                  : "aspect-square h-[48%] rounded-full border-2 border-terracotta bg-white/5"} />
              </div>
            )}
          </div>
          {requesting && <p className="text-sm" role="status">Waiting for camera access…</p>}
          {recording && <p className="text-sm" role="status">Recording the live challenge…</p>}
          {isProcessing && <p className="text-sm" role="status">Processing your submission…</p>}
          {errorMessage && (
            <div role="alert" className="rounded-xl bg-terracotta-soft p-4 text-sm text-dark-olive">
              {unavailable && <p className="mb-1 flex items-center gap-2 font-bold">
                <VideoOff aria-hidden="true" className="h-4 w-4" /> Camera unavailable
              </p>}
              <p>{errorMessage}</p>
              {unavailable && <p>Check the camera permission in your browser’s site settings and try again.</p>}
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            {!active && !requesting && (
              <Button type="button" disabled={reading || isProcessing} onClick={() => void startCamera(selectedDeviceId || undefined)}>
                {unavailable ? <RefreshCw aria-hidden="true" className="h-4 w-4" /> : <Camera aria-hidden="true" className="h-4 w-4" />}
                {unavailable ? "Retry Camera" : "Use camera"}
              </Button>
            )}
            {active && (onCapture || onSequence) && (
              <Button type="button" disabled={!hasFrame || isProcessing || recording} onClick={() => void capture()}>
                <Camera aria-hidden="true" className="h-4 w-4" />
                {onSequence ? captureLabel : "Capture photo"}
              </Button>
            )}
            {(active || requesting) && (
              <Button type="button" variant="outline" onClick={closeCamera}>
                {requesting ? "Cancel camera" : "Stop camera"}
              </Button>
            )}
            {canUpload && (
              <>
                <input type="file" hidden ref={fileRef} accept="image/jpeg,image/png"
                  aria-label="Select a JPEG or PNG image"
                  disabled={isProcessing || reading}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void chooseFile(file);
                  }}
                />
                <Button type="button" variant="outline" isLoading={reading} disabled={isProcessing}
                  onClick={() => fileRef.current?.click()}>
                  <Upload aria-hidden="true" className="h-4 w-4" /> Upload image
                </Button>
              </>
            )}
          </div>
          {canUpload && (
            <p className="text-xs leading-relaxed text-dark-olive/75">
              JPEG or PNG, up to 5 MB. Use an image at least 160 × 160 pixels and up to 8.3 megapixels.
              You can review it before continuing.
            </p>
          )}
        </>
      )}
    </div>
  );
}
