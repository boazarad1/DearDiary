import { NextResponse, type NextRequest } from "next/server";
import { getBackend, type UploadStart } from "@/lib/server/backend";
import { route } from "@/lib/server/http";
import { getAccessToken } from "@/lib/server/session";

const KINDS = new Set(["photo", "video", "audio", "thumb"]);

/** Start a resumable upload. Body: { kind, mime, size, name } */
export const POST = route(async (req: NextRequest) => {
  await getAccessToken();
  const body = (await req.json()) as UploadStart;
  if (!KINDS.has(body.kind) || !body.mime || !(body.size > 0) || !body.name) {
    return NextResponse.json({ error: "bad upload request" }, { status: 400 });
  }
  return NextResponse.json(await (await getBackend()).startUpload(body));
});
