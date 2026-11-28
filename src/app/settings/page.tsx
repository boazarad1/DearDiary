"use client";
import { useEffect, useState } from "react";
import { useSyncStatus } from "@/components/hooks";
import { syncNow } from "@/lib/client/store";
import { AI_MODELS, type AiModel } from "@/lib/types";

type Theme = "system" | "light" | "dark";

function readLS(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeLS(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

export default function SettingsPage() {
  const status = useSyncStatus();
  const [theme, setTheme] = useState<Theme>("system");
  const [model, setModel] = useState<AiModel>("claude-sonnet-5-5");
  const [email, setEmail] = useState<string | null>(null);
  const [install, setInstall] = useState<InstallPrompt | null>(null);

  useEffect(() => {
    setTheme((readLS("dd-theme") as Theme) || "system");
    setModel((readLS("dd-model") as AiModel) || "claude-sonnet-5-5");
    fetch("/api/me").then((r) => r.json()).then((j) => setEmail(j.email)).catch(() => {});
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const chooseTheme = (t: Theme) => {
    setTheme(t);
    writeLS("dd-theme", t);
    if (t === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
  };

  const chooseModel = (m: AiModel) => {
    setModel(m);
    writeLS("dd-model", m);
  };

  return (
    <main className="page">
      <h1 className="page-title">Settings</h1>

      {install && (
        <div className="card">
          <div className="row">
            <span>Add DearDiary to your home screen</span>
            <button className="btn primary" onClick={() => install.prompt().then(() => setInstall(null))}>Install</button>
          </div>
        </div>
      )}

      <div className="card">
        <h3>Appearance</h3>
        <div className="row">
          <span>Theme</span>
          <div className="seg" role="group" aria-label="Theme">
            {(["system", "light", "dark"] as Theme[]).map((t) => (
              <button key={t} aria-pressed={theme === t} onClick={() => chooseTheme(t)}>
                {t[0].toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <h3>AI companion</h3>
        <p className="muted" style={{ marginTop: 0 }}>Used by the Ask tab, coming in a later update.</p>
        {AI_MODELS.map((m) => (
          <label className="radio" key={m.id}>
            <input type="radio" name="model" checked={model === m.id} onChange={() => chooseModel(m.id)} />
            <span>
              {m.label}
              <br />
              <span className="muted">{m.note}</span>
            </span>
          </label>
        ))}
      </div>

      <div className="card">
        <h3>Sync</h3>
        <div className="row">
          <span>
            {status.pending === 0 ? "Everything is saved to Google" : `${status.pending} entr${status.pending === 1 ? "y" : "ies"} waiting`}
            <br />
            <span className="muted">
              {status.error
                ? `Last attempt failed: ${status.error}`
                : status.lastSync
                  ? `Last synced ${new Date(status.lastSync).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                  : "Not synced yet"}
            </span>
          </span>
          <button className="btn" disabled={status.syncing} onClick={() => void syncNow()}>
            {status.syncing ? "Syncing…" : "Sync now"}
          </button>
        </div>
        <p className="muted" style={{ marginBottom: 0 }}>
          Photos and videos go to the “DearDiary” album in Google Photos. Entries and voice recordings are kept in the
          “DearDiary” folder in Google Drive.
        </p>
      </div>

      <div className="card">
        <h3>Google account</h3>
        <div className="row">
          <span className="muted">{email ?? "…"}</span>
          <form action="/api/auth/logout" method="post">
            <button className="btn">Disconnect</button>
          </form>
        </div>
      </div>
    </main>
  );
}
