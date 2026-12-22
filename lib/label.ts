import { drawSneaker } from "./sneaker";
import { badgeInk, hasLabel, type Spec } from "./spec";

const FACE: Record<Spec["font"], [string, number]> = {
  grotesque: ["Bricolage Grotesque Variable", 800], serif: ["DM Serif Display", 400], condensed: ["Bebas Neue", 400],
  script: ["Pacifico", 400], mono: ["Space Mono", 700], rounded: ["Poppins", 700],
};
const BODY = "Instrument Sans Variable";
/** Canvas size, plus how much of its width is the front panel. Cans and bottles wrap all the way round. */
type Sheet = { w: number; h: number; front: number; padT: number; padB: number; inset?: number };
/** Model size, plus the roomiest area to print on: bottom, top and width. */
export interface Dims { w: number; h: number; d: number; band?: { y0: number; y1: number; w: number } }
const SHEET: Record<Exclude<Spec["shape"], "custom">, Sheet> = {
  dropper: { w: 3072, h: 1020, front: 0.27, padT: 0.08, padB: 0.08 },
  pump: { w: 3072, h: 1183, front: 0.27, padT: 0.08, padB: 0.08 },
  tub: { w: 3072, h: 867, front: 0.265, padT: 0.08, padB: 0.08 },
  jar: { w: 4096, h: 506, front: 0.225, padT: 0.1, padB: 0.1 },
  tube: { w: 1497, h: 2048, front: 1, padT: 0.13, padB: 0.06, inset: 0.23 },
  pouch: { w: 1394, h: 2048, front: 1, padT: 0.2, padB: 0.13 },
  box: { w: 1396, h: 2048, front: 1, padT: 0.07, padB: 0.07 },
  can: { w: 3072, h: 1475, front: 0.285, padT: 0.06, padB: 0.07 },
  slimcan: { w: 3072, h: 1986, front: 0.3, padT: 0.06, padB: 0.07 },
  perfume: { w: 1024, h: 1778, front: 1, padT: 0.08, padB: 0.06, inset: 0.1 },
  sneaker: { w: 2992, h: 1540, front: 1, padT: 0, padB: 0 },
  flask: { w: 3072, h: 2601, front: 0.3, padT: 0.1, padB: 0.08 },
  bottle: { w: 3072, h: 1076, front: 0.27, padT: 0.08, padB: 0.08 },
};
/** Width over height of the printable area, for built-in shapes. */
export const sheetRatio = (shape: Spec["shape"]) => (shape === "custom" ? 0 : SHEET[shape].w / SHEET[shape].h);
/** Sheet for an uploaded shape, sized from the model so the design isn't stretched. */
function customSheet(s: Spec, d: Dims): Sheet {
  const wrap = s.projection === "wrap", ratio = (wrap ? Math.PI * Math.max(d.w, d.d) : d.w) / d.h, k = Math.min(3072 / Math.max(ratio, 1), 2048), ps = s.printScale;
  const b = d.band ?? { y0: 0, y1: d.h, w: d.w }, mid = 1 - (b.y0 + b.y1) / 2 / d.h;
  const h = Math.min(0.98, ((b.y1 - b.y0) / d.h) * 0.8 * ps), top = Math.max(0.01, Math.min(0.99 - h, mid - h / 2 - s.printY));
  return { w: Math.max(64, Math.round(k * ratio)), h: Math.round(k), front: wrap ? Math.min(0.46, 0.25 * ps) : 1, padT: top, padB: 1 - top - h, inset: wrap ? 0 : Math.max(0.02, (1 - (b.w / d.w) * 0.76 * ps) / 2) };
}
type Ctx = CanvasRenderingContext2D;

const artCache = new Map<string, Promise<HTMLImageElement | null>>();
function loadArt(svg: string) {
  if (!svg) return Promise.resolve(null);
  let p = artCache.get(svg);
  if (!p) {
    // Give the SVG a real pixel size so every browser rasterises it sharply
    const sized = svg.replace(/<svg\b([^>]*)>/i, (_, a: string) => `<svg${a.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/gi, "")} width="1600" height="1600">`);
    p = new Promise((ok) => {
      const im = new Image();
      im.onload = () => ok(im); im.onerror = () => ok(null);
      im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(sized);
    });
    if (artCache.size > 40) artCache.clear();
    artCache.set(svg, p);
  }
  return p;
}

