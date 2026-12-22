import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";
import { decodeMesh, describeMesh, MAX_BYTES, type MeshInfo, meshSize } from "./mesh";
import { DEFAULTS, Spec } from "./spec";

const id = (n = 9) => randomBytes(n).toString("base64url");
const hash = (k: string) => createHash("sha256").update(k).digest("hex");
export class Oops extends Error { constructor(public status: number, m: string) { super(m); } }
export const MAX_MOCKUPS = 150;
const LOCKED = "This mockup is approved and locked. Reopen it in the studio to make changes.";

export async function createStudio() {
  const key = "pp_" + randomBytes(24).toString("base64url");
  await db(`insert into studios(id, key_hash) values ($1,$2)`, [id(), hash(key)]);
  return key;
}
export async function studioByKey(key?: string | null): Promise<string | null> {
  if (!key || !/^pp_[\w-]{32}$/.test(key)) return null;
  return (await db(`select id from studios where key_hash=$1`, [hash(key)]))[0]?.id ?? null;
}

const shape = (r: any) => ({
  id: r.id as string, shareToken: r.share_token as string, spec: { ...DEFAULTS, ...r.spec } as Spec, version: r.version as number,
  status: r.status as "draft" | "approved" | "changes", approvedBy: r.approved_by as string | null, approvedAt: r.approved_at as string | null,
  updatedAt: r.updated_at as string, source: r.source as string | undefined, feedbackCount: Number(r.feedback_count ?? 0),
});
export type Mockup = ReturnType<typeof shape>;

