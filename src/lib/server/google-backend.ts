import { emptyMonth, monthOf, removeEntry, upsertEntry } from "../entries";
import type { Entry, MonthFile } from "../types";
import type { Backend, UploadStart } from "./backend";
import { seal, unseal } from "./seal";
import { getAccessToken } from "./session";

const DRIVE = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const PHOTOS = "https://photoslibrary.googleapis.com/v1";
const ALBUM_TITLE = "DearDiary";

export class GoogleError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function gfetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (!res.ok && res.status !== 308) {
    const text = await res.text().catch(() => "");
    throw new GoogleError(`Google API ${res.status} for ${new URL(url).pathname}: ${text.slice(0, 300)}`, res.status);
  }
  return res;
}

const gjson = async <T>(url: string, init?: RequestInit) => (await gfetch(url, init)).json() as Promise<T>;

// ---------- Drive folders (drive.file scope: the app only sees files it created) ----------

type Folder = "root" | "entries" | "audio" | "thumbs";
const folderCache = new Map<string, string>(); // key: `${token-owner}:${folder}` is overkill for one user

async function findFile(q: string): Promise<{ id: string; name: string } | null> {
  const url = `${DRIVE}/files?${new URLSearchParams({ q: `${q} and trashed=false`, fields: "files(id,name)", pageSize: "10", spaces: "drive" })}`;
  const { files } = await gjson<{ files: { id: string; name: string }[] }>(url);
  return files[0] ?? null;
}

async function createFolder(name: string, role: Folder, parent?: string): Promise<string> {
  const { id } = await gjson<{ id: string }>(`${DRIVE}/files?fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name,
      mimeType: "application/vnd.google-apps.folder",
      appProperties: { dd: role },
      ...(parent ? { parents: [parent] } : {}),
    }),
  });
  return id;
}

async function folder(role: Folder): Promise<string> {
  const cached = folderCache.get(role);
  if (cached) return cached;
  const root = role === "root" ? null : await folder("root");
  const q = `appProperties has { key='dd' and value='${role}' } and mimeType='application/vnd.google-apps.folder'`;
  const found = await findFile(q);
  const id = found?.id ?? (await createFolder(role === "root" ? "DearDiary" : role, role, root ?? undefined));
  folderCache.set(role, id);
  return id;
}

// ---------- Entries: one JSON file per month in DearDiary/entries ----------

async function findMonthFile(month: string) {
  const parent = await folder("entries");
  return findFile(`'${parent}' in parents and appProperties has { key='month' and value='${month}' }`);
}

async function readJson<T>(fileId: string): Promise<T> {
  return gjson<T>(`${DRIVE}/files/${fileId}?alt=media`);
}

async function writeMonth(file: MonthFile, existingId?: string) {
  const body = JSON.stringify(file, null, 1);
  if (existingId) {
    await gfetch(`${DRIVE_UPLOAD}/${existingId}?uploadType=media`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body,
    });
    return;
  }
  const parent = await folder("entries");
  const boundary = "dd" + crypto.randomUUID();
  const meta = { name: `${file.month}.json`, parents: [parent], mimeType: "application/json", appProperties: { month: file.month } };
  const multipart =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
  await gfetch(`${DRIVE_UPLOAD}?uploadType=multipart`, {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body: multipart,
  });
}

async function listMonthFiles(): Promise<{ id: string; name: string }[]> {
  const parent = await folder("entries");
  const out: { id: string; name: string }[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      q: `'${parent}' in parents and trashed=false and mimeType='application/json'`,
      fields: "nextPageToken,files(id,name)",
      pageSize: "1000",
      ...(pageToken ? { pageToken } : {}),
    });
    const res = await gjson<{ files: { id: string; name: string }[]; nextPageToken?: string }>(`${DRIVE}/files?${params}`);
    out.push(...res.files);
    pageToken = res.nextPageToken;
  } while (pageToken);
  return out;
}

// ---------- Google Photos album ----------

let albumId: string | null = null;

async function getAlbumId(): Promise<string> {
  if (albumId) return albumId;
  // Albums the app created are listable with photoslibrary.readonly.appcreateddata.
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({ pageSize: "50", excludeNonAppCreatedData: "true", ...(pageToken ? { pageToken } : {}) });
    const res = await gjson<{ albums?: { id: string; title: string }[]; nextPageToken?: string }>(`${PHOTOS}/albums?${params}`);
    const hit = res.albums?.find((a) => a.title === ALBUM_TITLE);
    if (hit) return (albumId = hit.id);
    pageToken = res.nextPageToken;
  } while (pageToken);
  const created = await gjson<{ id: string }>(`${PHOTOS}/albums`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ album: { title: ALBUM_TITLE } }),
  });
  return (albumId = created.id);
}

const baseUrlCache = new Map<string, { url: string; exp: number }>();

async function photosBaseUrl(id: string): Promise<string> {
  const hit = baseUrlCache.get(id);
  if (hit && hit.exp > Date.now()) return hit.url;
  const item = await gjson<{ baseUrl: string }>(`${PHOTOS}/mediaItems/${encodeURIComponent(id)}`);
  baseUrlCache.set(id, { url: item.baseUrl, exp: Date.now() + 50 * 60_000 }); // baseUrls live ~60 min
  return item.baseUrl;
}

// ---------- Resumable uploads, proxied in chunks (Vercel caps request bodies at ~4.5 MB) ----------

interface SealedUpload {
  url: string;
  store: "photos" | "drive";
  name: string;
  size: number;
  [k: string]: unknown;
}

const ALLOWED_UPLOAD_HOSTS = new Set(["photoslibrary.googleapis.com", "www.googleapis.com"]);

async function startUpload(req: UploadStart) {
  if (req.kind === "photo" || req.kind === "video") {
    const res = await gfetch(`${PHOTOS}/uploads`, {
      method: "POST",
      headers: {
        "Content-Length": "0",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Content-Type": req.mime,
        "X-Goog-Upload-Raw-Size": String(req.size),
      },
    });
    const url = res.headers.get("X-Goog-Upload-URL");
    if (!url) throw new GoogleError("Photos did not return an upload URL", 502);
    const granularity = Number(res.headers.get("X-Goog-Upload-Chunk-Granularity")) || 262144;
    const sealed: SealedUpload = { url, store: "photos", name: req.name, size: req.size };
    return { token: await seal(sealed, 86400 * 6), granularity };
  }
  const parent = await folder(req.kind === "thumb" ? "thumbs" : "audio");
  const res = await gfetch(`${DRIVE_UPLOAD}?uploadType=resumable&fields=id`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": req.mime,
      "X-Upload-Content-Length": String(req.size),
    },
    body: JSON.stringify({ name: req.name, parents: [parent] }),
  });
  const url = res.headers.get("Location");
  if (!url) throw new GoogleError("Drive did not return an upload URL", 502);
  const sealed: SealedUpload = { url, store: "drive", name: req.name, size: req.size };
  return { token: await seal(sealed, 86400 * 6), granularity: 262144 };
}

async function uploadChunk(token: string, offset: number, chunk: ArrayBuffer, last: boolean) {
  const up = await unseal<SealedUpload>(token);
  if (!up) throw new GoogleError("Upload expired, please retry", 410);
  if (!ALLOWED_UPLOAD_HOSTS.has(new URL(up.url).hostname)) throw new GoogleError("Bad upload target", 400);

  if (up.store === "photos") {
    const res = await gfetch(up.url, {
      method: "POST",
      headers: {
        "X-Goog-Upload-Command": last ? "upload, finalize" : "upload",
        "X-Goog-Upload-Offset": String(offset),
      },
      body: chunk,
    });
    if (!last) return { done: false } as const;
    const uploadToken = await res.text();
    const created = await gjson<{ newMediaItemResults: { status: { message?: string; code?: number }; mediaItem?: { id: string } }[] }>(
      `${PHOTOS}/mediaItems:batchCreate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          albumId: await getAlbumId(),
          newMediaItems: [{ simpleMediaItem: { uploadToken, fileName: up.name } }],
        }),
      },
    );
    const item = created.newMediaItemResults[0]?.mediaItem;
    if (!item) throw new GoogleError(`Photos rejected the file: ${created.newMediaItemResults[0]?.status?.message}`, 502);
    return { done: true, store: "photos", remoteId: item.id } as const;
  }

  const end = offset + chunk.byteLength - 1;
  const res = await gfetch(up.url, {
    method: "PUT",
    headers: { "Content-Range": `bytes ${offset}-${end}/${up.size}` },
    body: chunk,
  });
  if (res.status === 308) return { done: false } as const;
  const file = (await res.json()) as { id: string };
  return { done: true, store: "drive", remoteId: file.id } as const;
}