const drapes = new Map<string, Promise<HTMLImageElement | null>>();
function loadDrape(id: string) {
  if (!id) return Promise.resolve(null);
  let p = drapes.get(id);
  if (!p) {
    p = new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => { drapes.delete(id); ok(null); }; im.src = `/api/images/${id}`; });
    if (drapes.size > 12) drapes.clear();
    drapes.set(id, p);
  }
  return p;
}
/** Lays artwork over one panel. On wraps it repeats across the seam, so sliding it round never leaves a gap. */
function drape(c: Ctx, s: Spec, im: HTMLImageElement, x: number, y: number, w: number, h: number, seam = false) {
  const side = Math.abs(Math.round(s.drapeTurn / 90)) % 2 === 1, iw = side ? im.height : im.width, ih = side ? im.width : im.height;
  const k = s.drapeFit === "contain" ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
  const [dw, dh] = (s.drapeFit === "stretch" ? [w, h] : [iw * k, ih * k]).map((n) => n * s.drapeScale);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  for (const o of seam ? [-w, 0, w] : [0]) {
    c.save(); c.translate(x + w / 2 + s.drapeX * w + o, y + h / 2 - s.drapeY * h); c.rotate((s.drapeTurn * Math.PI) / 180);
    c.drawImage(im, -(side ? dh : dw) / 2, -(side ? dw : dh) / 2, side ? dh : dw, side ? dw : dh); c.restore();
  }
  c.restore();
}
const setFont = (c: Ctx, face: string, wt: number, px: number, track = 0) => { c.font = `${wt} ${px}px "${face}"`; (c as any).letterSpacing = `${track * px}px`; };
function wrap(c: Ctx, t: string, w: number) {
  const out: string[] = [];
  for (const para of t.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const n = line ? line + " " + word : word;
      if (line && c.measureText(n).width > w) { out.push(line); line = word; } else line = n;
    }
    out.push(line);
  }
  return out;
}
interface T { t: string; face: string; wt: number; px: number; w: number; maxH?: number; lh?: number; track?: number; align?: CanvasTextAlign }
/** Shrinks text until it fits its slot, and returns lines ready to draw. */
function fit(c: Ctx, o: T) {
  let px = o.px, lines: string[] = [];
  const lh = o.lh ?? 1.2;
  for (; px > 9; px *= 0.94) {
    setFont(c, o.face, o.wt, px, o.track);
    lines = wrap(c, o.t, o.w);
    if (lines.every((l) => c.measureText(l).width <= o.w) && (!o.maxH || lines.length * px * lh <= o.maxH)) break;
  }
  return { ...o, px, lines, lh, h: o.t ? lines.length * px * lh : 0 };
}
function put(c: Ctx, f: ReturnType<typeof fit>, x: number, y: number) {
  if (!f.t) return y;
  setFont(c, f.face, f.wt, f.px, f.track);
  c.textAlign = f.align ?? "center"; c.textBaseline = "alphabetic";
  f.lines.forEach((l, i) => c.fillText(l, x, y + f.px * (f.lh * (i + 0.5) + 0.34)));
  return y + f.h;
}
function art(c: Ctx, im: HTMLImageElement | null, x: number, y: number, w: number, h: number, k: number) {
  if (!im || w < 8 || h < 8) return;
  const s = Math.min(w, h) * k;
  c.drawImage(im, x + (w - s) / 2, y + (h - s) / 2, s, s);
}

