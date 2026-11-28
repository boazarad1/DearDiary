import { NextResponse, type NextRequest } from "next/server";
import { clearSession } from "@/lib/server/session";

export async function POST(req: NextRequest) {
  await clearSession();
  return NextResponse.redirect(new URL("/login", req.nextUrl.origin), 303);
}
