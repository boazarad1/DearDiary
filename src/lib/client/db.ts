import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Entry } from "../types";

/** An entry as kept on the phone: `pending` until it (and its media) is saved to Google. */
export interface LocalEntry extends Entry {
  sync: "synced" | "pending" | "deleting";
  error?: string;
}

interface DiaryDB extends DBSchema {
  entries: { key: string; value: LocalEntry };
  /** media waiting for upload: key = media id, or `${id}:thumb` */
  blobs: { key: string; value: Blob };
  /** files handed over by Android "Share → DearDiary" */
  shared: { key: number; value: { file: File; at: number }; autoIncrement: true };
}

let dbp: Promise<IDBPDatabase<DiaryDB>> | null = null;

export function db() {
  dbp ??= openDB<DiaryDB>("deardiary", 1, {
    upgrade(d) {
      d.createObjectStore("entries", { keyPath: "id" });
      d.createObjectStore("blobs");
      d.createObjectStore("shared", { autoIncrement: true });
    },
  });
  return dbp;
}

export async function takeSharedFiles(): Promise<File[]> {
  const d = await db();
  const tx = d.transaction("shared", "readwrite");
  const all = await tx.store.getAll();
  await tx.store.clear();
  await tx.done;
  return all.map((x) => x.file);
}
