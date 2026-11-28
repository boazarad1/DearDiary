import type { MediaKind, MediaStore } from "../types";

const MAX_CHUNK = 3.75 * 1024 * 1024; // stays under Vercel's 4.5 MB request limit

export class SignedOutError extends Error {}

async function check(res: Response) {
  if (res.status === 401) throw new SignedOutError("signed out");
  if (!res.ok) {
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(j.error || `Upload failed (${res.status})`);
  }
  return res;
}

/** Upload a blob through the app's server to Google Photos / Drive, in resumable chunks. */
export async function uploadBlob(
  blob: Blob,
  kind: MediaKind | "thumb",
  name: string,
  onProgress?: (fraction: number) => void,
): Promise<{ store: MediaStore; remoteId: string }> {
  const mime = blob.type || (kind === "thumb" ? "image/jpeg" : "application/octet-stream");
  const start = await check(
    await fetch("/api/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, mime, size: blob.size, name }),
    }),
  );
  const { token, granularity } = (await start.json()) as { token: string; granularity: number };
  const chunkSize = Math.max(granularity, Math.floor(MAX_CHUNK / granularity) * granularity);

  for (let offset = 0; offset < blob.size; offset += chunkSize) {
    const last = offset + chunkSize >= blob.size;
    const res = await check(
      await fetch("/api/upload/chunk", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "x-dd-upload": token,
          "x-dd-offset": String(offset),
          "x-dd-last": last ? "1" : "0",
        },
        body: blob.slice(offset, offset + chunkSize),
      }),
    );
    onProgress?.(Math.min(1, (offset + chunkSize) / blob.size));
    const out = (await res.json()) as { done: boolean; store?: MediaStore; remoteId?: string };
    if (out.done) return { store: out.store!, remoteId: out.remoteId! };
  }
  throw new Error("Upload did not complete");
}