function front(c: Ctx, s: Spec, im: HTMLImageElement | null, x: number, y: number, w: number, h: number) {
  // Wide, short labels put the artwork beside the words
  if (w / h > 1.25 && im && s.artworkMode === "emblem") {
    const aw = Math.min(h, w * 0.4);
    art(c, im, x, y, aw, h, s.artworkScale);
    return front(c, s, null, x + aw + w * 0.05, y, w * 0.95 - aw, h);
  }
  const [face, wt] = FACE[s.font], upper = s.font !== "script";
  const u = Math.min(w, h * (w > h ? 0.95 : 0.72)) / 100, cx = x + w / 2;
  const emblem = s.artworkMode === "emblem" ? im : null;
  const brandT = upper && s.font !== "serif" ? s.brand.toUpperCase() : s.brand;
  const small = (t: string, px: number, wd: number, extra: Partial<T> = {}) => fit(c, { t, face: BODY, wt: 600, px: px * u, w: wd, lh: 1.32, maxH: px * u * 1.32 * 3, ...extra });
  c.fillStyle = s.textColor;
  if (s.layout === "logo") {
    // Drinkware print: a small logo on the chest, one line at the foot, nothing in between
    const plain = s.font === "script" || s.font === "serif", track = plain ? 0 : 0.06, v = Math.min(w, h * 0.62) / 100, a = emblem ? 41 * v * s.artworkScale : 0, k = Math.max(0.7, s.artworkScale);
    // the print is a raised layer of ink, so it catches a hair of shadow
    c.save(); c.shadowColor = "rgba(0,0,0,.45)"; c.shadowBlur = 0.4 * v; c.shadowOffsetX = -0.12 * v; c.shadowOffsetY = 0.28 * v;
    let t = y + h * 0.05; if (emblem) { c.drawImage(emblem, cx - a / 2, t, a, a); t += a + 2.6 * v; }
    t = put(c, fit(c, { t: brandT, face, wt, px: 12 * v * k, w: w * 0.94, lh: 1.05, track }), cx, t) + 1.4 * v;
    put(c, fit(c, { t: s.tagline, face: BODY, wt: 600, px: 4.6 * v * Math.max(1, k * 0.9), w: w * 0.8, lh: 1.25, maxH: 18 * v }), cx, t);
    const px = 6.6 * v, gap = 3.8 * v, fy = y + h; c.textAlign = "left"; c.textBaseline = "alphabetic";
    setFont(c, face, wt, px, track); const bw = brandT ? c.measureText(brandT).width : 0; setFont(c, BODY, 600, px * 0.84); const sw = s.size ? c.measureText(s.size).width : 0, two = bw > 0 && sw > 0;
    let q = cx - (bw + sw + (two ? gap * 2 : 0)) / 2; setFont(c, face, wt, px, track); c.fillText(brandT, q, fy); q += bw;
    if (two) { c.fillRect(q + gap - 0.2 * v, fy - px * 1.05, 0.4 * v, px * 1.4); q += gap * 2; }
    setFont(c, BODY, 600, px * 0.84); c.fillText(s.size, q, fy); c.restore();
  } else if (s.layout === "signature") {
    const mark = fit(c, { t: brandT, face, wt, px: h * 0.42, w: w * (h / w > 1.3 || w > h ? 1.55 : 1), maxH: h * 0.5, lh: 1 }), covered = im && s.artworkMode === "cover";
    if (!covered) put(c, mark, cx, y + h * 0.06);
    const tag = fit(c, { t: s.tagline.toUpperCase().replace(/\s*\/\s*/g, "\n"), face: FACE.rounded[0], wt: 700, px: 5.6 * u, w: w * 0.62, lh: 1.16 }), size = small(s.size, 4.2, w * 0.4, { wt: 700 });
    put(c, tag, cx, y + h * 0.76); put(c, size, cx, y + h - size.h);
  } else if (s.layout === "classic") {
    const brand = fit(c, { t: brandT, face, wt, px: 8.5 * u, w: w * 0.86, maxH: 20 * u, track: upper ? 0.04 : 0 });
    const prod = fit(c, { t: s.product, face, wt, px: 17 * u, w: w * 0.92, maxH: h * 0.24, lh: 1.04 });
    const tag = small(s.tagline, 5, w * 0.8, { wt: 500 }), det = small(s.details, 3.9, w * 0.84), size = small(s.size, 4.4, w * 0.5, { wt: 700 });
    let b = put(c, brand, cx, y) + 3 * u;
    c.fillStyle = s.accentColor; c.fillRect(cx - 7 * u, b, 14 * u, 0.7 * u); b += 3.5 * u;
    c.fillStyle = s.textColor;
    let t = y + h - size.h; put(c, size, cx, t);
    t -= det.h + (det.t ? 2.5 * u : 0); put(c, det, cx, t);
    t -= tag.h + (tag.t ? 3 * u : 0); put(c, tag, cx, t);
    t -= prod.h + 1.5 * u;
    if (!emblem) t = b + (t - b) * 0.45; // nothing in the middle: lift the name to the optical centre
    put(c, prod, cx, t);
    art(c, emblem, x, b, w, t - b - 2 * u, 0.98 * s.artworkScale);
  } else if (s.layout === "bold") {
    const al = { align: "left" as const };
    const prod = fit(c, { t: upper && s.font !== "serif" ? s.product.toUpperCase() : s.product, face, wt, px: 27 * u, w, maxH: h * 0.42, lh: 0.94, ...al });
    const tag = small(s.tagline, 5, w * 0.86, al), det = small(s.details, 3.9, w * 0.66, al);
    const brand = fit(c, { t: brandT, face, wt, px: 8 * u, w: w * 0.7, maxH: 18 * u, ...al }), size = small(s.size, 4.6, w * 0.3, { align: "right", wt: 700 });
    let b = put(c, prod, x, y) + 2 * u; b = put(c, tag, x, b) + 3 * u;
    const base = y + h;
    put(c, size, x + w, base - size.h); put(c, det, x, base - det.h);
    const bt = base - det.h - brand.h - 2 * u; put(c, brand, x, bt);
    c.fillStyle = s.accentColor; c.fillRect(x, bt - 3.5 * u, w, 0.9 * u);
    art(c, emblem, x, b, w, bt - 6 * u - b, s.artworkScale);
  } else if (s.layout === "minimal") {
    const al = { align: "left" as const };
    const brand = fit(c, { t: brandT, face, wt, px: 6.5 * u, w: w * 0.8, maxH: 14 * u, ...al }), prod = fit(c, { t: s.product, face, wt, px: 10.5 * u, w: w * 0.86, maxH: h * 0.2, lh: 1.08, ...al });
    const tag = small(s.tagline, 5, w * 0.8, { wt: 500, ...al }), det = small(s.details, 4.3, w * 0.66, { wt: 500, ...al }), size = small(s.size, 4.4, w * 0.3, { align: "right" });
    put(c, brand, x, y);
    const base = y + h; put(c, size, x + w, base - size.h);
    let t = base - det.h; put(c, det, x, t); t -= tag.h + (det.t ? 2.5 * u : 0); put(c, tag, x, t); t -= prod.h + 1.5 * u; put(c, prod, x, t);
    c.fillStyle = s.accentColor; c.fillRect(x, t - 4 * u, 9 * u, 1.4 * u);
    art(c, emblem, x, y + brand.h + 3 * u, w, t - 8 * u - y - brand.h, 0.72 * s.artworkScale);
  } else {
    const ink = badgeInk(s), pw = w * 0.94, iw = pw * 0.84, p = 5.5 * u;
    const brand = fit(c, { t: brandT, face, wt, px: 6.5 * u, w: iw, maxH: 14 * u, track: upper ? 0.04 : 0 }), prod = fit(c, { t: s.product, face, wt, px: 14.5 * u, w: iw, maxH: h * 0.24, lh: 1.05 });
    const tag = small(s.tagline, 4.4, iw, { wt: 500 }), det = small(s.details, 3.5, iw), size = small(s.size, 4, iw, { wt: 700 });
    const gap = 2 * u, items = [brand, prod, tag, det, size].filter((i) => i.t);
    const ph = items.reduce((a, i) => a + i.h, 0) + gap * (items.length - 1) + p * 2;
    const py = emblem ? y + h - ph : y + (h - ph) / 2;
    art(c, emblem, x, y, w, py - y - 3 * u, s.artworkScale);
    c.fillStyle = s.accentColor; c.beginPath(); c.roundRect(cx - pw / 2, py, pw, ph, 3.5 * u); c.fill();
    c.fillStyle = ink; let t = py + p;
    for (const i of items) t = put(c, i, cx, t) + gap;
  }
}

