"use client";
import { localStamp, monthOf } from "../entries";
import type { Entry, MediaKind, MediaRef, Place } from "../types";
import { db, type LocalEntry } from "./db";
import { reverseGeocode } from "./location";
import { inspectMedia } from "./media";
import { SignedOutError, uploadBlob } from "./upload";

export interface SyncStatus {
  syncing: boolean;
  pending: number;
  lastSync?: number;
  error?: string;
  signedOut?: boolean;
  /** media id → upload progress 0..1 */
  progress: Record<string, number>;
}

let status: SyncStatus = { syncing: false, pending: 0, progress: {} };
const listeners = new Set<() => void>();
let version = 0;

function emit() {
  version++;
  listeners.forEach((l) => l());
}
export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
export const getVersion = () => version;
export const getStatus = () => status;
function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  emit();
}

export async function allEntries(): Promise<LocalEntry[]> {
  return (await db()).getAll("entries");
}

// ---------- local blob URLs for media that is not uploaded yet ----------
const urlCache = new Map<string, string>();
export async function localUrl(key: string): Promise<string | null> {
  if (urlCache.has(key)) return urlCache.get(key)!;
  const blob = await (await db()).get("blobs", key);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urlCache.set(key, url);
  return url;
}

// ---------- writing ----------
export interface NewAttachment {
  file: Blob;
  kind: MediaKind;
  name: string;
}

export async function createEntry(text: string, location: Place | null, attachments: NewAttachment[], when = new Date()) {
  const d = await db();
  const media: MediaRef[] = [];
  for (const a of attachments) {
    const id = crypto.randomUUID();
    const info = await inspectMedia(a.file, a.kind);
    await d.put("blobs", a.file, id);
    if (info.thumb) await d.put("blobs", info.thumb, `${id}:thumb`);
    media.push({
      id,
      kind: a.kind,
      mime: a.file.type || "application/octet-stream",
      name: a.name,
      size: a.file.size,
      width: info.width,
      height: info.height,
      duration: info.duration,
    });
  }
  const nowIso = when.toISOString();
  const entry: LocalEntry = {
    id: crypto.randomUUID(),
    createdAt: nowIso,
    updatedAt: nowIso,
    ...localStamp(when),
    text: text.trim(),
    location: location && (location.label || location.lat != null) ? location : null,
    media,
    source: "app",
    sync: "pending",
  };
  await d.put("entries", entry);
  await refreshPending();
  void syncNow();
  return entry;
}

export async function updateEntry(id: string, patch: Partial<Pick<Entry, "text" | "location" | "time">>) {
  const d = await db();
  const e = await d.get("entries", id);
  if (!e) return;
  await d.put("entries", { ...e, ...patch, updatedAt: new Date().toISOString(), sync: e.sync === "deleting" ? "deleting" : "pending" });
  await refreshPending();
  void syncNow();
}

export async function deleteEntry(id: string) {
  const d = await db();
  const e = await d.get("entries", id);
  if (!e) return;
  await d.put("entries", { ...e, sync: "deleting" });
  await refreshPending();
  void syncNow();
}

async function refreshPending() {
  const all = await allEntries();
  setStatus({ pending: all.filter((e) => e.sync !== "synced").length });
}

// ---------- syncing with Google (through the app server) ----------
let running: Promise<void> | null = null;

export function syncNow(): Promise<void> {
  if (running) return running;
  running = (async () => {
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      setStatus({ syncing: true, error: undefined });
      await pushPending();
      await pull();
      setStatus({ lastSync: Date.now(), signedOut: false });
    } catch (err) {
      if (err instanceof SignedOutError) setStatus({ signedOut: true });
      else setStatus({ error: err instanceof Error ? err.message : String(err) });
    } finally {
      await refreshPending();
      setStatus({ syncing: false });
      running = null;
    }
  })();
  return running;
}

async function api(path: string, init?: RequestInit) {
  const res = await fetch(path, init);
  if (res.status === 401) throw new SignedOutError("signed out");
  if (!res.ok) {
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(j.error || `Request failed (${res.status})`);
  }
  return res;
}

function toServer(e: LocalEntry): Entry {
  const { sync: _s, error: _e, ...rest } = e;
  return rest;
}

async function pushPending() {
  const d = await db();
  const pending = (await allEntries())
    .filter((e) => e.sync !== "synced")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  for (let entry of pending) {
    if (entry.sync === "deleting") {
      await api(`/api/entries/${entry.id}?month=${monthOf(entry)}`, { method: "DELETE" });
      await d.delete("entries", entry.id);
      for (const m of entry.media) {
        await d.delete("blobs", m.id);
        await d.delete("blobs", `${m.id}:thumb`);
      }
      continue;
    }

    for (const m of entry.media) {
      if (!m.thumbId) {
        const thumb = await d.get("blobs", `${m.id}:thumb`);
        if (thumb) {
          const up = await uploadBlob(thumb, "thumb", `${m.id}.jpg`);
          m.thumbId = up.remoteId;
          entry = { ...entry };
          await d.put("entries", entry);
        }
      }
      if (!m.remoteId) {
        const blob = await d.get("blobs", m.id);
        if (!blob) throw new Error(`A file for an entry from ${entry.date} is missing on this phone.`);
        const up = await uploadBlob(blob, m.kind, m.name, (p) =>
          setStatus({ progress: { ...status.progress, [m.id]: p } }),
        );
        m.store = up.store;
        m.remoteId = up.remoteId;
        await d.put("entries", { ...entry });
        const { [m.id]: _done, ...rest } = status.progress;
        setStatus({ progress: rest });
      }
    }

    if (entry.location && !entry.location.label && entry.location.lat != null && entry.location.lng != null) {
      const label = await reverseGeocode(entry.location.lat, entry.location.lng);
      if (label) entry = { ...entry, location: { ...entry.location, label } };
    }

    await api(`/api/entries/${entry.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(toServer(entry)),
    });
    // only mark synced if it wasn't edited again meanwhile
    const latest = await d.get("entries", entry.id);
    if (latest && latest.updatedAt === entry.updatedAt && latest.sync === "pending") {
      await d.put("entries", { ...entry, sync: "synced" });
    } else if (latest) {
      // keep newer local edits but remember the uploaded media ids
      await d.put("entries", { ...latest, media: entry.media });
    }
    // originals are now safe in Google; free the phone's space (thumbnails stay cached by the browser)
    for (const m of entry.media) await d.delete("blobs", m.id);
    emit();
  }
}

async function pull() {
  const res = await api("/api/entries");
  const { entries } = (await res.json()) as { entries: Entry[] };
  const d = await db();
  const tx = d.transaction("entries", "readwrite");
  const local = new Map((await tx.store.getAll()).map((e) => [e.id, e]));
  const remoteIds = new Set<string>();
  for (const r of entries) {
    remoteIds.add(r.id);
    const l = local.get(r.id);
    if (!l || l.sync === "synced") await tx.store.put({ ...r, sync: "synced" });
  }
  // removed elsewhere (e.g. on another device)
  for (const l of local.values()) if (l.sync === "synced" && !remoteIds.has(l.id)) await tx.store.delete(l.id);
  await tx.done;
  emit();
}
