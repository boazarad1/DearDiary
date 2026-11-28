import { cookies } from "next/headers";
import { SESSION_COOKIE, SESSION_MAX_AGE, isMock, requireEnv } from "./config";
import { seal, unseal } from "./seal";

export interface Session {
  email: string;
  /** Google refresh token */
  rt: string;
  /** cached Google access token + expiry (ms) */
  at?: string;
  atExp?: number;
}

export async function readSession(): Promise<Session | null> {
  const jar = await cookies();
  return unseal<Session>(jar.get(SESSION_COOKIE)?.value);
}

export async function writeSession(s: Session) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, await seal({ ...s }, SESSION_MAX_AGE), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export class AuthError extends Error {}

/** Returns a valid Google access token, refreshing (and re-saving the cookie) when needed. */
export async function getAccessToken(): Promise<string> {
  const s = await readSession();
  if (!s) throw new AuthError("Not signed in");
  if (isMock()) return "mock";
  if (s.at && s.atExp && s.atExp - Date.now() > 60_000) return s.at;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: requireEnv("GOOGLE_CLIENT_ID"),
      client_secret: requireEnv("GOOGLE_CLIENT_SECRET"),
      refresh_token: s.rt,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) {
    // revoked or expired refresh token → force a fresh connection
    await clearSession();
    throw new AuthError(`Google token refresh failed (${res.status})`);
  }
  const json = (await res.json()) as { access_token: string; expires_in: number };
  await writeSession({ ...s, at: json.access_token, atExp: Date.now() + json.expires_in * 1000 });
  return json.access_token;
}
