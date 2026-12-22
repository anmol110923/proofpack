import { requireStudio, route } from "@/lib/http";
import { deleteModel, modelData } from "@/lib/store";
type C = { params: Promise<{ id: string }> };
/** Public on purpose: client links and embeds need it, and the id can't be guessed. */
export async function GET(_: Request, { params }: C) {
  const d = await modelData((await params).id);
  return d ? new Response(new Uint8Array(d), { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "private, max-age=31536000, immutable" } }) : new Response("Not found", { status: 404 });
}
export const DELETE = route(async (_: Request, { params }: C) => { await deleteModel(await requireStudio(), (await params).id); return { ok: true }; });
