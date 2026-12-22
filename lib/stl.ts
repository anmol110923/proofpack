import * as THREE from "three";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { encodeMesh, MAX_TRIS } from "./mesh";

/** Snaps vertices to a grid and drops triangles that collapse. Fast, and even across the whole model. */
function cluster(pos: ArrayLike<number>, idx: ArrayLike<number>, cell: number) {
  const seen = new Map<string, number>(), sum: number[] = [], n: number[] = [], to = new Uint32Array(pos.length / 3);
  for (let i = 0; i < to.length; i++) {
    const k = `${Math.floor(pos[i * 3] / cell)},${Math.floor(pos[i * 3 + 1] / cell)},${Math.floor(pos[i * 3 + 2] / cell)}`;
    let j = seen.get(k); if (j === undefined) { j = n.length; seen.set(k, j); n.push(0); sum.push(0, 0, 0); }
    to[i] = j; n[j]++; for (let a = 0; a < 3; a++) sum[j * 3 + a] += pos[i * 3 + a];
  }
  const out: number[] = [];
  for (let t = 0; t < idx.length; t += 3) { const a = to[idx[t]], b = to[idx[t + 1]], c = to[idx[t + 2]]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  return { pos: sum.map((v, i) => v / n[Math.floor(i / 3)]), idx: out };
}

export async function readStl(file: File): Promise<{ data: ArrayBuffer; reducedFrom: number }> {
  if (!/\.stl$/i.test(file.name)) throw new Error("Choose a file that ends in .stl.");
  if (file.size > 80e6) throw new Error("That STL is over 80 MB. Export it at a lower resolution and try again.");
  let g: THREE.BufferGeometry;
  try { g = new STLLoader().parse(await file.arrayBuffer()); } catch { throw new Error("That file couldn’t be read as an STL. Try exporting it again."); }
  const raw = g.getAttribute("position");
  if (!raw || raw.count < 12) throw new Error("That STL has no 3D shape in it. Try exporting it again.");
  for (let i = 0; i < raw.array.length; i++) if (!Number.isFinite(raw.array[i])) throw new Error("That STL contains broken coordinates. Try exporting it again.");
  g.deleteAttribute("normal"); g.computeBoundingBox();
  const size = g.boundingBox!.getSize(new THREE.Vector3()), span = Math.max(size.x, size.y, size.z);
  if (!(span > 0) || Math.min(size.x, size.y, size.z) / span < 1e-4) throw new Error("That STL is completely flat. A mockup needs a solid shape.");
  const w = mergeVertices(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(raw.array, 3)), span * 1e-5);
  let pos: ArrayLike<number> = w.getAttribute("position").array, idx: ArrayLike<number> = w.index!.array;
  const before = idx.length / 3;
  if (before > MAX_TRIS) { const p0 = pos, i0 = idx; for (let cell = span / 420; idx.length / 3 > MAX_TRIS; cell *= 1.2) ({ pos, idx } = cluster(p0, i0, cell)); }
  return { data: encodeMesh(pos, idx), reducedFrom: before > MAX_TRIS ? before : 0 };
}
