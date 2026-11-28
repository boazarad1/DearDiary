import { NextResponse, type NextRequest } from "next/server";
import { GOOGLE_SCOPES, requireEnv } from "@/lib/server/config";
import { writeSession } from "@/lib/server/session";

const fail = (origin: string, reason: string) =>
  NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(reason)}`, origin));

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (req.nextUrl.searchParams.get("error")) return fail(origin, "Google sign-in was cancelled.");
  if (!code || !state || state !== req.cookies.get("dd_oauth_state")?.value) return fail(origin, "Sign-in expired, please try again.");

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: requireEnv("GOOGLE_CLIENT_ID"),
      client_secret: requireEnv("GOOGLE_CLIENT_SECRET"),
      redirect_uri: `${origin}/api/auth/callback`,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) return fail(origin, "Google did not accept the sign-in.");
  const tok = (await tokenRes.json()) as { access_token: string; refresh_token?: string; expires_in: number; scope: string };
  if (!tok.refresh_token) return fail(origin, "Google did not grant offline access. Please try again.");

  const granted = new Set(tok.scope.split(" "));
  const missing = GOOGLE_SCOPES.filter((s) => s.startsWith("https://") && !granted.has(s));
  if (missing.length) return fail(origin, "Please tick every permission box (Drive and Photos) on the Google screen.");

  const info = (await (
    await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${tok.access_token}` } })
  ).json()) as { email?: string; email_verified?: boolean };
  const allowed = requireEnv("ALLOWED_EMAIL").toLowerCase();
  if (!info.email || !info.email_verified || info.email.toLowerCase() !== allowed) {
    return fail(origin, "This Google account is not allowed to use this diary.");
  }

  await writeSession({ email: info.email, rt: tok.refresh_token, at: tok.access_token, atExp: Date.now() + tok.expires_in * 1000 });
  const res = NextResponse.redirect(new URL("/", origin));
  res.cookies.delete("dd_oauth_state");
  return res;
}