export async function listMockups(studio: string) {
  return (await db(`select m.*, v.source, (select count(*) from feedback f where f.mockup_id=m.id) feedback_count
    from mockups m left join versions v on v.mockup_id=m.id and v.version=1 where studio_id=$1 order by updated_at desc`, [studio])).map(shape);
}
export async function getMockup(studio: string, mid: string) {
  const r = (await db(`select * from mockups where id=$1 and studio_id=$2`, [mid, studio]))[0];
  if (!r) throw new Oops(404, "No mockup with that id in this studio.");
  return shape(r);
}
export async function getHistory(mid: string) {
  const [versions, feedback] = await Promise.all([
    db(`select version, spec, source, created_at from versions where mockup_id=$1 order by version desc limit 50`, [mid]),
    getFeedback(mid),
  ]);
  return { versions: versions.map((v) => ({ version: v.version, spec: { ...DEFAULTS, ...v.spec } as Spec, source: v.source, createdAt: v.created_at })), feedback };
}
export async function getFeedback(mid: string) {
  return (await db(`select id, version, kind, author, body, created_at from feedback where mockup_id=$1 order by id desc limit 200`, [mid]))
    .map((f) => ({ id: Number(f.id), version: f.version, kind: f.kind, author: f.author, body: f.body, createdAt: f.created_at }));
}
const MAX_MODELS = 12;
const model = (r: any) => ({ id: r.id as string, name: r.name as string, tris: r.tris as number, size: r.size as [number, number, number], info: r.info as MeshInfo });
export type Model = ReturnType<typeof model>;
export async function listModels(studio: string) {
  const rows = await db(`select id, name, tris, size, info from models where studio_id=$1 order by created_at desc`, [studio]);
  // Shapes uploaded before parts existed are described the first time they're listed
  for (const r of rows) if (!r.info) { const d = new Uint8Array((await modelData(r.id))!), m = decodeMesh(d.buffer as ArrayBuffer); r.info = describeMesh(m.pos, m.idx); await db(`update models set info=$2::jsonb where id=$1`, [r.id, JSON.stringify(r.info)]); }
  return rows.map(model);
}
export async function addModel(studio: string, name: string, buf: ArrayBuffer) {
  if (buf.byteLength > MAX_BYTES) throw new Oops(413, "That model is too detailed. Export it at a lower resolution and try again.");
  let m; try { m = decodeMesh(buf); } catch { throw new Oops(400, "That model couldn't be read. Upload the STL from the studio."); }
  if ((await listModels(studio)).length >= MAX_MODELS) throw new Oops(409, `This studio has reached its ${MAX_MODELS}-model limit. Delete one to make room.`);
  return model((await db(`insert into models(id, studio_id, name, tris, size, data, info) values ($1,$2,$3,$4,$5::jsonb,decode($6,'base64'),$7::jsonb) returning id, name, tris, size, info`,
    [id(15), studio, name.trim().slice(0, 60) || "Custom shape", m.tris, JSON.stringify(meshSize(m.pos)), Buffer.from(buf).toString("base64"), JSON.stringify(describeMesh(m.pos, m.idx))]))[0]);
}
export async function modelData(mid: string) {
  const r = (await db(`select encode(data,'base64') d from models where id=$1`, [mid]))[0];
  return r ? Buffer.from(r.d, "base64") : null;
}
export async function deleteModel(studio: string, mid: string) {
  // Old versions can be restored and client links must keep working, so any use at all blocks deletion
  const used = await db(`select 1 from versions v join mockups m on m.id=v.mockup_id where m.studio_id=$1 and v.spec->>'modelId'=$2 limit 1`, [studio, mid]);
  if (used.length) throw new Oops(409, "A mockup or one of its saved versions uses this model. Delete that mockup first.");
  await db(`delete from models where id=$1 and studio_id=$2`, [mid, studio]);
}
const MAX_IMAGES = 20;
const image = (r: any) => ({ id: r.id as string, name: r.name as string, w: r.w as number, h: r.h as number });
export type Artwork = ReturnType<typeof image>;
/** Goes by the bytes, never by what the browser claims. */
const sniff = (b: Buffer) => (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "image/jpeg" : b.toString("latin1", 0, 8) === "\x89PNG\r\n\x1a\n" ? "image/png" : b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP" ? "image/webp" : null);
export async function listImages(studio: string) { return (await db(`select id, name, w, h from images where studio_id=$1 order by created_at desc`, [studio])).map(image); }
export async function addImage(studio: string, name: string, w: number, h: number, buf: ArrayBuffer) {
  if (buf.byteLength > MAX_BYTES) throw new Oops(413, "That artwork is too large. Save a smaller copy and try again.");
  const b = Buffer.from(buf), type = sniff(b);
  if (!type || ![w, h].every((n) => Number.isInteger(n) && n > 0 && n < 100000)) throw new Oops(400, "That artwork couldn't be read. Upload it from the mockup editor.");
  if ((await listImages(studio)).length >= MAX_IMAGES) throw new Oops(409, `This studio has reached its ${MAX_IMAGES}-artwork limit. Delete one to make room.`);
  return image((await db(`insert into images(id, studio_id, name, w, h, type, data) values ($1,$2,$3,$4,$5,$6,decode($7,'base64')) returning id, name, w, h`,
    [id(15), studio, name.trim().slice(0, 60) || "Artwork", w, h, type, b.toString("base64")]))[0]);
}
export async function imageData(iid: string) {
  const r = (await db(`select type, encode(data,'base64') d from images where id=$1`, [iid]))[0];
  return r ? { type: r.type as string, data: Buffer.from(r.d, "base64") } : null;
}
export async function deleteImage(studio: string, iid: string) {
  const used = await db(`select 1 from versions v join mockups m on m.id=v.mockup_id where m.studio_id=$1 and v.spec->>'drapeId'=$2 limit 1`, [studio, iid]);
  if (used.length) throw new Oops(409, "A mockup or one of its saved versions uses this artwork. Delete that mockup first.");
  await db(`delete from images where id=$1 and studio_id=$2`, [iid, studio]);
}
async function checkModel(studio: string, s: Spec) {
  if (s.drapeId && !(await db(`select 1 from images where id=$1 and studio_id=$2`, [s.drapeId, studio])).length) throw new Oops(400, "No uploaded artwork with that id in this studio.");
  if (s.shape !== "custom") return;
  if (!s.modelId) throw new Oops(400, "A custom shape needs an uploaded STL. Upload one in the studio first.");
  if (!(await db(`select 1 from models where id=$1 and studio_id=$2`, [s.modelId, studio])).length) throw new Oops(400, "No uploaded model with that id in this studio.");
}
export async function createMockup(studio: string, spec: Spec, source: "claude" | "person") {
  await checkModel(studio, spec);
  const n = Number((await db(`select count(*) n from mockups where studio_id=$1`, [studio]))[0].n);
  if (n >= MAX_MOCKUPS) throw new Oops(409, `This studio has reached its ${MAX_MOCKUPS}-mockup limit. Delete one to make room.`);
  const r = (await db(`with m as (insert into mockups(id, studio_id, share_token, spec) values ($1,$2,$3,$4::jsonb) returning *),
    v as (insert into versions(mockup_id, version, spec, source) select id, 1, spec, $5 from m) select * from m`, [id(), studio, id(15), JSON.stringify(spec), source]))[0];
  return shape(r);
}
/** Saves a new version, but only on top of the version the caller last saw. */
export async function saveMockup(studio: string, mid: string, spec: Spec, base: number, source: "claude" | "person") {
  await checkModel(studio, spec);
  const r = (await db(`with m as (update mockups set spec=$3::jsonb, version=version+1, status='draft', updated_at=now()
      where id=$1 and studio_id=$2 and version=$4 and status<>'approved' returning *),
    v as (insert into versions(mockup_id, version, spec, source) select id, version, spec, $5 from m) select * from m`, [mid, studio, JSON.stringify(spec), base, source]))[0];
  if (r) return shape(r);
  const cur = await getMockup(studio, mid);
  throw new Oops(409, cur.status === "approved" ? LOCKED : `Someone saved version ${cur.version} while you were working. Reload to see it.`);
}
export async function reopenMockup(studio: string, mid: string) {
  await db(`update mockups set status='draft', approved_by=null, approved_at=null, updated_at=now() where id=$1 and studio_id=$2`, [mid, studio]);
  return getMockup(studio, mid);
}
export async function deleteMockup(studio: string, mid: string) {
  await db(`delete from mockups where id=$1 and studio_id=$2`, [mid, studio]);
}
export async function byToken(token: string) {
  const r = (await db(`select * from mockups where share_token=$1`, [token]))[0];
  if (!r) throw new Oops(404, "This proof link doesn't exist or was deleted.");
  return shape(r);
}
export async function addFeedback(token: string, f: { kind: "comment" | "changes" | "approve"; author: string; body: string; version: number }) {
  const m = await byToken(token);
  if (Number((await db(`select count(*) n from feedback where mockup_id=$1`, [m.id]))[0].n) >= 200) throw new Oops(429, "This proof has reached its comment limit.");
  if (f.kind === "comment") {
    await db(`insert into feedback(mockup_id, version, kind, author, body) values ($1,$2,$3,$4,$5)`, [m.id, m.version, f.kind, f.author, f.body]);
  } else {
    // A decision only counts for the exact version the client was looking at
    const ok = await db(`with m as (update mockups set status=$3, approved_by=$4, approved_at=case when $3='approved' then now() end, updated_at=now()
        where id=$1 and version=$2 and status<>'approved' returning id, version)
      insert into feedback(mockup_id, version, kind, author, body) select id, version, $5, $6, $7 from m returning id`,
      [m.id, f.version, f.kind === "approve" ? "approved" : "changes", f.kind === "approve" ? f.author : null, f.kind, f.author, f.body]);
    if (!ok.length) throw new Oops(409, m.status === "approved" ? "This version is already approved." : "A newer version was just saved. Reload to review it first.");
  }
  return byToken(token);
}
