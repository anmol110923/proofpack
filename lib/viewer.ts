import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { type Dims, drawSheets } from "./label";
import { decodeMesh, splitParts } from "./mesh";
import { weave } from "./sneaker";
import { hasLabel, type Spec } from "./spec";

const models = new Map<string, Promise<{ scene: THREE.Group; shadow: THREE.Texture }>>();
function loadModel(shape: string) {
  let p = models.get(shape);
  if (!p) {
    p = Promise.all([new GLTFLoader().loadAsync(`/models/${shape}.glb`), new THREE.TextureLoader().loadAsync(`/models/${shape}-shadow.png`)]).then(([g, shadow]) => ({ scene: g.scene, shadow }));
    p.catch(() => models.delete(shape));
    models.set(shape, p);
  }
  return p;
}

const uploads = new Map<string, Promise<ReturnType<typeof decodeMesh>>>();
function loadUpload(id: string) {
  let p = uploads.get(id);
  if (!p) {
    p = fetch(`/api/models/${id}`).then(async (r) => { if (!r.ok) throw new Error("This uploaded shape is missing."); return decodeMesh(await r.arrayBuffer()); });
    p.catch(() => uploads.delete(id)); uploads.set(id, p);
  }
  return p;
}
const UP: Record<Spec["modelUp"], [number, number, number]> = { z: [-90, 0, 0], y: [0, 0, 0], x: [0, 0, 90], "-z": [90, 0, 0], "-y": [180, 0, 0], "-x": [0, 0, -90] };
/** Stands an uploaded mesh up, scales it to the studio, works out where print lands and splits it into its parts. */
function fitUpload(m: ReturnType<typeof decodeMesh>, s: Spec) {
  const src = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(Float32Array.from(m.pos), 3)).setIndex(new THREE.BufferAttribute(m.idx, 1));
  const [rx, ry, rz] = UP[s.modelUp].map((d) => (d * Math.PI) / 180), { of, parts } = splitParts(m.pos, m.idx);
  src.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); src.applyMatrix4(new THREE.Matrix4().makeRotationY((s.modelTurn * Math.PI) / 180));
  src.computeBoundingBox();
  const b = src.boundingBox!, z = b.getSize(new THREE.Vector3()), k = Math.min(2.4 / z.y, 2.2 / z.x, 2.2 / z.z);
  // Centre on the biggest part, so a strap or handle never pushes the print off centre
  const main = new THREE.Box3(), v = new THREE.Vector3(), sp = src.getAttribute("position");
  for (let t = 0; t < of.length; t++) if (of[t] === 0) for (let c = 0; c < 3; c++) main.expandByPoint(v.fromBufferAttribute(sp, m.idx[t * 3 + c]));
  const ms = main.getSize(new THREE.Vector3());
  src.translate(-(main.min.x + main.max.x) / 2, -b.min.y, -(main.min.z + main.max.z) / 2); src.scale(k, k, k);
  const g = toCreasedNormals(src, 0.6), P = g.getAttribute("position").array as Float32Array, N = g.getAttribute("normal").array as Float32Array, n = P.length / 9, h = z.y * k, wrap = s.projection === "wrap", w = (wrap ? ms.x : z.x) * k, x0 = wrap ? 0 : ((b.min.x + b.max.x) / 2 - (main.min.x + main.max.x) / 2) * k;
  // 0 = label, 1 = back, 2 = plain body
  const kind = new Uint8Array(n), count = parts.map(() => [0, 0, 0]);
  for (let t = 0; t < n; t++) {
    const i = t * 9, ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], az = P[i + 5] - P[i + 2], bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], bz = P[i + 8] - P[i + 2];
    const ny = az * bx - ax * bz, nz = ax * by - ay * bx, len = Math.hypot(ay * bz - az * by, ny, nz) || 1;
    kind[t] = wrap ? (Math.abs(ny / len) > 0.8 ? 2 : 0) : nz / len > 0.3 ? 0 : nz / len < -0.3 ? 1 : 2; count[of[t]][kind[t]]++;
  }
  const out = count.map((c, q) => {
    const tot = c[0] + c[1] + c[2]; return { q, p: new Float32Array(tot * 9), n: new Float32Array(tot * 9), uv: new Float32Array(tot * 6), at: [0, c[0], c[0] + c[1]], c, base: new THREE.Vector3() };
  });
  for (let t = 0; t < n; t++) {
    const r = out[of[t]], o = r.at[kind[t]]++, us = [0, 0, 0], uv = r.uv;
    r.p.set(P.subarray(t * 9, t * 9 + 9), o * 9); r.n.set(N.subarray(t * 9, t * 9 + 9), o * 9);
    for (let c = 0; c < 3; c++) {
      const x = P[t * 9 + c * 3], y = P[t * 9 + c * 3 + 1], zz = P[t * 9 + c * 3 + 2];
      us[c] = wrap ? 0.5 + Math.atan2(x, zz) / (2 * Math.PI) : kind[t] === 1 ? 0.5 - (x - x0) / w : 0.5 + (x - x0) / w;
      uv[o * 6 + c * 2 + 1] = 1 - y / h;
    }
    // A triangle crossing the seam at the back would otherwise smear the whole label across itself
    if (wrap && Math.max(...us) - Math.min(...us) > 0.5) for (let c = 0; c < 3; c++) if (us[c] < 0.5) us[c] += 1;
    for (let c = 0; c < 3; c++) uv[o * 6 + c * 2] = us[c];
  }
  const band = printBand(out[0].p, h, wrap); // before the parts are re-centred below
  const pieces = out.map((r) => {
    const geo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(r.p, 3)).setAttribute("normal", new THREE.BufferAttribute(r.n, 3)).setAttribute("uv", new THREE.BufferAttribute(r.uv, 2));
    geo.addGroup(0, r.c[0] * 3, 0); geo.addGroup(r.c[0] * 3, r.c[1] * 3, 1); geo.addGroup((r.c[0] + r.c[1]) * 3, r.c[2] * 3, 2);
    // Each part turns and drags about its own middle
    geo.computeBoundingBox(); const base = geo.boundingBox!.getCenter(new THREE.Vector3()); geo.translate(-base.x, -base.y, -base.z);
    return { geo, base };
  });
  src.dispose(); g.dispose();
  return { pieces, dims: { w, h, d: wrap ? w : z.z * k, band } as Dims, foot: { w: z.x * k, h, d: z.z * k } as Dims };
}
/** Contact shading: darkens creases and places where parts sit close together. Measured on a coarse grid, so it takes a fraction of a second. */
function contact(meshes: THREE.Mesh[]) {
  const box = new THREE.Box3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nn = new THREE.Vector3();
  for (const m of meshes) { m.updateMatrix(); if (m.visible) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrix)); } }
  const size = box.getSize(new THREE.Vector3()), q = Math.max(size.x, size.y, size.z) / 150, X = Math.ceil(size.x / q) + 3, Y = Math.ceil(size.y / q) + 3, Z = Math.ceil(size.z / q) + 3, grid = new Uint8Array(X * Y * Z), o = box.min;
  const cell = (x: number, y: number, z: number) => { const i = Math.floor((x - o.x) / q) + 1, j = Math.floor((y - o.y) / q) + 1, k = Math.floor((z - o.z) / q) + 1; return i < 0 || j < 0 || k < 0 || i >= X || j >= Y || k >= Z ? -1 : i + X * (j + Y * k); };
  for (const m of meshes) {
    if (!m.visible) continue; const p = m.geometry.getAttribute("position");
    for (let t = 0; t < p.count; t += 3) {
      a.fromBufferAttribute(p, t).applyMatrix4(m.matrix); b.fromBufferAttribute(p, t + 1).applyMatrix4(m.matrix); c.fromBufferAttribute(p, t + 2).applyMatrix4(m.matrix);
      const st = Math.min(400, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / (q * 0.7)));
      for (let i = 0; i <= st; i++) for (let j = 0; j <= st - i; j++) { const u = i / st || 0, v = j / st || 0, w = 1 - u - v, g = cell(a.x * w + b.x * u + c.x * v, a.y * w + b.y * u + c.y * v, a.z * w + b.z * u + c.z * v); if (g >= 0) grid[g] = 1; }
    }
  }
  const R = 26, STEPS = 9, dirs = Array.from({ length: R }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / R, r = Math.sqrt(1 - y * y), f = i * 2.39996; return [r * Math.cos(f), y, r * Math.sin(f)]; });
  for (const m of meshes) {
    const p = m.geometry.getAttribute("position"), N = m.geometry.getAttribute("normal"), col = new Float32Array(p.count * 3).fill(1), seen = new Map<string, number>();
    if (m.visible) for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i).applyMatrix4(m.matrix); nn.fromBufferAttribute(N, i).transformDirection(m.matrix);
      const key = `${Math.round(a.x * 400)},${Math.round(a.y * 400)},${Math.round(a.z * 400)},${Math.round(nn.x * 3)},${Math.round(nn.y * 3)},${Math.round(nn.z * 3)}`; let sky = seen.get(key);
      if (sky === undefined) {
        // Some STLs have parts turned inside out, so measure both ways and keep the open side
        let best = 0;
        for (const f of [1, -1]) {
          let open = 0, all = 0;
          for (const [dx, dy, dz] of dirs) {
            const cos = f * (dx * nn.x + dy * nn.y + dz * nn.z); if (cos < 0.18) continue; all += cos; let free = 1;
            for (let k = 0; k < STEPS; k++) { const d = q * (1.2 + k * 1.7), e = f * q * 1.9, g = cell(a.x + nn.x * e + dx * d, a.y + nn.y * e + dy * d, a.z + nn.z * e + dz * d); if (g >= 0 && grid[g]) { free = k / STEPS; break; } }
            open += cos * free;
          }
          best = Math.max(best, all ? open / all : 1); if (best > 0.9) break;
        }
        sky = Math.pow(Math.max(0.14, best), 1.15); seen.set(key, sky);
      }
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = sky;
    }
    m.geometry.setAttribute("color", new THREE.BufferAttribute(col, 3));
  }
}
/** Finds the largest upright rectangle inside the outline, so print avoids necks, handles and tapers. */
function printBand(P: Float32Array, h: number, round: boolean) {
  const B = 48, half = new Float32Array(B);
  for (let i = 0; i < P.length; i += 9) for (let e = 0; e < 3; e++) {
    const a = i + e * 3, b = i + ((e + 1) % 3) * 3, r = (k: number) => (round ? Math.hypot(P[k], P[k + 2]) : Math.abs(P[k]));
    const ya = (P[a + 1] / h) * B, yb = (P[b + 1] / h) * B, ra = r(a), rb = r(b), lo = Math.max(0, Math.floor(Math.min(ya, yb))), hi = Math.min(B - 1, Math.floor(Math.max(ya, yb)));
    for (let k = lo; k <= hi; k++) { const t = Math.abs(yb - ya) < 1e-6 ? 0 : Math.min(1, Math.max(0, (k + 0.5 - ya) / (yb - ya))); half[k] = Math.max(half[k], ra + (rb - ra) * t); }
  }
  let best = { y0: 0, y1: h, w: 0 }, top = 0;
  for (let i = 0; i < B; i++) { let w = Infinity; for (let j = i; j < B; j++) { w = Math.min(w, half[j]); const area = w * (j - i + 1); if (area > top) { top = area; best = { y0: (i / B) * h, y1: ((j + 1) / B) * h, w: w * 2 }; } } }
  return best;
}
/** Uploaded shapes have no baked shadow, so paint a soft one to fit their footprint. */
function blob(d: Dims) {
  const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d")!;
  x.fillStyle = "#fff"; x.fillRect(0, 0, 256, 256); x.translate(128, 128); const spread = 0.62, rw = d.w / 2 + spread, rd = d.d / 2 + spread; x.scale(Math.min(1, rw / 2.5), Math.min(1, rd / 2.5));
  // Darkest right at the edge that touches the floor, then a long soft fade
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 128), edge = Math.min(0.9, 1 - spread / Math.max(rw, rd)); g.addColorStop(0, "#8a8a8a"); g.addColorStop(edge * 0.94, "#8a8a8a");
  for (let i = 0; i <= 12; i++) { const u = i / 12, v = Math.round(255 - 78 * Math.pow(1 - u, 2.6)); g.addColorStop(edge + (1 - edge) * u, `rgb(${v},${v},${v})`); }
  x.fillStyle = g; x.beginPath(); x.arc(0, 0, 128, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** A pool of light behind the product that fades to the exact backdrop colour at the edges. */
function glow(hex: string) {
  const cv = document.createElement("canvas"); cv.width = cv.height = 512; const x = cv.getContext("2d")!, base = new THREE.Color(hex), hot = base.clone().lerp(new THREE.Color("#ffffff"), 0.3);
  const g = x.createRadialGradient(256, 235, 0, 256, 235, 256); for (let i = 0; i <= 10; i++) { const t = i / 10; g.addColorStop(t, `#${hot.clone().lerp(base, t * t * (3 - 2 * t)).getHexString()}`); }
  x.fillStyle = `#${base.getHexString()}`; x.fillRect(0, 0, 512, 512); x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const LIGHT = {
  softbox: { key: 0xffffff, keyI: 0.35, env: 0.85, pos: [1.2, 6.5, 4.2], shadow: 0 }, // one tall softbox does the work
  studio: { key: 0xffffff, keyI: 2.3, env: 0.98, pos: [-3, 5, 4], shadow: 0.2 },
  warm: { key: 0xffd9a8, keyI: 3.3, env: 0.8, pos: [-4.5, 3.4, 2.6], shadow: 0.3 },
  dramatic: { key: 0xffffff, keyI: 4.4, env: 0.34, pos: [4.2, 4.2, 1.4], shadow: 0.42 },
} as const;
const FINISH = {
  matte: { roughness: 0.74, metalness: 0, clearcoat: 0 }, satin: { roughness: 0.44, metalness: 0, clearcoat: 0.12 },
  gloss: { roughness: 0.24, metalness: 0, clearcoat: 1 }, metallic: { roughness: 0.3, metalness: 0.88, clearcoat: 0.25 }, powder: { roughness: 0.4, metalness: 0, clearcoat: 0 },
} as const;

/** Fine pebbled grain, like powder-coated steel. Tiles in both directions. */
function powder() {
  const n = 512, cv = document.createElement("canvas"); cv.width = cv.height = n; const x = cv.getContext("2d")!; x.fillStyle = "#808080"; x.fillRect(0, 0, n, n);
  let r = 9; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 5200; i++) {
    const a = rnd() * n, b = rnd() * n, q = 4 + rnd() * 6, v = rnd() > 0.5 ? 255 : 0;
    for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) { const X = a + dx, Y = b + dy; if (X < -q || Y < -q || X > n + q || Y > n + q) continue; const g = x.createRadialGradient(X, Y, 0, X, Y, q); g.addColorStop(0, `rgba(${v},${v},${v},.42)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); x.fillStyle = g; x.fillRect(X - q, Y - q, q * 2, q * 2); }
  }
  return cv;
}
/** A photographer's softbox set-up, used for reflections. */
function softboxes(r: THREE.WebGLRenderer) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: 0x8e9296, side: THREE.BackSide })));
  const box = (x: number, y: number, z: number, w: number, h: number, i: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 1, 0); s.add(m);
  };
  box(-9, 4, 5, 5, 12, 5); box(9, 4, 3, 3, 12, 3.4); box(0, 12, 0, 12, 9, 3); box(0, 3, -12, 14, 5, 1.6); box(-3, -8, 4, 18, 12, 0.25);
  const g = new THREE.PMREMGenerator(r), t = g.fromScene(s, 0.02).texture; g.dispose();
  return t;
}

/** Drinkware set-up: one tall softbox near the camera, dark flags either side and thin rim strips, so a plain cylinder reads as round. */
function drinkware(r: THREE.WebGLRenderer) {
  const s = new THREE.Scene(), shell = new THREE.SphereGeometry(20, 64, 32), P = shell.getAttribute("position"), col = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 20, v = y < -0.15 ? 0.5 : 0.3 + Math.max(0, y) * 0.3; col.fill(v, i * 3, i * 3 + 3); }
  shell.setAttribute("color", new THREE.BufferAttribute(col, 3)); s.add(new THREE.Mesh(shell, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  // [degrees from the front, half width, bottom, top, brightness], with soft edges like a real diffuser
  const strip = (deg: number, half: number, y0: number, y1: number, i: number) => {
    const n = 24; for (let k = 0; k < n; k++) {
      const t = ((k + 0.5) / n) * 2 - 1, a = ((deg + t * half) * Math.PI) / 180, e = i * Math.pow(Math.cos((t * Math.PI) / 2), 1.3), w = (2 * half * Math.PI * 11) / 180 / n;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.04, y1 - y0), new THREE.MeshBasicMaterial({ color: new THREE.Color(e, e, e), side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      m.position.set(Math.sin(a) * 11, (y0 + y1) / 2, Math.cos(a) * 11); m.lookAt(0, (y0 + y1) / 2, 0); s.add(m);
    }
  };
  strip(33, 19, -5, 15, 7.5); strip(-118, 13, -4, 14, 5); strip(150, 11, -4, 14, 4);
  const g = new THREE.PMREMGenerator(r), t = g.fromScene(s, 0.012).texture; g.dispose();
  return t;
}

export type Picked = number | "all" | null;
/** What the editor hears about while parts are being moved by hand. */
export interface Mover { pick: (p: Picked) => void; part: (i: number, at: { x: number; y: number; z: number }) => void; model: (at: { x: number; y: number; z: number }) => void }
export class Viewer {
  r: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(26, 1, 0.1, 60); controls?: OrbitControls;
  private key = new THREE.DirectionalLight(); private keyPos = new THREE.Vector3(-3, 5, 4); private model?: THREE.Group; private mats = new Map<string, THREE.MeshPhysicalMaterial>();
  private ao = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ blending: THREE.MultiplyBlending, premultipliedAlpha: true, toneMapped: false, depthWrite: false }));
  private floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.2, depthWrite: false }));
  private seq = 0; private raf = 0; private shape = ""; private ro?: ResizeObserver; private dead = false; private dirty = true; private k = 1; private ty = 1.16; private dims?: Dims; private spec?: Spec; private pose = "";
  private gizmo?: TransformControls; private frameBox = new THREE.Box3Helper(new THREE.Box3(), 0x1668dc); private mover?: Mover; private picked: Picked = null; private down = [0, 0]; private dragging = false;

  constructor(public canvas: HTMLCanvasElement, private o: { interactive?: boolean; spin?: boolean; texScale?: number } = {}) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: !o.interactive });
    this.r.toneMapping = THREE.NeutralToneMapping;
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap;
    this.scene.environment = softboxes(this.r);
    this.key.castShadow = true; this.key.shadow.mapSize.set(1024, 1024); this.key.shadow.radius = 9; this.key.shadow.normalBias = 0.03;
    Object.assign(this.key.shadow.camera, { left: -3, right: 3, top: 3.5, bottom: -2, near: 0.5, far: 16 });
    this.key.target.position.set(0, 1, 0);
    this.ao.rotation.x = this.floor.rotation.x = -Math.PI / 2; this.ao.position.y = 0.001; this.floor.position.y = 0.002; this.floor.receiveShadow = true;
    this.ao.renderOrder = -2; this.floor.renderOrder = -1;
    this.scene.add(this.key, this.key.target, this.ao, this.floor);
    this.cam.position.set(1.9, 1.75, 6.4); this.cam.lookAt(0, 1.16, 0);
    if (o.interactive) {
      const c = (this.controls = new OrbitControls(this.cam, canvas));
      c.target.set(0, 1.16, 0); c.enableDamping = true; c.enablePan = false; c.minDistance = 3.4; c.maxDistance = 13; c.minPolarAngle = 0.35; c.maxPolarAngle = 1.56;
      c.autoRotate = !!o.spin && !matchMedia("(prefers-reduced-motion: reduce)").matches; c.autoRotateSpeed = 1.1;
      c.addEventListener("start", () => { c.autoRotate = false; }); c.addEventListener("change", () => { this.dirty = true; }); c.update(); canvas.style.touchAction = "pan-y"; // sideways drags turn the pack, vertical ones still scroll the page
      this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas.parentElement!); this.resize();
      const tick = () => { this.raf = requestAnimationFrame(tick); c.update(); if (this.dirty) { this.dirty = false; this.light(); this.r.render(this.scene, this.cam); } };
      tick();
    }
  }
  private resize() {
    const p = this.canvas.parentElement!, w = p.clientWidth, h = p.clientHeight;
    if (!w || !h) return;
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2)); this.r.setSize(w, h, false); this.aim(w / h); this.closer();
  }
  private aim(a: number) { this.cam.aspect = a; this.cam.fov = a < 0.86 ? (2 * Math.atan(Math.tan((13 * Math.PI) / 180) * (0.86 / a)) * 180) / Math.PI : 26; this.cam.updateProjectionMatrix(); this.dirty = true; }
  private mat(n: string) { let m = this.mats.get(n); if (!m) { m = new THREE.MeshPhysicalMaterial({ name: n }); this.mats.set(n, m); } return m; }

  /** Turns hand-moving on or off. Click a part to pick it, then drag its arrows. */
  setMover(m: Mover | null) {
    this.mover = m ?? undefined; if (!m) { this.select(null); return; }
    if (this.gizmo || !this.controls) return;
    const g = (this.gizmo = new TransformControls(this.cam, this.canvas)); g.setSize(0.75); this.scene.add(g.getHelper(), this.frameBox); this.frameBox.visible = false;
    g.addEventListener("change", () => { this.dirty = true; });
    g.addEventListener("objectChange", () => this.outline());
    g.addEventListener("dragging-changed", (e) => { this.dragging = !!e.value; this.controls!.enabled = !e.value; if (!e.value) this.commit(); });
    this.canvas.addEventListener("pointerdown", (e) => { this.down = [e.clientX, e.clientY]; });
    this.canvas.addEventListener("pointerup", (e) => {
      if (!this.mover || !this.model || this.dragging || g.axis || Math.hypot(e.clientX - this.down[0], e.clientY - this.down[1]) > 5) return;
      const r = this.canvas.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.cam);
      const hit = ray.intersectObjects(this.model.children.filter((o) => o.visible), false)[0]; this.mover.pick(hit ? (hit.object.userData.part as number) : null);
    });
  }
  select(p: Picked) {
    this.picked = p; const o = p === "all" ? this.model : p === null ? undefined : this.model?.children.find((x) => x.userData.part === p && x.visible);
    if (this.gizmo) { if (o && this.mover) this.gizmo.attach(o); else this.gizmo.detach(); } this.outline();
  }
  private outline() { const o = this.gizmo?.object; this.frameBox.visible = !!o; if (o) this.frameBox.box.setFromObject(o).expandByScalar(0.015); this.dirty = true; }
  private commit() {
    const o = this.gizmo?.object, h = this.dims?.h; if (!o || !h || !this.spec || !this.mover) return; const r = (x: number) => Math.round(Math.max(-2, Math.min(2, x)) * 1000) / 1000;
    if (o === this.model) { const c = (x: number, lo: number) => Math.max(lo, Math.min(1, x)); return this.mover.model({ x: r(c(o.position.x / h, -1)), y: r(c((o.position.y - (o.userData.lift ?? 0)) / h, 0)), z: r(c(o.position.z / h, -1)) }); }
    const i = o.userData.part as number, at = o.position.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, -o.rotation.y).sub(o.userData.base).divideScalar(h);
    this.mover.part(i, { x: r(at.x), y: r(at.y), z: r(at.z) });
  }
  /** Puts every part of an uploaded shape where the design says, in its own colour. */
  private arrange(s: Spec) {
    const g = this.model!, h = this.dims!.h, f = FINISH[s.finish], printed = ["label", "back", "body"].map((x) => this.mat(x));
    for (const o of g.children as THREE.Mesh[]) {
      const p = s.parts.find((x) => x.i === o.userData.part), turn = ((p?.turn ?? 0) * Math.PI) / 180;
      o.visible = !p?.hide; o.position.copy(o.userData.base).add(new THREE.Vector3(p?.x ?? 0, p?.y ?? 0, p?.z ?? 0).multiplyScalar(h)).applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn); o.rotation.y = turn;
      if (p?.color) { const m = this.mat(`part ${p.i}`); Object.assign(m, s.finish === "powder" ? { roughness: 0.42, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.3 } : f, { side: THREE.DoubleSide, vertexColors: true }).color.set(p.color); o.material = m; } else o.material = printed;
    }
    const pose = JSON.stringify(s.parts.map((p) => [p.i, p.x, p.y, p.z, p.turn, p.hide])); if (pose !== this.pose || !(g.children[0] as THREE.Mesh).geometry.getAttribute("color")) { contact(g.children as THREE.Mesh[]); this.pose = pose; }
    g.rotation.z = (-s.modelTilt * Math.PI) / 180; g.position.set(0, 0, 0); g.updateMatrixWorld(true);
    const lift = s.modelTilt ? -new THREE.Box3().setFromObject(g, true).min.y : 0; g.userData.lift = lift; g.position.set(s.modelX * h, lift + s.modelY * h, s.modelZ * h); g.updateMatrixWorld(true);
    this.ao.position.set(g.position.x, 0.001, g.position.z); this.ao.visible = s.modelY < 0.02 && Math.abs(s.modelTilt) < 6;
  }

  /** Redraws the label and materials. If a newer call starts first, the older one is dropped. */
  async show(s: Spec) {
    const n = ++this.seq;
    const custom = s.shape === "custom", key = custom ? [s.modelId, s.modelUp, s.modelTurn, s.projection].join("|") : s.shape;
    let scene: THREE.Group, shadow: THREE.Texture, dims = this.dims;
    if (custom && key !== this.shape) {
      const mesh = await loadUpload(s.modelId); if (n !== this.seq || this.dead) return;
      const f = fitUpload(mesh, s); dims = f.dims;
      scene = new THREE.Group(); f.pieces.forEach((x, i) => { const o = new THREE.Mesh(x.geo, ["label", "back", "body"].map((k) => this.mat(k))); o.userData = { part: i, base: x.base }; o.position.copy(x.base); scene.add(o); }); shadow = blob(f.dims);
    } else if (!custom) ({ scene, shadow } = await loadModel(s.shape));
    const { maps: sheets, relief } = await drawSheets(s, this.o.texScale, dims);
    if (n !== this.seq || this.dead) return;
    if (this.shape !== key) {
      if (this.model) this.scene.remove(this.model);
      if (this.shape.includes("|")) this.model?.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      const size = new THREE.Box3().setFromObject(scene!).getSize(new THREE.Vector3()), first = !custom || this.shape.split("|")[0] !== s.modelId;
      this.dims = custom ? dims : undefined;
      this.gizmo?.detach(); this.pose = "";
      this.model = custom ? scene! : scene!.clone(true); this.ao.position.set(0, 0.001, 0); this.ao.visible = true;
      this.model.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; if (!Array.isArray(o.material)) o.material = this.mat(o.material.name); } });
      this.scene.add(this.model); this.shape = key; if (this.picked === "all" || !custom) this.picked = custom ? this.picked : null;
      this.k = Math.max(size.y / 2.5, size.x / 2.05, 0.5); this.ty = size.y * 0.465; if (first) this.frame();
      for (const x of ["label", "back", "body"]) this.mat(x).side = custom ? THREE.DoubleSide : THREE.FrontSide;
      const am = this.ao.material as THREE.MeshBasicMaterial; am.map = shadow!; am.needsUpdate = true;
    }
    this.spec = s;
    if (custom) {
      const fresh = this.pose === ""; this.arrange(s); this.select(this.picked);
      // Open on a view that fits every part, including any that were moved
      if (fresh && (s.parts.length || s.modelTilt || s.modelY)) { const b = new THREE.Box3(); this.model!.children.forEach((o) => { if (o.visible) b.expandByObject(o); }); const k = Math.max(b.max.y / 2.5, (Math.max(b.max.x, -b.min.x) * 2) / 2.05, 0.5); if (k > this.k * 1.02) { this.k = k; this.ty = b.max.y * 0.465; this.frame(); } }
    }
    const v = this.model!.getObjectByName("valve"); if (v) v.visible = s.valve;
    this.model!.traverse((o) => { if (s.shape === "sneaker" && /^(comet|piping)/.test(o.name)) o.visible = s.sidePatch; });
    const f = FINISH[s.finish], paper = hasLabel(s) ? FINISH.satin : f;
    const aniso = this.r.capabilities.getMaxAnisotropy();
    for (const [k, cv] of Object.entries(sheets) as [string, HTMLCanvasElement][]) {
      const m = this.mat(k), t = new THREE.CanvasTexture(cv);
      t.flipY = false; if (custom) t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
      m.map?.dispose(); m.map = t; m.bumpMap?.dispose(); m.bumpMap = null; Object.assign(m, paper);
      m.transparent = s.shape === "perfume"; m.depthWrite = !m.transparent;
      const rc = relief?.[k]; if (rc) { m.bumpMap = new THREE.CanvasTexture(rc); m.bumpMap.flipY = false; m.bumpMap.anisotropy = aniso; m.bumpScale = 5; }
      m.needsUpdate = true;
    }
    Object.assign(this.mat("body"), f).color.set(s.packColor);
    Object.assign(this.mat("accent"), FINISH.satin).color.set(s.accentColor);
    Object.assign(this.mat("metal"), { roughness: 0.26, metalness: 1 }).color.set("#D5D8DB");
    this.coat(s);
    if (s.shape === "sneaker") this.shoe(s);
    if (s.shape === "perfume") this.glass(s);
    const L = LIGHT[s.lighting];
    this.key.color.set(L.key); this.key.intensity = L.keyI; this.keyPos.set(...(L.pos as [number, number, number]));
    this.light();
    this.scene.environmentIntensity = L.env; (this.floor.material as THREE.ShadowMaterial).opacity = L.shadow;
    const old = this.scene.background; if (old instanceof THREE.Texture) old.dispose();
    this.scene.background = s.lighting === "dramatic" ? glow(s.backdrop) : new THREE.Color(s.backdrop); this.dirty = true;
  }
  private grain?: HTMLCanvasElement; private rooms: { pack?: THREE.Texture; soft?: THREE.Texture } = {};
  /** Softbox reflections, powder-coat grain and contact shading. Packs share these materials, so each is also taken off again. */
  private coat(s: Spec) {
    const shaded = s.shape === "flask" || s.shape === "custom", soft = s.lighting === "softbox", on = s.finish === "powder" && !hasLabel(s) && s.shape !== "sneaker" && s.shape !== "perfume";
    this.rooms.pack ??= this.scene.environment!; if (soft) this.rooms.soft ??= drinkware(this.r);
    this.scene.environment = soft ? this.rooms.soft! : this.rooms.pack;
    for (const n of ["body", "label", "back", "accent", "foot"]) { const m = this.mat(n), want = shaded && (n !== "accent" || s.shape === "flask"); if (m.vertexColors !== want) { m.vertexColors = want; m.needsUpdate = true; } }
    if (s.shape === "flask") { Object.assign(this.mat("foot"), { roughness: 0.5, metalness: 0.4 }).color.set("#17191A"); Object.assign(this.mat("accent"), { roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3 }); }
    const d = this.dims, tile = 0.127, around = d ? (s.projection === "wrap" ? Math.PI * d.w : d.w) : 2.16, tall = d?.h ?? 1.83;
    for (const n of ["body", "label", "back"]) {
      const m = this.mat(n); if (m.bumpMap) { m.bumpMap.dispose(); m.bumpMap = null; m.needsUpdate = true; } m.ior = on ? 1.85 : 1.5; if (!on || (n === "body" && !shaded)) continue; // other packs have no print map on their necks
      this.grain ??= powder(); const t = (m.bumpMap = new THREE.CanvasTexture(this.grain)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, Math.round(around / tile)), Math.max(1, Math.round(tall / tile))); t.anisotropy = 8; m.bumpScale = 0.48; m.needsUpdate = true;
    }
  }
  private shoe(s: Spec) {
    const lace = this.mat("lace"); if (!lace.bumpMap) { const t = new THREE.CanvasTexture(weave()); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 6); lace.bumpMap = t; lace.bumpScale = 2; lace.needsUpdate = true; }
    Object.assign(lace, { roughness: 0.9 }).color.set(s.laceColor || s.packColor);
    const lin = this.mat("lining"); if (!lin.bumpMap) { const t = new THREE.CanvasTexture(weave()); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(26, 26); lin.bumpMap = t; lin.bumpScale = 0.8; lin.needsUpdate = true; }
    Object.assign(lin, { roughness: 0.96, sheen: 0.25, sheenRoughness: 0.7 }).color.set(s.liningColor || s.packColor);
    Object.assign(this.mat("text"), { roughness: 0.6 }).color.set(s.pipingColor || s.textColor); Object.assign(this.mat("dark"), { roughness: 1 }).color.set("#2a2a2c");
    this.mat("lining").side = this.mat("accent").side = THREE.DoubleSide; Object.assign(this.mat("accent"), { roughness: 0.7, clearcoat: 0 });
  }
  /** Thick tinted glass round a lit cavity of perfume. */
  private glass(s: Spec) {
    const c = new THREE.Color(s.packColor), g = this.mat("glass");
    Object.assign(g, { roughness: 0.05, metalness: 0, transmission: 1, thickness: 0.35, ior: 1.46, attenuationDistance: 1.1, clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 1 });
    g.attenuationColor.copy(c); g.color.copy(c).lerp(new THREE.Color("#ffffff"), 0.55);
    const l = this.mat("liquid"), cv = document.createElement("canvas"); cv.width = 128; cv.height = 256; const x = cv.getContext("2d")!, hot = c.clone().lerp(new THREE.Color("#ffffff"), 0.16);
    const r = x.createRadialGradient(72, 104, 8, 66, 124, 170); r.addColorStop(0, `#${hot.getHexString()}`); r.addColorStop(0.45, `#${c.getHexString()}`); r.addColorStop(1, `#${c.clone().multiplyScalar(0.42).getHexString()}`);
    x.fillStyle = r; x.fillRect(0, 0, 128, 256); const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace;
    l.map?.dispose(); l.map = t; l.emissiveMap = t; l.emissive.set("#ffffff"); l.emissiveIntensity = 2.1; l.roughness = 0.35; l.needsUpdate = true;
    Object.assign(this.mat("accent"), { roughness: 0.42, metalness: 0, clearcoat: 0.25 });
  }
  /** Turns the lights with the camera, so it feels like turning the pack in a fixed studio and the back is never dark. */
  private light() {
    const a = this.controls ? this.controls.getAzimuthalAngle() - Math.atan2(1.9, 6.4) : 0;
    this.key.position.copy(this.keyPos).applyAxisAngle(THREE.Object3D.DEFAULT_UP, a); this.scene.environmentRotation.y = a;
  }
  /** Shoes are wider than tall, so a wide view can move in closer. */
  private closer() { const a = this.cam.aspect; if (this.shape === "sneaker" && a > 0.95) { this.cam.fov = Math.max(15.5, (26 * 0.95) / a); this.cam.updateProjectionMatrix(); this.dirty = true; } }
  /** Points the camera so short jars and tall bottles both fill the view. */
  private frame(x = 1.9, y = 0.59, z = 6.4) {
    this.aim(this.cam.aspect); this.closer();
    this.cam.position.set(x * this.k, this.ty + y * this.k, z * this.k); this.cam.lookAt(0, this.ty, 0);
    if (this.controls) { this.controls.target.set(0, this.ty, 0); this.controls.minDistance = 3.4 * this.k; this.controls.maxDistance = 13 * this.k; this.controls.update(); }
    this.dirty = true;
  }
  face(side: "front" | "back" | "angle") {
    if (!this.controls) return;
    this.controls.autoRotate = false;
    side === "angle" ? this.frame() : this.frame(0, 0.14, side === "back" ? -6.7 : 6.7);
  }
  /** Renders at any size, regardless of how big the window is. */
  snap(w: number, h: number, type = "image/png") {
    const ratio = this.r.getPixelRatio(), size = this.r.getSize(new THREE.Vector2());
    const tools = [this.gizmo?.getHelper(), this.frameBox].filter((o) => o?.visible); tools.forEach((o) => { o!.visible = false; });
    this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.aim(w / h); this.r.render(this.scene, this.cam); tools.forEach((o) => { o!.visible = true; });
    const url = this.canvas.toDataURL(type, 0.9);
    this.r.setPixelRatio(ratio); this.r.setSize(size.x, size.y, false); this.aim(size.x / size.y || 1);
    return url;
  }
  dispose() {
    this.dead = true; cancelAnimationFrame(this.raf); this.ro?.disconnect(); this.controls?.dispose();
    this.mats.forEach((m) => { m.map?.dispose(); m.bumpMap?.dispose(); m.dispose(); }); this.scene.environment?.dispose(); this.rooms.pack?.dispose(); this.rooms.soft?.dispose(); this.gizmo?.dispose(); this.r.dispose();
  }
}

// One hidden renderer draws every thumbnail in turn, because browsers cap how many 3D canvases can be open
let thumb: Viewer | undefined, queue: Promise<unknown> = Promise.resolve();
const thumbs = new Map<string, string>();
export function thumbnail(cacheKey: string, s: Spec): Promise<string> {
  const job = queue.then(async () => {
    const hit = thumbs.get(cacheKey); if (hit) return hit;
    thumb ??= new Viewer(document.createElement("canvas"), { texScale: 0.5 });
    await thumb.show(s);
    const u = thumb.snap(560, 640, "image/jpeg"); thumbs.set(cacheKey, u); return u;
  });
  queue = job.catch(() => {});
  return job;
}
