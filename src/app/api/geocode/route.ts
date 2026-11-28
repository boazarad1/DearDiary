import { NextResponse, type NextRequest } from "next/server";
import { placeLabel } from "@/lib/entries";
import { route } from "@/lib/server/http";
import { getAccessToken } from "@/lib/server/session";

const cache = new Map<string, string | null>();

/** Reverse-geocode coordinates to "City, ST" using OpenStreetMap Nominatim. */
export const GET = route(async (req: NextRequest) => {
  await getAccessToken();
  const lat = Number(req.nextUrl.searchParams.get("lat"));
  const lng = Number(req.nextUrl.searchParams.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return NextResponse.json({ error: "lat/lng required" }, { status: 400 });
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  if (!cache.has(key)) {
    const url = `https://nominatim.openstreetmap.org/reverse?${new URLSearchParams({
      format: "jsonv2", lat: String(lat), lon: String(lng), zoom: "12", "accept-language": "en",
    })}`;
    const res = await fetch(url, { headers: { "User-Agent": "DearDiary/0.1 (personal diary app)" } }).catch(() => null);
    if (!res?.ok) return NextResponse.json({ label: null });
    const json = (await res.json()) as { address?: Record<string, string> };
    cache.set(key, placeLabel(json.address));
  }
  return NextResponse.json({ label: cache.get(key) });
});
