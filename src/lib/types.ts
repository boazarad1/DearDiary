export type MediaKind = "photo" | "video" | "audio";
export type MediaStore = "photos" | "drive";

export interface MediaRef {
  id: string;
  kind: MediaKind;
  mime: string;
  name: string;
  size: number;
  width?: number;
  height?: number;
  /** seconds, for audio/video */
  duration?: number;
  /** where the original lives once uploaded */
  store?: MediaStore;
  remoteId?: string;
  /** Drive file id of the small preview image */
  thumbId?: string;
}

export interface Place {
  label: string;
  lat?: number;
  lng?: number;
}

export interface Entry {
  id: string;
  /** UTC instant the entry was created */
  createdAt: string;
  updatedAt: string;
  /** local calendar date and time where it was written: YYYY-MM-DD and HH:mm */
  date: string;
  time: string;
  text: string;
  location: Place | null;
  media: MediaRef[];
  source: "app" | "doc" | "whatsapp";
}

export interface MonthFile {
  version: 1;
  month: string; // YYYY-MM
  entries: Entry[];
}

export type AiModel = "claude-sonnet-5-5" | "claude-opus-5-5";

export const AI_MODELS: { id: AiModel; label: string; note: string }[] = [
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", note: "Fast and economical (default)" },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", note: "Deepest answers, about 2× the cost" },
];