export const googleBackend: Backend = {
  async listEntries() {
    const files = await listMonthFiles();
    const months = await Promise.all(files.map((f) => readJson<MonthFile>(f.id).catch(() => null)));
    return months.flatMap((m) => m?.entries ?? []);
  },

  async putEntry(entry: Entry) {
    const month = monthOf(entry);
    const existing = await findMonthFile(month);
    const file = existing ? await readJson<MonthFile>(existing.id) : emptyMonth(month);
    await writeMonth(upsertEntry(file, entry), existing?.id);
  },

  async deleteEntry(id, month) {
    const existing = await findMonthFile(month);
    if (!existing) return;
    const file = await readJson<MonthFile>(existing.id);
    await writeMonth(removeEntry(file, id), existing.id);
  },

  startUpload,
  uploadChunk,

  async getMedia(store, id, { variant, width, range }) {
    if (store === "photos") {
      const base = await photosBaseUrl(id);
      const suffix = variant === "video" ? "=dv" : `=w${width ?? 2048}-h${width ?? 2048}`;
      return { redirect: base + suffix };
    }
    const res = await gfetch(`${DRIVE}/files/${encodeURIComponent(id)}?alt=media`, {
      headers: range ? { Range: range } : {},
    });
    const headers: Record<string, string> = {};
    for (const h of ["Content-Type", "Content-Length", "Content-Range", "Accept-Ranges"]) {
      const v = res.headers.get(h);
      if (v) headers[h] = v;
    }
    return { body: res.body, status: res.status, headers };
  },
};
