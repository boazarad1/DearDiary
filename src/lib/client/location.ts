import type { Place } from "../types";

export function currentPosition(): Promise<GeolocationPosition | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), {
      enableHighAccuracy: false,
      maximumAge: 10 * 60_000,
      timeout: 15_000,
    }),
  );
}

export async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  try {
    const res = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
    if (!res.ok) return null;
    return ((await res.json()) as { label: string | null }).label;
  } catch {
    return null;
  }
}

/** Best effort: coordinates always if allowed, a readable name when online. */
export async function detectPlace(): Promise<Place | null> {
  const pos = await currentPosition();
  if (!pos) return null;
  const lat = +pos.coords.latitude.toFixed(5);
  const lng = +pos.coords.longitude.toFixed(5);
  const label = navigator.onLine ? await reverseGeocode(lat, lng) : null;
  return { label: label ?? "", lat, lng };
}
