// In-memory backend for local development and automated tests (MOCK_BACKEND=1). Never used in production.
import { monthOf } from "../entries";
import type { Entry } from "../types";
import type { Backend } from "./backend";
import { seal, unseal } from "./seal";

interface Store {
  entries: Map<string, Entry>;
  files: Map<string, { mime: string; data: Uint8Array }>;
  uploads: Map<string, { mime: string; parts: Uint8Array[]; store: "photos" | "drive" }>;
}

const g = globalThis as unknown as { __ddMock?: Store };
const db: Store = (g.__ddMock ??= { entries: new Map(), files: new Map(), uploads: new Map() });

export const mockBackend: Backend = {
  async listEntries() {
    return [...db.entries.values()];
  },
  async putEntry(entry) {
    db.entries.set(entry.id, entry);
  },
  async deleteEntry(id, month) {
    const e = db.entries.get(id);
    if (e && monthOf(e) === month) db.entries.delete(id);
  },
  async startUpload(req) {
    const id = crypto.randomUUID();
    const store = req.kind === "photo" || req.kind === "video" ? "photos" : "drive";
    db.uploads.set(id, { mime: req.mime, parts: [], store });
    return { token: await seal({ id }, 86400), granularity: 256 * 1024 };
  },
  async uploadChunk(token, _offset, chunk, last) {
    const t = await unseal<{ id: string }>(token);
    const up = t && db.uploads.get(t.id);
    if (!up) throw new Error("Unknown upload");
    up.parts.push(new Uint8Array(chunk));
    if (!last) return { done: false };
    const total = up.parts.reduce((n, p) => n + p.length, 0);
    const data = new Uint8Array(total);
    let o = 0;
    for (const p of up.parts) { data.set(p, o); o += p.length; }
    const remoteId = crypto.randomUUID();
    db.files.set(remoteId, { mime: up.mime, data });
    db.uploads.delete(t.id);
    return { done: true, store: up.store, remoteId };
  },
  async getMedia(_store, id) {
    const f = db.files.get(id);
    if (!f) return { status: 404 };
    return {
      body: new Blob([f.data as BlobPart]).stream(),
      headers: { "Content-Type": f.mime, "Content-Length": String(f.data.length) },
    };
  },
};
