import { NextResponse, type NextRequest } from "next/server";
import { GOOGLE_SCOPES, isMock, requireEnv } from "@/lib/server/config";
import { writeSession } from "@/lib/server/session";

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  if (isMock()) {
    await writeSession({ email: "mock@example.com", rt: "mock" });
    return NextResponse.redirect(new URL("/", origin));
  }
  const state = crypto.randomUUID();
  const params = new URLSearchParams({
    client_id: requireEnv("GOOGLE_CLIENT_ID"),
    redirect_uri: `${origin}/api/auth/callback`,
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
    ...(process.env.ALLOWED_EMAIL ? { login_hint: process.env.ALLOWED_EMAIL } : {}),
  });
  const res = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
  res.cookies.set("dd_oauth_state", state, { httpOnly: true, secure: origin.startsWith("https"), sameSite: "lax", maxAge: 600, path: "/" });
  return res;
}
