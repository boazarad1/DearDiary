import { NextResponse, type NextRequest } from "next/server";
import { getBackend } from "@/lib/server/backend";
import { route } from "@/lib/server/http";
import { getAccessToken } from "@/lib/server/session";
import type { Entry } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

function validate(e: Entry, id: string): string | null {
  if (e.id !== id) return "id mismatch";
  if (!DATE.test(e.date) || !TIME.test(e.time)) return "bad date/time";
  if (typeof e.text !== "string" || !Array.isArray(e.media)) return "bad entry";
  if (e.media.some((m) => !m.remoteId || !m.store)) return "media not uploaded yet";
  return null;
}

export const PUT = route(async (req: NextRequest, { params }: Ctx) => {
  await getAccessToken();
  const { id } = await params;
  const entry = (await req.json()) as Entry;
  const problem = validate(entry, id);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  await (await getBackend()).putEntry(entry);
  return NextResponse.json({ ok: true });
});

export const DELETE = route(async (req: NextRequest, { params }: Ctx) => {
  await getAccessToken();
  const { id } = await params;
  const month = req.nextUrl.searchParams.get("month") ?? "";
  if (!/^\d{4}-\d{2}$/.test(month)) return NextResponse.json({ error: "month required" }, { status: 400 });
  await (await getBackend()).deleteEntry(id, month);
  return NextResponse.json({ ok: true });
});
