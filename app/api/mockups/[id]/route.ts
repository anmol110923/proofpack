import { requireStudio, route } from "@/lib/http";
import { Spec } from "@/lib/spec";
import { deleteMockup, getHistory, getMockup, reopenMockup, saveMockup } from "@/lib/store";
import { z } from "zod";
type C = { params: Promise<{ id: string }> };
export const GET = route(async (_: Request, { params }: C) => {
  const m = await getMockup(await requireStudio(), (await params).id);
  return { ...m, ...(await getHistory(m.id)) };
});
export const PUT = route(async (req: Request, { params }: C) => {
  const b = z.object({ spec: Spec, base: z.number().int() }).parse(await req.json());
  return saveMockup(await requireStudio(), (await params).id, b.spec, b.base, "person");
});
export const POST = route(async (_: Request, { params }: C) => reopenMockup(await requireStudio(), (await params).id));
export const DELETE = route(async (_: Request, { params }: C) => { await deleteMockup(await requireStudio(), (await params).id); return { ok: true }; });
