import { NextResponse, type NextRequest } from "next/server";
import { getBackend } from "@/lib/server/backend";
import { route } from "@/lib/server/http";
import { getAccessToken } from "@/lib/server/session";

type Ctx = { params: Promise<{ store: string; id: string }> };

/** Serves media: Photos items redirect to a short-lived Google URL, Drive files are streamed. */
export const GET = route(async (req: NextRequest, { params }: Ctx) => {
  await getAccessToken();
  const { store, id } = await params;
  if (store !== "photos" && store !== "drive") return NextResponse.json({ error: "bad store" }, { status: 400 });
  const sp = req.nextUrl.searchParams;
  const variant = sp.get("v") === "video" ? "video" : store === "photos" ? "image" : "raw";
  const width = Math.min(Math.max(Number(sp.get("w")) || 2048, 64), 4096);
  const media = await (await getBackend()).getMedia(store, id, { variant, width, range: req.headers.get("range") });

  if (media.redirect) {
    return NextResponse.redirect(media.redirect, { status: 302, headers: { "Cache-Control": "private, max-age=1800" } });
  }
  return new Response(media.body ?? null, {
    status: media.status ?? 200,
    headers: {
      ...media.headers,
      // Drive files never change once written (thumbnails, audio), so the phone can keep them.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
});
