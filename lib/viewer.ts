import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { type Dims, drawSheets } from "./label";
import { decodeMesh } from "./mesh";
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
/** Stands an uploaded mesh up, scales it to the studio and works out where print lands. */
function fitUpload(m: ReturnType<typeof decodeMesh>, s: Spec) {
  const src = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(Float32Array.from(m.pos), 3)).setIndex(new THREE.BufferAttribute(m.idx, 1));
  const [rx, ry, rz] = UP[s.modelUp].map((d) => (d * Math.PI) / 180);
  src.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); src.applyMatrix4(new THREE.Matrix4().makeRotationY((s.modelTurn * Math.PI) / 180));
  src.computeBoundingBox();
  const b = src.boundingBox!, z = b.getSize(new THREE.Vector3()), k = Math.min(2.4 / z.y, 2.2 / z.x, 2.2 / z.z);
  src.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); src.scale(k, k, k);
  const g = toCreasedNormals(src, 0.6), P = g.getAttribute("position").array as Float32Array, n = P.length / 9, h = z.y * k, w = z.x * k;
  // 0 = label, 1 = back, 2 = plain body
  const kind = new Uint8Array(n), count = [0, 0, 0];
  for (let t = 0; t < n; t++) {
    const i = t * 9, ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], az = P[i + 5] - P[i + 2], bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], bz = P[i + 8] - P[i + 2];
    const ny = az * bx - ax * bz, nz = ax * by - ay * bx, len = Math.hypot(ay * bz - az * by, ny, nz) || 1;
    kind[t] = s.projection === "wrap" ? (Math.abs(ny / len) > 0.8 ? 2 : 0) : nz / len > 0.3 ? 0 : nz / len < -0.3 ? 1 : 2; count[kind[t]]++;
  }
  const N = g.getAttribute("normal").array as Float32Array, p2 = new Float32Array(P.length), n2 = new Float32Array(P.length), uv = new Float32Array(n * 6), at = [0, count[0], count[0] + count[1]];
  for (let t = 0; t < n; t++) {
    const o = at[kind[t]]++, us = [0, 0, 0];
    p2.set(P.subarray(t * 9, t * 9 + 9), o * 9); n2.set(N.subarray(t * 9, t * 9 + 9), o * 9);
    for (let c = 0; c < 3; c++) {
      const x = P[t * 9 + c * 3], y = P[t * 9 + c * 3 + 1], zz = P[t * 9 + c * 3 + 2];
      us[c] = s.projection === "wrap" ? 0.5 + Math.atan2(x, zz) / (2 * Math.PI) : kind[t] === 1 ? 0.5 - x / w : 0.5 + x / w;
      uv[o * 6 + c * 2 + 1] = 1 - y / h;
    }
    // A triangle crossing the seam at the back would otherwise smear the whole label across itself
    if (s.projection === "wrap" && Math.max(...us) - Math.min(...us) > 0.5) for (let c = 0; c < 3; c++) if (us[c] < 0.5) us[c] += 1;
    for (let c = 0; c < 3; c++) uv[o * 6 + c * 2] = us[c];
  }
  const out = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(p2, 3)).setAttribute("normal", new THREE.BufferAttribute(n2, 3)).setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  out.addGroup(0, count[0] * 3, 0); out.addGroup(count[0] * 3, count[1] * 3, 1); out.addGroup((count[0] + count[1]) * 3, count[2] * 3, 2);
  src.dispose(); g.dispose();
  return { geo: out, dims: { w, h, d: z.z * k, band: printBand(P, h, s.projection === "wrap") } as Dims };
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
  x.fillStyle = "#fff"; x.fillRect(0, 0, 256, 256); x.translate(128, 128); x.scale(Math.min(1, (d.w / 2 + 0.6) / 2.5), Math.min(1, (d.d / 2 + 0.6) / 2.5));
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 128); g.addColorStop(0, "#8c8c8c"); g.addColorStop(0.5, "#a6a6a6"); g.addColorStop(0.7, "#d2d2d2"); g.addColorStop(0.86, "#f1f1f1"); g.addColorStop(1, "#fff");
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
  studio: { key: 0xffffff, keyI: 2.3, env: 0.98, pos: [-3, 5, 4], shadow: 0.2 },
  warm: { key: 0xffd9a8, keyI: 3.3, env: 0.8, pos: [-4.5, 3.4, 2.6], shadow: 0.3 },
  dramatic: { key: 0xffffff, keyI: 4.4, env: 0.34, pos: [4.2, 4.2, 1.4], shadow: 0.42 },
} as const;
const FINISH = {
  matte: { roughness: 0.74, metalness: 0, clearcoat: 0 }, satin: { roughness: 0.44, metalness: 0, clearcoat: 0.12 },
  gloss: { roughness: 0.24, metalness: 0, clearcoat: 1 }, metallic: { roughness: 0.3, metalness: 0.88, clearcoat: 0.25 },
} as const;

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

