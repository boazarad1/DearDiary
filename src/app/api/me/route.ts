import { NextResponse } from "next/server";
import { readSession } from "@/lib/server/session";

export async function GET() {
  const s = await readSession();
  return NextResponse.json({ email: s?.email ?? null });
}
