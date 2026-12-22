import type { Spec } from "./spec";
/** Sneaker panels, drawn flat from the side. Points share the design space used in models-src/build.py. */
type P = [number, number];
type Ctx = CanvasRenderingContext2D;
const OX = 130, OY = 400, W = 680, H = 350;
const COLLAR: P[] = [[140, 505], [214, 500], [262, 505], [300, 490], [330, 440], [400, 405], [455, 459], [424, 500], [362, 563], [300, 556], [150, 531]];
const EYESTAY: P[] = [[453, 440], [640, 520], [600, 536], [575, 521], [558, 553], [426, 500]];
const HEEL: P[] = [[100, 545], [152, 546], [214, 567], [250, 581], [276, 607], [298, 662], [298, 740], [100, 740]];
const COUNTER: P[] = [[246, 570], [328, 591], [322, 622], [331, 662], [298, 664], [280, 606], [250, 580]];
const MUDGUARD: P[] = [[502, 668], [524, 634], [541, 611], [557, 605], [572, 611], [588, 624], [606, 631], [628, 623], [690, 618], [745, 615], [775, 622], [830, 646], [830, 740], [480, 740]];
const TOE: P[] = [[642, 380], [642, 522], [632, 548], [622, 580], [612, 632], [612, 700], [860, 700], [860, 380]];
const TAB: P[] = [[100, 440], [215, 440], [213, 524], [185, 524], [152, 529], [100, 526]];
const STAR: P[] = [[140, 529], [200, 541], [250, 552], [320, 566], [380, 574], [398, 570], [410, 556], [424, 524], [434, 564], [446, 580], [468, 590], [504, 599], [446, 610], [431, 619], [420, 634], [409, 655], [402, 615], [394, 604], [376, 597], [330, 588], [250, 569], [200, 556], [140, 544]];
const OUTSOLE: P[] = [[100, 676], [143, 682], [205, 688], [216, 702], [325, 711], [500, 719], [512, 710], [600, 712], [700, 711], [742, 708], [830, 678], [830, 780], [100, 780]];

