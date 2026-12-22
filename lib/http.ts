import { cookies } from "next/headers";
import { ZodError } from "zod";
import { Oops, studioByKey } from "./store";

export const COOKIE = "pp_studio";
export async function currentKey() { return (await cookies()).get(COOKIE)?.value ?? null; }
export async function requireStudio() {
  const s = await studioByKey(await currentKey());
  if (!s) throw new Oops(401, "Open your studio first.");
  return s;
}
export async function setKey(key: string) {
  (await cookies()).set(COOKIE, key, { httpOnly: true, sameSite: "lax", secure: !!process.env.VERCEL, path: "/", maxAge: 60 * 60 * 24 * 180 });
}
export function route<A extends unknown[]>(fn: (...a: A) => Promise<unknown>) {
  return async (...a: A) => {
    try { return Response.json(await fn(...a), { headers: { "Cache-Control": "no-store" } }); }
    catch (e) {
      if (e instanceof Oops) return Response.json({ error: e.message }, { status: e.status });
      if (e instanceof ZodError) return Response.json({ error: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, { status: 400 });
      if (e instanceof SyntaxError) return Response.json({ error: "Invalid JSON" }, { status: 400 });
      console.error(e);
      return Response.json({ error: "Something went wrong on our side. Try again." }, { status: 500 });
    }
  };
}
export function originOf(req: Request) {
  const h = req.headers, host = h.get("x-forwarded-host") ?? h.get("host") ?? new URL(req.url).host;
  return `${h.get("x-forwarded-proto") ?? (/^(localhost|127\.)/.test(host) ? "http" : "https")}://${host}`;
}
