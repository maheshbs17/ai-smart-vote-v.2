const MAX_BYTES = 5 * 1024 * 1024;
const MAX_PIXELS = 8_294_400;

export function encodeFrame(source: HTMLVideoElement | HTMLImageElement, sequence = false) {
  const width = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const height = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (width < 160 || height < 160) throw new Error("Use an image at least 160 × 160 pixels.");
  if (width * height > MAX_PIXELS) throw new Error("Use an image no larger than 8.3 megapixels.");
  const scale = sequence ? Math.min(1, 640 / Math.max(width, height)) : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to read the image in this browser.");
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  // Re-encode the visible pixels so file metadata isn't sent with a submission.
  const image = canvas.toDataURL("image/jpeg", sequence ? 0.8 : 0.95);
  if (!image.startsWith("data:image/jpeg;base64,")) throw new Error("Unable to prepare this image.");
  if (image.length > 23 + 4 * Math.ceil(MAX_BYTES / 3)) {
    throw new Error("The prepared image exceeds 5 MB. Choose a smaller image.");
  }
  return image;
}

export async function readImageFile(file: File) {
  if (!["image/jpeg", "image/png"].includes(file.type)) throw new Error("Choose a JPEG or PNG image.");
  if (!file.size || file.size > MAX_BYTES) throw new Error("Choose a non-empty image up to 5 MB.");
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error("This image could not be opened. Choose a different JPEG or PNG.");
    }
    return encodeFrame(image);
  } finally {
    URL.revokeObjectURL(url);
  }
}
