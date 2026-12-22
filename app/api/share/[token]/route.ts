import { route } from "@/lib/http";
import { addFeedback, byToken, getFeedback, type Mockup } from "@/lib/store";
import { z } from "zod";
type C = { params: Promise<{ token: string }> };
const pub = async ({ id, spec, version, status, approvedBy, approvedAt }: Mockup) => ({ spec, version, status, approvedBy, approvedAt, feedback: await getFeedback(id) });
export const GET = route(async (_: Request, { params }: C) => pub(await byToken((await params).token)));
export const POST = route(async (req: Request, { params }: C) => {
  const f = z.object({ kind: z.enum(["comment", "changes", "approve"]), author: z.string().trim().min(1, "Add your name").max(60), body: z.string().trim().max(1000), version: z.number().int() })
    .refine((x) => x.kind === "approve" || x.body.length > 0, { message: "Write what you'd like to say", path: ["comment"] }).parse(await req.json());
  return pub(await addFeedback((await params).token, f));
});
