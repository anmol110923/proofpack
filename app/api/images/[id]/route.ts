import { requireStudio, route } from "@/lib/http";
import { deleteImage, imageData } from "@/lib/store";
type C = { params: Promise<{ id: string }> };
/** Public on purpose, like shapes: client links and embeds need it, and the id can't be guessed. */
export async function GET(_: Request, { params }: C) {
  const d = await imageData((await params).id);
  return d ? new Response(new Uint8Array(d.data), { headers: { "Content-Type": d.type, "Content-Security-Policy": "default-src 'none'", "Cache-Control": "private, max-age=31536000, immutable" } }) : new Response("Not found", { status: 404 });
}
export const DELETE = route(async (_: Request, { params }: C) => { await deleteImage(await requireStudio(), (await params).id); return { ok: true }; });