export class Viewer {
  r: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(26, 1, 0.1, 60); controls?: OrbitControls;
  private key = new THREE.DirectionalLight(); private keyPos = new THREE.Vector3(-3, 5, 4); private model?: THREE.Group; private mats = new Map<string, THREE.MeshPhysicalMaterial>();
  private ao = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ blending: THREE.MultiplyBlending, premultipliedAlpha: true, toneMapped: false, depthWrite: false }));
  private floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.2, depthWrite: false }));
  private seq = 0; private raf = 0; private shape = ""; private ro?: ResizeObserver; private dead = false; private dirty = true; private k = 1; private ty = 1.16; private dims?: Dims;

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
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2)); this.r.setSize(w, h, false); this.aim(w / h);
  }
  private aim(a: number) { this.cam.aspect = a; this.cam.fov = a < 0.86 ? (2 * Math.atan(Math.tan((13 * Math.PI) / 180) * (0.86 / a)) * 180) / Math.PI : 26; this.cam.updateProjectionMatrix(); this.dirty = true; }
  private mat(n: string) { let m = this.mats.get(n); if (!m) { m = new THREE.MeshPhysicalMaterial({ name: n }); this.mats.set(n, m); } return m; }

  /** Redraws the label and materials. If a newer call starts first, the older one is dropped. */
  async show(s: Spec) {
    const n = ++this.seq;
    const custom = s.shape === "custom", key = custom ? [s.modelId, s.modelUp, s.modelTurn, s.projection].join("|") : s.shape;
    let scene: THREE.Group, shadow: THREE.Texture, dims = this.dims;
    if (custom && key !== this.shape) {
      const mesh = await loadUpload(s.modelId); if (n !== this.seq || this.dead) return;
      const f = fitUpload(mesh, s); dims = f.dims;
      scene = new THREE.Group().add(new THREE.Mesh(f.geo, ["label", "back", "body"].map((x) => this.mat(x)))); shadow = blob(f.dims);
    } else if (!custom) ({ scene, shadow } = await loadModel(s.shape));
    const { maps: sheets, relief } = await drawSheets(s, this.o.texScale, dims);
    if (n !== this.seq || this.dead) return;
    if (this.shape !== key) {
      if (this.model) this.scene.remove(this.model);
      if (this.shape.includes("|")) this.model?.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      const size = new THREE.Box3().setFromObject(scene!).getSize(new THREE.Vector3()), first = !custom || this.shape.split("|")[0] !== s.modelId;
      this.dims = custom ? dims : undefined;
      this.model = scene!.clone(true);
      this.model.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; if (!Array.isArray(o.material)) o.material = this.mat(o.material.name); } });
      this.scene.add(this.model); this.shape = key;
      this.k = Math.max(size.y / 2.5, size.x / 2.05, 0.5); this.ty = size.y * 0.465; if (first) this.frame();
      for (const x of ["label", "back", "body"]) this.mat(x).side = custom ? THREE.DoubleSide : THREE.FrontSide;
      const am = this.ao.material as THREE.MeshBasicMaterial; am.map = shadow!; am.needsUpdate = true;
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
    if (s.shape === "sneaker") this.shoe(s);
    if (s.shape === "perfume") this.glass(s);
    const L = LIGHT[s.lighting];
    this.key.color.set(L.key); this.key.intensity = L.keyI; this.keyPos.set(...(L.pos as [number, number, number])); this.light();
    this.scene.environmentIntensity = L.env; (this.floor.material as THREE.ShadowMaterial).opacity = L.shadow;
    const old = this.scene.background; if (old instanceof THREE.Texture) old.dispose();
    this.scene.background = s.lighting === "dramatic" ? glow(s.backdrop) : new THREE.Color(s.backdrop); this.dirty = true;
  }
  private shoe(s: Spec) {
    const lace = this.mat("lace"); if (!lace.bumpMap) { const t = new THREE.CanvasTexture(weave()); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 6); lace.bumpMap = t; lace.bumpScale = 2; lace.needsUpdate = true; }
    Object.assign(lace, { roughness: 0.9 }).color.set(s.packColor);
    Object.assign(this.mat("lining"), { roughness: 0.92 }).color.set(s.packColor);
    Object.assign(this.mat("text"), { roughness: 0.6 }).color.set(s.textColor); Object.assign(this.mat("dark"), { roughness: 1 }).color.set("#2a2a2c");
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
  /** Points the camera so short jars and tall bottles both fill the view. */
  private frame(x = 1.9, y = 0.59, z = 6.4) {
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
    this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.aim(w / h); this.r.render(this.scene, this.cam);
    const url = this.canvas.toDataURL(type, 0.9);
    this.r.setPixelRatio(ratio); this.r.setSize(size.x, size.y, false); this.aim(size.x / size.y || 1);
    return url;
  }
  dispose() {
    this.dead = true; cancelAnimationFrame(this.raf); this.ro?.disconnect(); this.controls?.dispose();
    this.mats.forEach((m) => { m.map?.dispose(); m.bumpMap?.dispose(); m.dispose(); }); this.scene.environment?.dispose(); this.r.dispose();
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
