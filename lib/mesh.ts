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
/** Roughly as deep as it is wide when standing up (Z up, the STL convention): wrap the label. Otherwise print on the front. */
export const suggestProjection = ([x, y]: number[]) => (Math.min(x, y) / Math.max(x, y) > 0.72 ? "wrap" : "front") as "wrap" | "front";