/** Perfume: the brand is moulded up the glass, with a small print at the foot. */
function flacon(c: Ctx, s: Spec, W: number, H: number) {
  const [face, wt] = s.font === "grotesque" ? [BODY, 700] : FACE[s.font], t = s.brand.toUpperCase(), cap = W * 0.385, len = H * 0.87;
  if (t) {
    // Outline only: draw on a spare sheet and knock the letter shapes back out, so overlapping strokes never show
    const sheet = canvas(W, H), main = c; c = sheet.getContext("2d")!;
    c.save(); c.translate(W * 0.49, H * 0.925); c.rotate(-Math.PI / 2); c.textAlign = "left"; c.textBaseline = "alphabetic";
    setFont(c, face, wt, 100); const px = (cap / Math.max(1, c.measureText("H").actualBoundingBoxAscent)) * 100;
    setFont(c, face, wt, px); const w0 = c.measureText(t).width, k = Math.min(1, len / w0); setFont(c, face, wt, px * k);
    if (t.length > 1) (c as any).letterSpacing = `${Math.max(0, (len - w0 * k) / (t.length - 1))}px`;
    c.lineJoin = "round"; const b = W * 0.0035;
    
    c.lineWidth = b * 3; c.strokeStyle = "rgba(0,0,0,.55)"; c.strokeText(t, -b * 0.9, b * 0.6); c.strokeStyle = "rgba(255,255,255,.5)"; c.lineWidth = b * 2; c.strokeText(t, 0, 0);
    c.globalCompositeOperation = "destination-out"; c.fillStyle = "#000"; c.fillText(t, 0, 0); c.globalCompositeOperation = "source-over"; c.fillStyle = "rgba(255,255,255,.05)"; c.fillText(t, 0, 0);
    c.restore(); c = main; c.drawImage(sheet, 0, 0);
  }
  c.fillStyle = s.textColor; const al = { align: "right" as const, w: W * 0.42 }, x = W * 0.935;
  const p = fit(c, { t: s.product.toUpperCase(), face: BODY, wt: 700, px: W * 0.068, lh: 1.1, maxH: W * 0.16, ...al }), g = fit(c, { t: s.tagline.toUpperCase(), face: BODY, wt: 500, px: W * 0.038, lh: 1.25, maxH: W * 0.1, ...al });
  let y = H * 0.94 - p.h - g.h;
  // both lines share a left edge, set by the product name
  setFont(c, BODY, 700, p.px); const left = x - Math.max(...p.lines.map((l) => c.measureText(l).width), 0);
  y = put(c, { ...p, align: "left" }, left, y); put(c, { ...g, align: "left" }, left, y);
}
function back(c: Ctx, s: Spec, x: number, y: number, w: number, h: number) {
  const [face, wt] = FACE[s.font], u = Math.min(w, h * 0.72) / 100;
  c.fillStyle = s.textColor;
  let t = put(c, fit(c, { t: s.product, face, wt, px: 10 * u, w, maxH: h * 0.22, lh: 1.08, align: "left" }), x, y) + 4 * u;
  t = put(c, fit(c, { t: s.backText || s.tagline, face: BODY, wt: 500, px: 5 * u, w, maxH: h * 0.45, lh: 1.42, align: "left" }), x, t) + 4 * u;
  put(c, fit(c, { t: s.details, face: BODY, wt: 600, px: 3.8 * u, w, maxH: h * 0.1, lh: 1.4, align: "left" }), x, t);
  // Placeholder barcode: bars only, not a scannable number
  const bw = 34 * u, bh = 17 * u, by = y + h - bh;
  c.fillStyle = "#FFFFFF"; c.fillRect(x, by, bw, bh); c.fillStyle = "#111111";
  let seed = 7; for (let bx = x + 2.5 * u; bx < x + bw - 3 * u;) { seed = (seed * 73 + 41) % 101; const n = (0.35 + (seed % 4) * 0.28) * u; c.fillRect(bx, by + 2 * u, n, bh - 4 * u); bx += n + (0.4 + (seed % 3) * 0.3) * u; }
}

