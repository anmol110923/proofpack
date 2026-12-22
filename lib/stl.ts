import * as THREE from "three";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { encodeMesh, MAX_TRIS } from "./mesh";

/** Collapses edges where the surface is flattest, so curves stay smooth and separate parts never fuse. */
async function simplify(pos: Float32Array, idx: Uint32Array) {
  const { MeshoptSimplifier: M } = await import("meshoptimizer/simplifier"); await M.ready;
  let out = idx; for (const err of [0.0004, 0.001, 0.003, 0.01, 0.05]) { [out] = M.simplify(idx, pos, 3, MAX_TRIS * 3, err); if (out.length <= MAX_TRIS * 3) break; }
  if (out.length > MAX_TRIS * 3) throw new Error("That STL is too detailed to simplify. Export it at a lower resolution and try again.");
  const to = new Map<number, number>(), p: number[] = [], ix = new Uint32Array(out.length);
  out.forEach((v, i) => { let k = to.get(v); if (k === undefined) { k = to.size; to.set(v, k); p.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); } ix[i] = k; });
  return { pos: p, idx: ix };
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
  if (before > MAX_TRIS) ({ pos, idx } = await simplify(Float32Array.from(pos), Uint32Array.from(idx)));
  return { data: encodeMesh(pos, idx), reducedFrom: before > MAX_TRIS ? before : 0 };
}
