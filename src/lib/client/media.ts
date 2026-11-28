import type { MediaKind } from "../types";

export const kindOf = (mime: string): MediaKind | null =>
  mime.startsWith("image/") ? "photo" : mime.startsWith("video/") ? "video" : mime.startsWith("audio/") ? "audio" : null;

const THUMB = 480;

function drawToJpeg(src: CanvasImageSource, w: number, h: number): Promise<Blob> {
  const scale = Math.min(1, THUMB / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  canvas.getContext("2d")!.drawImage(src, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("thumbnail failed"))), "image/jpeg", 0.8),
  );
}

export interface MediaInfo {
  thumb?: Blob;
  width?: number;
  height?: number;
  duration?: number;
}

/** Small preview image + dimensions/duration, made on the phone before upload. */
export async function inspectMedia(file: Blob, kind: MediaKind): Promise<MediaInfo> {
  const url = URL.createObjectURL(file);
  try {
    if (kind === "photo") {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
      if (!bmp) return {};
      const thumb = await drawToJpeg(bmp, bmp.width, bmp.height);
      return { thumb, width: bmp.width, height: bmp.height };
    }
    const el = document.createElement(kind === "video" ? "video" : "audio") as HTMLVideoElement;
    el.muted = true;
    el.preload = "metadata";
    el.src = url;
    await new Promise<void>((res, rej) => {
      el.onloadedmetadata = () => res();
      el.onerror = () => rej(new Error("cannot read media"));
      setTimeout(() => res(), 8000);
    });
    const duration = Number.isFinite(el.duration) ? Math.round(el.duration) : undefined;
    if (kind === "audio") return { duration };
    // grab a frame a little way in
    el.currentTime = Math.min(1, (el.duration || 2) / 4);
    await new Promise<void>((res) => {
      el.onseeked = () => res();
      setTimeout(() => res(), 5000);
    });
    const thumb = el.videoWidth ? await drawToJpeg(el, el.videoWidth, el.videoHeight).catch(() => undefined) : undefined;
    return { thumb, width: el.videoWidth || undefined, height: el.videoHeight || undefined, duration };
  } catch {
    return {};
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function formatDuration(s?: number) {
  if (s == null) return "";
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