export interface Sheets { label: HTMLCanvasElement; back?: HTMLCanvasElement; side?: HTMLCanvasElement; [k: string]: HTMLCanvasElement | undefined }
const canvas = (w: number, h: number) => { const e = document.createElement("canvas"); e.width = w; e.height = h; return e; };

export async function drawSheets(s: Spec, scale = 1, dims?: Dims): Promise<{ maps: Sheets; relief?: Sheets }> {
  if (s.shape === "sneaker") {
    const f = FACE[s.font][0], [dr] = await Promise.all([loadDrape(s.drapeId), document.fonts.load(`800 40px "${f}"`)]);
    return drawSneaker(s, scale, f, dr && ((c, x, y, w, h) => drape(c, s, dr, x, y, w, h)));
  }
  return { maps: await packSheets(s, scale, dims) };
}
async function packSheets(s: Spec, scale: number, dims?: Dims): Promise<Sheets> {
  const [face, wt] = FACE[s.font];
  const glass = s.shape === "perfume";
  const [im, dr] = await Promise.all([loadArt(s.artworkSvg), loadDrape(s.drapeId), document.fonts.load(`${wt} 40px "${face}"`), document.fonts.load(`700 40px "${FACE.rounded[0]}"`), ...[500, 600, 700].map((x) => document.fonts.load(`${x} 40px "${BODY}"`))]);
  const S = s.shape === "custom" ? customSheet(s, dims ?? { w: 1, h: 1, d: 1 }) : SHEET[s.shape], W = Math.round(S.w * scale), H = Math.round(S.h * scale), wrapAround = S.front < 1;
  const ground = hasLabel(s) ? s.labelColor : s.packColor;
  const sheet = (w = W) => { const e = canvas(w, H), c = e.getContext("2d")!; if (!glass) { c.fillStyle = ground; c.fillRect(0, 0, w, H); } return [e, c] as const; };
  const [label, c] = sheet();
  const words = !s.drapeId || s.drapeText, all = s.drapeArea === "all";
  const cover = words && s.artworkMode === "cover" && im;
  if (cover) {
    if (wrapAround) { const n = Math.max(1, Math.round(W / (H * s.artworkScale))) | 1, tw = W / n; for (let i = 0; i < n; i++) c.drawImage(im, i * tw, (H - tw) / 2 - (tw < H ? (H - tw) / 2 : 0), tw, Math.max(tw, H)); }
    else { const k = Math.max(W, H) * Math.max(1, s.artworkScale); c.drawImage(im, (W - k) / 2, (H - k) / 2, k, k); }
  }
  const fw = W * S.front, m = wrapAround ? 0 : fw * (S.inset ?? 0.12), top = S.padT + (s.shape === "pouch" && s.valve ? 0.075 : 0), y = H * top, h = H * (1 - top - S.padB);
  if (dr) { if (all) drape(c, s, dr, 0, 0, W, H, wrapAround); else drape(c, s, dr, (W - fw) / 2, 0, fw, H); }
  if (words && glass && s.layout === "signature") { if (im && !cover) art(c, im, W * 0.1, H * 0.1, W * 0.8, H * 0.55, s.artworkScale); flacon(c, s, W, H); }
  else if (words) front(c, s, im, (W - fw) / 2 + m, y, fw - 2 * m, h);
  if (dr && all && wrapAround) return { label };
  if (wrapAround) {
    // The back panel straddles the seam, so draw it once on each edge
    const bw = fw * 0.82;
    if (cover) { c.fillStyle = ground; c.fillRect(0, 0, bw * 0.62, H); c.fillRect(W - bw * 0.62, 0, bw * 0.62, H); }
    for (const ox of [0, W]) back(c, s, ox - bw / 2, y, bw, h);
    return { label };
  }
  const [b, bc] = sheet(); if (dr && all) drape(bc, s, dr, 0, 0, W, H); else back(bc, s, m * 1.15, y, W - 2.3 * m, h);
  if (s.shape !== "box") return { label, back: b };
  const sw = Math.round(H * 0.62 / 2.2), [sd, sc] = sheet(sw);
  if (dr && all) { drape(sc, s, dr, 0, 0, sw, H); return { label, back: b, side: sd }; }
  sc.save(); sc.translate(sw / 2, H / 2); sc.rotate(-Math.PI / 2); sc.fillStyle = s.textColor;
  const f = fit(sc, { t: s.product, face, wt, px: sw * 0.34, w: H * 0.78, maxH: sw * 0.5, lh: 1.1 }); put(sc, f, 0, -f.h / 2);
  sc.restore(); sc.fillStyle = s.accentColor; sc.fillRect(0, H * 0.965, sw, H * 0.035);
  return { label, back: b, side: sd };
}
