import { cookies } from "next/headers";
import { COOKIE, route, setKey } from "@/lib/http";
import { createStudio, Oops, studioByKey } from "@/lib/store";

/** {} creates a studio; {key} opens an existing one on this browser. */
export const POST = route(async (req: Request) => {
  const { key } = await req.json();
  if (key !== undefined) {
    const k = String(key).trim().split("/").pop()!; // accept the whole MCP link too
    if (!(await studioByKey(k))) throw new Oops(404, "That studio key doesn't match any studio. Check you copied all of it.");
    await setKey(k);
  } else await setKey(await createStudio());
  return { ok: true };
});
export const DELETE = route(async () => { (await cookies()).delete(COOKIE); return { ok: true }; });
