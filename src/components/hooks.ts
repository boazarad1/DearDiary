"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { LocalEntry } from "@/lib/client/db";
import { allEntries, getStatus, getVersion, localUrl, subscribe } from "@/lib/client/store";

export function useStoreVersion() {
  return useSyncExternalStore(subscribe, getVersion, () => 0);
}

export function useSyncStatus() {
  useStoreVersion();
  return getStatus();
}

export function useEntries(): LocalEntry[] | null {
  const v = useStoreVersion();
  const [entries, setEntries] = useState<LocalEntry[] | null>(null);
  useEffect(() => {
    let alive = true;
    allEntries().then((e) => alive && setEntries(e));
    return () => {
      alive = false;
    };
  }, [v]);
  return entries;
}

export function useLocalUrl(key: string | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (key) localUrl(key).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [key]);
  return url;
}
