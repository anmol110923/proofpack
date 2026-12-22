/** Compact mesh format: "PPM1", vertex count, triangle count, Int16 positions (longest side = 60000 units), Uint32 indices. No DOM or three.js, so the server can check it too. */
export const MAX_TRIS = 120_000, MAX_BYTES = 4_000_000;
const MAGIC = 0x314d5050;
export function encodeMesh(pos: ArrayLike<number>, idx: ArrayLike<number>) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) { const k = i % 3; if (pos[i] < min[k]) min[k] = pos[i]; if (pos[i] > max[k]) max[k] = pos[i]; }
  const span = Math.max(...max.map((m, k) => m - min[k])) || 1, nv = pos.length / 3, pad = nv % 2 ? 2 : 0;
  const buf = new ArrayBuffer(12 + nv * 6 + pad + idx.length * 4);
  new Uint32Array(buf, 0, 3).set([MAGIC, nv, idx.length / 3]);
  const p = new Int16Array(buf, 12, nv * 3);
  for (let i = 0; i < pos.length; i++) { const k = i % 3; p[i] = Math.round(((pos[i] - (min[k] + max[k]) / 2) / span) * 60000); }
  new Uint32Array(buf, 12 + nv * 6 + pad).set(idx as any);
  return buf;
}
export function decodeMesh(buf: ArrayBuffer) {
  if (buf.byteLength < 12) throw new Error("not a mesh");
  const [m, nv, nt] = new Uint32Array(buf, 0, 3), pad = nv % 2 ? 2 : 0;
  if (m !== MAGIC || nv < 4 || nt < 4 || nt > MAX_TRIS || nv > MAX_TRIS * 3 || buf.byteLength !== 12 + nv * 6 + pad + nt * 12) throw new Error("not a mesh");
  const pos = new Int16Array(buf, 12, nv * 3), idx = new Uint32Array(buf, 12 + nv * 6 + pad, nt * 3);
  for (let i = 0; i < idx.length; i++) if (idx[i] >= nv) throw new Error("bad index");
  return { pos, idx, tris: nt };
}
/** Size along each file axis, as a share of the longest side. */
export function meshSize(pos: Int16Array) {
  const a = [0, 0, 0];
  for (let i = 0; i < pos.length; i++) a[i % 3] = Math.max(a[i % 3], Math.abs(pos[i]));
  return a.map((x) => Math.round((x / 30000) * 1000) / 1000) as [number, number, number];
}
export const MAX_PARTS = 40;
/** Finds the separate solids in a mesh, biggest first. Same mesh in, same numbering out, so a saved design keeps pointing at the right part. */
export function splitParts(pos: Int16Array, idx: Uint32Array) {
  const n = pos.length / 3, up = new Uint32Array(n); for (let i = 0; i < n; i++) up[i] = i;
  const find = (a: number) => { while (up[a] !== a) { up[a] = up[up[a]]; a = up[a]; } return a; };
  for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]); up[find(idx[t + 1])] = a; up[find(idx[t + 2])] = a; }
  const by = new Map<number, { root: number; tris: number; min: number[]; max: number[] }>();
  for (let t = 0; t < idx.length; t += 3) {
    const root = find(idx[t]); let p = by.get(root); if (!p) by.set(root, (p = { root, tris: 0, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] })); p.tris++;
    for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) { const v = pos[idx[t + c] * 3 + k]; if (v < p.min[k]) p.min[k] = v; if (v > p.max[k]) p.max[k] = v; }
  }
  const vol = (p: { min: number[]; max: number[] }) => p.max.reduce((a, m, k) => a * (m - p.min[k] + 1), 1);
  const all = [...by.values()].sort((a, b) => vol(b) - vol(a) || b.tris - a.tris || a.root - b.root), slot = new Map<number, number>(), list: typeof all = [];
  // CAD files often build a cap from a shell, a liner and a badge. Pieces that sit inside another piece belong to it, so they move together.
  for (const p of all) {
    let home = -1; for (let i = 0; i < Math.min(list.length, MAX_PARTS); i++) if (p.min.every((m, k) => m >= list[i].min[k] - 300 && p.max[k] <= list[i].max[k] + 300)) home = i; // the smallest one that holds it
    if (home >= 0) { slot.set(p.root, home); list[home].tris += p.tris; } else { slot.set(p.root, Math.min(list.length, MAX_PARTS - 1)); list.push(p); }
  }
  const of = new Uint16Array(idx.length / 3); for (let t = 0; t < of.length; t++) of[t] = slot.get(find(idx[t * 3]))!;
  const parts = list.slice(0, MAX_PARTS); for (const p of list.slice(MAX_PARTS)) { const q = parts[MAX_PARTS - 1]; q.tris += p.tris; for (let k = 0; k < 3; k++) { q.min[k] = Math.min(q.min[k], p.min[k]); q.max[k] = Math.max(q.max[k], p.max[k]); } }
  return { of, parts: parts.map(({ tris, min, max }) => ({ tris, min, max })) };
}
export type Up = "z" | "y" | "x" | "-z" | "-y" | "-x";
export interface MeshInfo { up: Up; projection: "wrap" | "front"; parts: { i: number; tris: number; bottom: number; top: number; width: number }[] }
/** Works out which way a model stands, whether print should wrap it, and where each part sits. */
export function describeMesh(pos: Int16Array, idx: Uint32Array): MeshInfo {
  const { parts } = splitParts(pos, idx), size = meshSize(pos), main = parts[0], long = size.indexOf(Math.max(...size)), rest = size.filter((_, k) => k !== long);
  // Clearly tall things stand on their long side, narrow end up. Anything else follows the STL convention, Z up.
  let axis = 2, sign = 1;
  if (size[long] / Math.max(...rest) > 1.45) {
    axis = long; const [a, b] = [0, 1, 2].filter((k) => k !== axis), ca = (main.min[a] + main.max[a]) / 2, cb = (main.min[b] + main.max[b]) / 2, half = size[axis] * 30000; let lo = 0, hi = 0;
    for (let i = 0; i < pos.length; i += 3) { const h = pos[i + axis] / half, r = Math.hypot(pos[i + a] - ca, pos[i + b] - cb); if (h > 0.86) hi = Math.max(hi, r); else if (h < -0.86) lo = Math.max(lo, r); }
    if (hi > lo * 1.03) sign = -1;
  }
  const [a, b] = [0, 1, 2].filter((k) => k !== axis), wa = main.max[a] - main.min[a], wb = main.max[b] - main.min[b], H = size[axis] * 60000, r2 = (x: number) => Math.round(x * 100) / 100;
  return { up: `${sign < 0 ? "-" : ""}${"xyz"[axis]}` as Up, projection: Math.min(wa, wb) / Math.max(wa, wb) > 0.72 ? "wrap" : "front",
    parts: parts.map((p, i) => { const lo = p.min[axis] / H + 0.5, hi = p.max[axis] / H + 0.5; return { i, tris: p.tris, bottom: r2(sign > 0 ? lo : 1 - hi), top: r2(sign > 0 ? hi : 1 - lo), width: r2(Math.max(p.max[a] - p.min[a], p.max[b] - p.min[b]) / H) }; }) };
}
