import { requireStudio, route } from "@/lib/http";
import { DEFAULTS, Spec } from "@/lib/spec";
import { createMockup, listMockups } from "@/lib/store";
export const GET = route(async () => listMockups(await requireStudio()));
export const POST = route(async (req: Request) => createMockup(await requireStudio(), Spec.parse({ ...DEFAULTS, ...(await req.json()) }), "person"));
