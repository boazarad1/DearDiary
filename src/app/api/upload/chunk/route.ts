import { NextResponse, type NextRequest } from "next/server";
import { getBackend } from "@/lib/server/backend";
import { route } from "@/lib/server/http";
import { getAccessToken } from "@/lib/server/session";

export const maxDuration = 60;

/** Upload one chunk (≤ 4 MB). Headers: x-dd-upload (token), x-dd-offset, x-dd-last ("1" on the final chunk). */
export const POST = route(async (req: NextRequest) => {
  await getAccessToken();
  const token = req.headers.get("x-dd-upload");
  const offset = Number(req.headers.get("x-dd-offset"));
  const last = req.headers.get("x-dd-last") === "1";
  if (!token || !Number.isFinite(offset) || offset < 0) return NextResponse.json({ error: "bad chunk" }, { status: 400 });
  const chunk = await req.arrayBuffer();
  return NextResponse.json(await (await getBackend()).uploadChunk(token, offset, chunk, last));
});
