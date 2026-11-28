import { NextResponse, type NextRequest } from "next/server";

// Android "Share → DearDiary" posts here. The service worker normally intercepts it and keeps the
// files; if it isn't active yet, just open the app.
export async function POST(req: NextRequest) {
  return NextResponse.redirect(new URL("/?shared=missed", req.nextUrl.origin), 303);
}
