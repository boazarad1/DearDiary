"use client";
import { useEffect, useState } from "react";
import { formatDuration } from "@/lib/client/media";
import type { MediaRef } from "@/lib/types";
import { useLocalUrl, useSyncStatus } from "./hooks";

export function remoteUrl(m: MediaRef, variant: "thumb" | "full"): string | null {
  if (variant === "thumb") {
    if (m.thumbId) return `/api/media/drive/${m.thumbId}`;
    if (m.store === "photos" && m.remoteId && m.kind === "photo") return `/api/media/photos/${m.remoteId}?w=480`;
    return null;
  }
  if (!m.remoteId || !m.store) return null;
  if (m.store === "photos") return m.kind === "video" ? `/api/media/photos/${m.remoteId}?v=video` : `/api/media/photos/${m.remoteId}?w=2048`;
  return `/api/media/drive/${m.remoteId}`;
}

/** Full-size source: the phone's own copy until uploaded, then Google. */
function useFullSrc(m: MediaRef) {
  const local = useLocalUrl(m.remoteId ? null : m.id);
  return local ?? remoteUrl(m, "full");
}

function Thumb({ m, onOpen }: { m: MediaRef; onOpen: () => void }) {
  const localThumb = useLocalUrl(`${m.id}:thumb`);
  const localFull = useLocalUrl(!localThumb && !m.thumbId && m.kind === "photo" && !m.remoteId ? m.id : null);
  const src = localThumb ?? remoteUrl(m, "thumb") ?? localFull;
  const progress = useSyncStatus().progress[m.id];
  return (
    <button className="thumb" onClick={onOpen} aria-label={m.kind === "video" ? "Play video" : "Open photo"}>
      {src && <img src={src} alt="" loading="lazy" decoding="async" />}
      {m.kind === "video" && <span className="play">▶</span>}
      {m.kind === "video" && m.duration != null && <span className="badge">{formatDuration(m.duration)}</span>}
      {progress != null && <span className="bar" style={{ width: `${Math.round(progress * 100)}%` }} />}
    </button>
  );
}

function Audio({ m }: { m: MediaRef }) {
  const src = useFullSrc(m);
  return src ? <audio className="audio" controls preload="none" src={src} /> : null;
}

function Viewer({ m }: { m: MediaRef }) {
  const src = useFullSrc(m);
  if (!src) return <p style={{ color: "#fff" }}>Not available offline</p>;
  return m.kind === "video" ? (
    <video key={src} src={src} controls autoPlay playsInline />
  ) : (
    <img key={src} src={src} alt="" />
  );
}

export function Lightbox({ items, index, onClose }: { items: MediaRef[]; index: number; onClose: () => void }) {
  const [i, setI] = useState(index);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI((x) => Math.min(items.length - 1, x + 1));
      if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items.length, onClose]);
  const [touchX, setTouchX] = useState<number | null>(null);
  return (
    <div
      className="lightbox"
      role="dialog"
      onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX == null) return;
        const dx = e.changedTouches[0].clientX - touchX;
        if (dx < -50) setI((x) => Math.min(items.length - 1, x + 1));
        if (dx > 50) setI((x) => Math.max(0, x - 1));
        setTouchX(null);
      }}
    >
      <button className="close" onClick={onClose} aria-label="Close">×</button>
      {i > 0 && <button className="nav-btn prev" onClick={() => setI(i - 1)} aria-label="Previous">‹</button>}
      {i < items.length - 1 && <button className="nav-btn next" onClick={() => setI(i + 1)} aria-label="Next">›</button>}
      <Viewer m={items[i]} />
    </div>
  );
}

export function MediaBlock({ media }: { media: MediaRef[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const visual = media.filter((m) => m.kind !== "audio");
  const audio = media.filter((m) => m.kind === "audio");
  const cls = visual.length === 1 ? "grid one" : visual.length === 2 || visual.length === 4 ? "grid two" : "grid";
  return (
    <>
      {visual.length > 0 && (
        <div className={cls}>
          {visual.map((m, i) => (
            <Thumb key={m.id} m={m} onOpen={() => setOpen(i)} />
          ))}
        </div>
      )}
      {audio.map((m) => (
        <Audio key={m.id} m={m} />
      ))}
      {open != null && <Lightbox items={visual} index={open} onClose={() => setOpen(null)} />}
    </>
  );
}
