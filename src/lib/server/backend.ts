import type { Entry, MediaKind, MediaStore } from "../types";
import { isMock } from "./config";

export interface UploadStart {
  kind: MediaKind | "thumb";
  mime: string;
  size: number;
  name: string;
}

export interface UploadSession {
  /** opaque, sealed token the client sends back with each chunk */
  token: string;
  /** chunks must be a multiple of this (except the last one) */
  granularity: number;
}

export type ChunkResult =
  | { done: false }
  | { done: true; store: MediaStore; remoteId: string };

export interface MediaResponse {
  /** either redirect to a short-lived URL... */
  redirect?: string;
  /** ...or stream the bytes */
  body?: ReadableStream<Uint8Array> | null;
  status?: number;
  headers?: Record<string, string>;
}

export interface Backend {
  listEntries(): Promise<Entry[]>;
  putEntry(entry: Entry): Promise<void>;
  deleteEntry(id: string, month: string): Promise<void>;
  startUpload(req: UploadStart): Promise<UploadSession>;
  uploadChunk(token: string, offset: number, chunk: ArrayBuffer, last: boolean): Promise<ChunkResult>;
  getMedia(store: MediaStore, id: string, opts: { variant: "image" | "video" | "raw"; width?: number; range?: string | null }): Promise<MediaResponse>;
}

export async function getBackend(): Promise<Backend> {
  if (isMock()) return (await import("./mock-backend")).mockBackend;
  return (await import("./google-backend")).googleBackend;
}
