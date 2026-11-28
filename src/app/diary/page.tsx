"use client";
import { useState } from "react";
import Link from "next/link";
import { useEntries } from "@/components/hooks";
import { PinIcon } from "@/components/icons";
import { MediaBlock } from "@/components/Media";
import type { LocalEntry } from "@/lib/client/db";
import { deleteEntry, updateEntry } from "@/lib/client/store";
import { formatDay, groupByDay } from "@/lib/entries";

function EntryView({ e, showPlace }: { e: LocalEntry; showPlace: boolean }) {
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(e.text);
  const [place, setPlace] = useState(e.location?.label ?? "");

  return (
    <article className="entry">
      <div className="entry-meta">
        <span>{e.time}</span>
        {showPlace && e.location?.label && (
          <>
            <span>·</span>
            <PinIcon />
            <span>{e.location.label}</span>
          </>
        )}
        {e.sync !== "synced" && <span className="pending-note">· saving…</span>}
        <button className="more" onClick={() => setMenu(!menu)} aria-label="Entry options">⋯</button>
      </div>

      {menu && !editing && (
        <div className="menu">
          <button className="btn" onClick={() => { setEditing(true); setMenu(false); }}>Edit</button>
          <button
            className="btn danger"
            onClick={() => {
              if (confirm("Delete this entry? Its photos and videos stay in your Google Photos.")) void deleteEntry(e.id);
            }}
          >
            Delete
          </button>
        </div>
      )}

      {editing ? (
        <div>
          <textarea className="edit-text" dir="auto" value={text} onChange={(ev) => setText(ev.target.value)} />
          <input className="edit-place" placeholder="Place" value={place} onChange={(ev) => setPlace(ev.target.value)} />
          <div className="menu">
            <button
              className="btn primary"
              onClick={() => {
                void updateEntry(e.id, {
                  text: text.trim(),
                  location: place.trim() ? { ...(e.location ?? {}), label: place.trim() } : null,
                });
                setEditing(false);
              }}
            >
              Save
            </button>
            <button className="btn" onClick={() => { setText(e.text); setPlace(e.location?.label ?? ""); setEditing(false); }}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        e.text && <p className="entry-text" dir="auto">{e.text}</p>
      )}

      {e.media.length > 0 && <MediaBlock media={e.media} />}
    </article>
  );
}

export default function DiaryPage() {
  const entries = useEntries();
  if (!entries) return <main className="page" />;
  const days = groupByDay(entries.filter((e) => e.sync !== "deleting"));

  return (
    <main className="page">
      <h1 className="page-title">Diary</h1>
      {days.length === 0 && (
        <div className="empty">
          Nothing here yet.
          <br />
          <Link href="/">Write your first entry</Link>
        </div>
      )}
      {days.map(({ date, entries }) => {
        const places = [...new Set(entries.map((e) => e.location?.label).filter(Boolean))];
        return (
          <section className="day" key={date}>
            <header className="day-head">
              <h2>{formatDay(date)}</h2>
              {places.length > 0 && <span className="places">{places.join(" → ")}</span>}
            </header>
            {entries.map((e, i) => (
              <EntryView
                key={e.id}
                e={e}
                // show the place only when it changes during the day
                showPlace={i > 0 ? e.location?.label !== entries[i - 1].location?.label : places.length > 1}
              />
            ))}
          </section>
        );
      })}
    </main>
  );
}