function path(c: Ctx, p: P[], r = 7) {
  c.beginPath();
  p.forEach((q, i) => {
    const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length];
    if (!i) c.moveTo((a[0] + q[0]) / 2, (a[1] + q[1]) / 2);
    c.arcTo(q[0], q[1], b[0], b[1], Math.min(r, Math.hypot(a[0] - q[0], a[1] - q[1]) / 2, Math.hypot(b[0] - q[0], b[1] - q[1]) / 2));
  });
  c.closePath();
}
/** A seam running alongside an edge. Positive distances sit to the right of the direction of travel. */
function seam(c: Ctx, p: P[], d: number) {
  c.beginPath();
  p.forEach((q, i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const x = q[0] - ((b[1] - a[1]) / l) * d, y = q[1] + ((b[0] - a[0]) / l) * d;
    if (i) c.lineTo(x, y); else c.moveTo(x, y);
  });
}
const mix = (a: string, b: string, t: number) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
const grey = (v: number) => `rgb(${v},${v},${v})`;
const make = (w: number, h: number) => { const e = document.createElement("canvas"); e.width = Math.round(w); e.height = Math.round(h); return e; };
/** Fine leather or suede grain, tiled. */
let grain: HTMLCanvasElement | undefined;
function grainTile() {
  if (grain) return grain;
  grain = make(256, 256); const c = grain.getContext("2d")!, d = c.createImageData(256, 256); let s = 11;
  for (let i = 0; i < d.data.length; i += 4) { s = (s * 1103515245 + 12345) & 0x7fffffff; const v = s % 256; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  c.putImageData(d, 0, 0); return grain;
}

/** Short, slightly brushed fibres for suede, or a plain weave for canvas. White on black, tiled. */
const cloth = new Map<string, HTMLCanvasElement>();
function nap(kind: "suede" | "canvas") {
  const had = cloth.get(kind); if (had) return had;
  const n = 512, e = make(n, n), c = e.getContext("2d")!; c.fillStyle = "#808080"; c.fillRect(0, 0, n, n); let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
  if (kind === "suede") {
    // soft patches where the nap lies a different way, then the fibres
    for (let i = 0; i < 90; i++) { const x = rnd() * n, y = rnd() * n, r = 24 + rnd() * 60, v = rnd() > 0.5 ? 255 : 0; for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) { const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); g.addColorStop(0, `rgba(${v},${v},${v},.13)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); c.fillStyle = g; c.fillRect(0, 0, n, n); } }
    c.lineWidth = 1.5; for (let i = 0; i < 26000; i++) { const x = rnd() * n, y = rnd() * n, a = 0.9 + (rnd() - 0.5) * 2.2, l = 3 + rnd() * 6, v = rnd() > 0.5 ? 255 : 0; c.strokeStyle = `rgba(${v},${v},${v},${0.12 + rnd() * 0.25})`; for (const dx of [0, -n]) for (const dy of [0, -n]) { c.beginPath(); c.moveTo(x + dx, y + dy); c.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); c.stroke(); } }
  } else for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const over = (x + y) % 2, v = Math.round((over ? 178 : 84) + (rnd() - 0.5) * 60); c.fillStyle = grey(v); c.beginPath(); c.ellipse(x * 8 + 4, y * 8 + 4, over ? 5 : 3.2, over ? 3.2 : 5, 0, 0, 7); c.fill(); }
  cloth.set(kind, e); return e;
}

type Drape = (c: Ctx, x: number, y: number, w: number, h: number) => void;
export function drawSneaker(s: Spec, scale: number, face: string, drape: Drape | null) {
  const k = 4.4 * scale;
  const begin = (fill: string) => { const e = make(W * k, H * k), c = e.getContext("2d")!; c.fillStyle = fill; c.fillRect(0, 0, e.width, e.height); c.scale(k, k); c.translate(-OX, -OY); c.lineJoin = c.lineCap = "round"; return [e, c] as const; };
  const star = s.sidePatch;
  const upper = (flip: boolean) => {
    const [e, c] = begin(s.packColor), [re, r] = begin(grey(110));
    const stitch = (p: P[], d: number, own: string) => {
      const col = s.stitchColor || own;
      c.setLineDash([3.1, 2]); c.lineWidth = s.stitchColor ? 1.15 : 1; c.strokeStyle = mix(s.stitchColor ? own : col, "#000000", s.stitchColor ? 0.45 : 0.28); seam(c, p, d + 0.6); c.stroke(); c.strokeStyle = s.stitchColor ? col : mix(col, "#ffffff", 0.3); seam(c, p, d); c.stroke(); c.setLineDash([]);
      r.lineWidth = 2.2; r.strokeStyle = grey(82); seam(r, p, d); r.stroke(); r.setLineDash([3.1, 2]); r.lineWidth = 1; r.strokeStyle = grey(170); seam(r, p, d); r.stroke(); r.setLineDash([]);
    };
    /** Lays the material's surface over a panel, in both the colour and the relief. */
    const surface = (p: P[] | null, kind: "suede" | "canvas") => {
      const t = nap(kind), z = kind === "suede" ? 0.26 : 0.2;
      for (const [x, a, mode] of [[c, kind === "suede" ? 0.95 : 0.8, "soft-light"], [r, kind === "suede" ? 0.75 : 1, "overlay"]] as [Ctx, number, GlobalCompositeOperation][]) { x.save(); if (p) { path(x, p); x.clip(); } x.globalAlpha = a; x.globalCompositeOperation = mode; x.scale(z, z); x.fillStyle = x.createPattern(t, "repeat")!; x.fillRect(0, 0, 6000, 6000); x.restore(); }
    };
    const panel = (p: P[], col: string, up = 34) => {
      path(c, p); c.save(); c.shadowColor = "rgba(0,0,0,.42)"; c.shadowBlur = 4 * k; c.shadowOffsetY = 0.6 * k; c.fillStyle = col; c.fill(); c.restore(); c.lineWidth = 0.7; c.strokeStyle = mix(col, "#000000", 0.22); c.stroke();
      path(r, p); r.fillStyle = grey(110 + up); r.fill(); r.lineWidth = 1.4; r.strokeStyle = grey(110 + up * 0.55); r.stroke(); if (s.upper === "suede") surface(p, "suede");
    };
    const crease = (p: P[]) => { c.lineWidth = 1; c.strokeStyle = mix(s.packColor, "#000000", 0.2); seam(c, p, 0); c.stroke(); r.lineWidth = 1.6; r.strokeStyle = grey(80); seam(r, p, 0); r.stroke(); stitch(p, 3.4, s.packColor); };
    if (drape && s.drapeArea === "front") drape(c, OX, OY, W, H);
    if (s.toeColor) { path(c, TOE, 2); c.fillStyle = s.toeColor; c.fill(); }
    crease([[559, 550], [540, 584], [522, 616], [500, 668]]); crease([[632, 548], [622, 580], [612, 632]]);
    panel(COUNTER, s.textColor, 14);
    panel(COLLAR, s.trimColor, 26); panel(EYESTAY, s.textColor, 20); panel(HEEL, s.labelColor, 30); panel(MUDGUARD, s.labelColor, 30); panel(TAB, s.accentColor, 40);
    if (drape && s.drapeArea === "all") drape(c, OX, OY, W, H);
    stitch([[452, 463], [424, 500], [362, 563]], -5, s.trimColor); stitch([[452, 463], [424, 500], [362, 563]], 4, s.packColor);
    stitch([[428, 499], [558, 551], [577, 518]], -4, s.textColor);
    stitch(HEEL.slice(1, 6), 5, s.labelColor); stitch(HEEL.slice(1, 6), 8.5, s.labelColor); stitch([[328, 591], [322, 622], [331, 662]], 4, s.textColor);
    stitch(MUDGUARD.slice(0, 12), 5, s.labelColor); stitch(MUDGUARD.slice(0, 12), 8.5, s.labelColor);
    if (star) {
      path(c, STAR, 2); c.lineWidth = 7; c.strokeStyle = s.pipingColor || s.textColor; c.stroke(); c.fillStyle = s.accentColor; c.fill(); path(r, STAR, 2); r.fillStyle = grey(140); r.fill(); if (s.upper === "suede") surface(STAR, "suede");
      stitch(STAR.slice(0, 5), 5, s.accentColor); stitch(STAR.slice(18), 5, s.accentColor);
      stitch([[392, 577], [408, 570], [417, 556], [424, 540], [430, 565], [443, 584], [466, 595], [484, 599], [444, 605], [427, 614], [416, 630], [410, 641], [406, 614], [396, 599], [384, 593]], 0, s.accentColor);
    }
    if (s.upper === "canvas") surface(null, "canvas");
    // top eyelet
    for (const [x, col, g] of [[c, s.pipingColor || s.textColor, 0], [r, grey(165), 1]] as [Ctx, string, number][]) { x.save(); x.translate(398, 477); x.rotate(-0.12); x.fillStyle = col; x.beginPath(); x.roundRect(-12, -11, 24, 22, 6); x.fill(); x.fillStyle = g ? grey(20) : "#0b0c0f"; x.beginPath(); x.arc(0, 0, 5, 0, 7); x.fill(); x.restore(); }
    r.save(); r.globalAlpha = 0.1; r.globalCompositeOperation = "overlay"; r.scale(0.42, 0.42); r.fillStyle = r.createPattern(grainTile(), "repeat")!; r.fillRect(0, 0, 3000, 3000); r.restore();
    void flip; return [e, re] as const;
  };
  const rubber = s.outsoleColor || s.accentColor;
  const sole = (flip: boolean) => {
    const [e, c] = begin(s.soleColor), [re, r] = begin(grey(128));
    c.strokeStyle = mix(s.soleColor, "#000000", 0.16); c.lineWidth = 1; r.strokeStyle = grey(96); r.lineWidth = 1.6;
    const line: P[] = [[100, 642], [145, 643], [300, 664], [500, 676], [700, 679], [800, 674], [830, 670]]; for (const x of [c, r]) { seam(x, line, 0); x.stroke(); }
    path(c, OUTSOLE, 5); c.fillStyle = rubber; c.fill(); c.strokeStyle = mix(rubber, "#000000", 0.3); c.stroke(); path(r, OUTSOLE, 5); r.fillStyle = grey(150); r.fill();
    // herringbone grip
    c.save(); r.save(); path(c, OUTSOLE, 5); c.clip(); path(r, OUTSOLE, 5); r.clip(); c.strokeStyle = mix(rubber, "#000000", 0.24); c.lineWidth = 1.1; r.strokeStyle = grey(70); r.lineWidth = 1.5;
    const y = (px: number) => 712 + 26 * Math.min(1, Math.max(0, (px - 145) / 415));
    for (let px = 90; px < 850; px += 5.2) for (const x of [c, r]) { const dir = Math.floor(px / 90) % 2 ? 1 : -1; x.beginPath(); x.moveTo(px, y(px) + 6); x.lineTo(px + dir * 30, y(px) - 32); x.stroke(); }
    c.restore(); r.restore();
    // stitch line round the top of the cup sole
    const cup: P[] = line.map(([x, y]) => [x, y + 6]); c.setLineDash([4.4, 2.6]); r.setLineDash([4.4, 2.6]); c.lineWidth = 1.2; r.lineWidth = 1.6; c.strokeStyle = s.stitchColor || mix(s.soleColor, "#000000", 0.2); r.strokeStyle = grey(180); for (const x of [c, r]) { seam(x, cup, 0); x.stroke(); x.setLineDash([]); }
    if (s.brand) {
      for (const [x, col] of [[r, grey(215)], [c, mix(s.soleColor, "#000000", 0.13)]] as [Ctx, string][]) { x.save(); x.translate(275, 689); x.rotate(0.05); if (flip) x.scale(-1, 1); x.fillStyle = col; x.font = `800 19px "${face}"`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(s.brand.toUpperCase(), 0, -1, 90); x.restore(); }
    }
    return [e, re] as const;
  };
  const patch = (w: number, h: number, ground: string, ink: string, mark: boolean) => {
    const e = make(w * scale, h * scale), c = e.getContext("2d")!; c.scale(scale, scale); c.fillStyle = ground; c.fillRect(0, 0, w, h); c.fillStyle = ink; c.textAlign = "center"; c.textBaseline = "middle";
    if (mark && star) { c.save(); c.translate(w / 2, h * 0.24); c.scale(0.46, 0.46); c.translate(-325, -590); path(c, STAR, 2); c.fill(); c.restore(); }
    c.font = `800 ${h * (mark ? 0.34 : 0.46)}px "${face}"`; c.fillText(s.brand.toUpperCase(), w / 2, h * (mark ? (star ? 0.62 : 0.5) : 0.55), w * 0.8);
    if (mark) { c.fillStyle = mix(ground, "#000000", 0.35); c.fillRect(w * 0.08, h * 0.88, w * 0.84, h * 0.045); }
    return e;
  };
  const [label, r1] = upper(false), [back, r2] = upper(true), [so, r3] = sole(false), [sb, r4] = sole(true);
  return { maps: { label, back, sole: so, soleback: sb, tag: patch(512, 330, "#FAFAF8", s.textColor, true), heel: patch(640, 380, s.accentColor, s.pipingColor || s.textColor, false) }, relief: { label: r1, back: r2, sole: r3, soleback: r4 } };
}
/** Woven texture for laces. */
export function weave() {
  const e = make(128, 128), c = e.getContext("2d")!; c.fillStyle = "#808080"; c.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = (x + y) % 2 ? "#c8c8c8" : "#4a4a4a"; c.beginPath(); c.ellipse(x * 16 + 8, y * 16 + 8, 8, 6, (x + y) % 2 ? 0.7 : -0.7, 0, 7); c.fill(); }
  return e;
}
