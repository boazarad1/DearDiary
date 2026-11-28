"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CameraIcon, ImagesIcon, MicIcon, PinIcon, StopIcon, VideoIcon } from "@/components/icons";
import { takeSharedFiles } from "@/lib/client/db";
import { detectPlace } from "@/lib/client/location";
import { formatDuration, kindOf } from "@/lib/client/media";
import { createEntry, type NewAttachment } from "@/lib/client/store";
import { formatDay, localStamp } from "@/lib/entries";
import type { Place } from "@/lib/types";

interface Draft extends NewAttachment {
  key: string;
  url: string;
}

const DRAFT_KEY = "dd-draft-text";

function extFor(mime: string) {
  if (mime.includes("webm")) return "webm";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("mp4")) return "m4a";
  return "audio";
}

function Capture() {
  const router = useRouter();
  const params = useSearchParams();
  const [text, setText] = useState("");
  const [atts, setAtts] = useState<Draft[]>([]);
  const [place, setPlace] = useState<Place | null>(null);
  const [placeStatus, setPlaceStatus] = useState<"finding" | "found" | "none">("finding");
  const [editingPlace, setEditingPlace] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [toast, setToast] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [rec, setRec] = useState<{ start: number } | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const action = params.get("do");

  // restore the unsaved text
  useEffect(() => {
    try {
      setText(localStorage.getItem(DRAFT_KEY) ?? "");
    } catch {}
  }, []);
  useEffect(() => {
    try {
      if (text) localStorage.setItem(DRAFT_KEY, text);
      else localStorage.removeItem(DRAFT_KEY);
    } catch {}
  }, [text]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 20_000);
    return () => clearInterval(t);
  }, []);

  const locate = useCallback(async () => {
    setPlaceStatus("finding");
    const p = await detectPlace();
    setPlace(p);
    setPlaceStatus(p ? "found" : "none");
  }, []);
  useEffect(() => {
    void locate();
  }, [locate]);

  const addFiles = useCallback((files: FileList | File[] | null) => {
    if (!files) return;
    const next: Draft[] = [];
    for (const f of Array.from(files)) {
      const kind = kindOf(f.type);
      if (!kind) continue;
      next.push({ key: crypto.randomUUID(), file: f, kind, name: f.name || `${kind}-${Date.now()}`, url: URL.createObjectURL(f) });
    }
    setAtts((a) => [...a, ...next]);
  }, []);

  // files shared from other apps (Android share sheet)
  useEffect(() => {
    if (!params.get("shared")) return;
    const sharedText = [params.get("text"), params.get("url")].filter(Boolean).join("\n");
    if (sharedText) setText((t) => (t ? `${t}\n${sharedText}` : sharedText));
    takeSharedFiles().then(addFiles);
    router.replace("/");
  }, [params, addFiles, router]);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
      const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const type = mr.mimeType || "audio/webm";
        const blob = new Blob(chunks, { type });
        const { date, time } = localStamp();
        const file = new File([blob], `voice-${date}-${time.replace(":", "")}.${extFor(type)}`, { type });
        addFiles([file]);
      };
      mr.start(1000);
      recorder.current = mr;
      setRec({ start: Date.now() });
    } catch {
      setToast("Microphone not available");
    }
  }, [addFiles]);

  const stopRecording = () => {
    recorder.current?.stop();
    recorder.current = null;
    setRec(null);
  };

  // launched from the home-screen "Voice recording" shortcut
  useEffect(() => {
    if (action === "voice") void startRecording();
    else if (!action) textRef.current?.focus();
  }, [action, startRecording]);

  const [, tick] = useState(0);
  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, [rec]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const remove = (key: string) =>
    setAtts((a) => {
      const hit = a.find((x) => x.key === key);
      if (hit) URL.revokeObjectURL(hit.url);
      return a.filter((x) => x.key !== key);
    });

  const canSave = !saving && !rec && (text.trim().length > 0 || atts.length > 0);

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await createEntry(text, place, atts.map(({ file, kind, name }) => ({ file, kind, name })));
      atts.forEach((a) => URL.revokeObjectURL(a.url));
      setAtts([]);
      setText("");
      setToast(navigator.onLine ? "Saved" : "Saved on phone · will upload when online");
      if (action) router.replace("/");
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  const stamp = localStamp(now);

  return (
    <main className="page">
      <div className="capture-meta">
        <span>
          {formatDay(stamp.date)} · {stamp.time}
        </span>
        {editingPlace ? (
          <span className="chip">
            <PinIcon />
            <input
              autoFocus
              placeholder="Place"
              defaultValue={place?.label ?? ""}
              onBlur={(e) => {
                const label = e.target.value.trim();
                setPlace(label ? { ...(place ?? {}), label } : null);
                setPlaceStatus(label ? "found" : "none");
                setEditingPlace(false);
              }}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            />
          </span>
        ) : (
          <button className="chip" onClick={() => setEditingPlace(true)} aria-label="Edit place">
            <PinIcon />
            {placeStatus === "finding"
              ? "Finding place…"
              : place?.label || (place?.lat != null ? "Location saved" : "Add place")}
          </button>
        )}
      </div>

      <div className="sheet">
        <textarea
          ref={textRef}
          dir="auto"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What's on your mind?"
          aria-label="Entry text"
        />
      </div>

      {atts.length > 0 && (
        <div className="attachments">
          {atts.map((a) => (
            <div className="att" key={a.key}>
              {a.kind === "photo" && <img src={a.url} alt="" />}
              {a.kind === "video" && <video src={a.url} muted playsInline preload="metadata" />}
              {a.kind === "audio" && <span>🎙 Voice</span>}
              <button className="x" onClick={() => remove(a.key)} aria-label="Remove">×</button>
            </div>
          ))}
        </div>
      )}

      {action === "photo" || action === "video" ? (
        <label className="save" style={{ display: "block", textAlign: "center", margin: "14px 0", position: "relative" }}>
          {action === "photo" ? "Tap to open camera" : "Tap to record video"}
          <input
            type="file"
            accept={action === "photo" ? "image/*" : "video/*"}
            capture="environment"
            style={{ position: "absolute", inset: 0, opacity: 0 }}
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
              router.replace("/");
            }}
          />
        </label>
      ) : null}

      <div className="tools">
        <label className="tool">
          <CameraIcon />
          Photo
          <input type="file" accept="image/*" capture="environment" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        </label>
        <label className="tool">
          <VideoIcon />
          Video
          <input type="file" accept="video/*" capture="environment" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        </label>
        <button className={`tool${rec ? " recording" : ""}`} onClick={rec ? stopRecording : startRecording}>
          {rec ? <StopIcon /> : <MicIcon />}
          {rec ? formatDuration(Math.floor((Date.now() - rec.start) / 1000)) : "Voice"}
        </button>
        <label className="tool">
          <ImagesIcon />
          Gallery
          <input type="file" accept="image/*,video/*" multiple onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        </label>
      </div>

      <button className="save" disabled={!canSave} onClick={save}>
        {saving ? "Saving…" : "Save entry"}
      </button>

      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Capture />
    </Suspense>
  );
}
