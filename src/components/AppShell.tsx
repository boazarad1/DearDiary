"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { syncNow } from "@/lib/client/store";
import { BookIcon, GearIcon, PenIcon } from "./icons";
import { useSyncStatus } from "./hooks";

const TABS = [
  { href: "/", label: "Write", Icon: PenIcon },
  { href: "/diary", label: "Diary", Icon: BookIcon },
  { href: "/settings", label: "Settings", Icon: GearIcon },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const status = useSyncStatus();

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    void syncNow();
    const onOnline = () => void syncNow();
    const onVisible = () => document.visibilityState === "visible" && void syncNow();
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    if (status.signedOut) window.location.href = "/login";
  }, [status.signedOut]);

  if (path.startsWith("/login")) return <>{children}</>;

  const badge = status.error
    ? { text: "Not saved yet · tap to retry", warn: true }
    : status.pending > 0
      ? { text: status.syncing ? `Saving ${status.pending}…` : `${status.pending} waiting for connection`, warn: false }
      : null;

  return (
    <>
      {badge && (
        <button className={`sync-dot${badge.warn ? " warn" : ""}`} onClick={() => void syncNow()} title={status.error}>
          {badge.text}
        </button>
      )}
      {children}
      <nav className="nav">
        {TABS.map(({ href, label, Icon }) => (
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
            <Icon />
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
