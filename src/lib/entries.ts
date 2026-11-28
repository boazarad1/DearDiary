import type { Entry, MonthFile } from "./types";

export const monthOf = (e: Pick<Entry, "date">) => e.date.slice(0, 7);

export function sortEntries<T extends Entry>(entries: T[]): T[] {
  return [...entries].sort((a, b) =>
    a.date === b.date
      ? a.time === b.time
        ? a.createdAt.localeCompare(b.createdAt)
        : a.time.localeCompare(b.time)
      : a.date.localeCompare(b.date),
  );
}

export function emptyMonth(month: string): MonthFile {
  return { version: 1, month, entries: [] };
}

export function upsertEntry(file: MonthFile, entry: Entry): MonthFile {
  const others = file.entries.filter((e) => e.id !== entry.id);
  return { ...file, entries: sortEntries([...others, entry]) };
}

export function removeEntry(file: MonthFile, id: string): MonthFile {
  return { ...file, entries: file.entries.filter((e) => e.id !== id) };
}

/** Local date/time strings for "now" on the device. */
export function localStamp(d = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

/** Group entries (any order) into days, newest day first, entries oldest→newest inside a day. */
export function groupByDay<T extends Entry>(entries: T[]): { date: string; entries: T[] }[] {
  const map = new Map<string, T[]>();
  for (const e of sortEntries(entries)) {
    const list = map.get(e.date) ?? [];
    list.push(e);
    map.set(e.date, list);
  }
  return [...map.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, entries]) => ({ date, entries }));
}

export function formatDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Nominatim reverse-geocode result → "Galena, IL" (US) or "Haifa, Israel". */
export function placeLabel(addr: Record<string, string> | undefined): string | null {
  if (!addr) return null;
  const city =
    addr.city || addr.town || addr.village || addr.hamlet || addr.municipality || addr.suburb || addr.county;
  const iso = addr["ISO3166-2-lvl4"] || "";
  const region = addr.country_code === "us" && iso.startsWith("US-") ? iso.slice(3) : addr.country;
  const parts = [city, region].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}
