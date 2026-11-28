import { NextResponse } from "next/server";
import { getBackend } from "@/lib/server/backend";
import { route } from "@/lib/server/http";
import { getAccessToken } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  await getAccessToken();
  const entries = await (await getBackend()).listEntries();
  return NextResponse.json({ entries }, { headers: { "Cache-Control": "no-store" } });
});
