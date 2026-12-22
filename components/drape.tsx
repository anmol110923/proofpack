"use client";
import { useEffect, useState } from "react";
import { ARTWORK_TYPES } from "@/lib/artwork";
import { sheetRatio } from "@/lib/label";
import type { Spec } from "@/lib/spec";
import type { Artwork } from "@/lib/store";
import { api } from "./client";
/** Reads the file in the browser and uploads a web-sized copy. */
export async function uploadArtwork(f: File, step: (m: string) => void): Promise<{ art: Artwork; cmyk: boolean }> {
  step("Reading artwork…"); await new Promise((r) => setTimeout(r, 40));
  const { blob, w, h, cmyk } = await (await import("@/lib/artwork")).readArtwork(f);
  step("Uploading…");
  const r = await fetch(`/api/images?w=${w}&h=${h}&name=${encodeURIComponent(f.name.replace(/\.\w+$/, "").slice(0, 60))}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: blob });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? "The upload didn’t finish. Try again.");
  return { art: j, cmyk: !!cmyk };
}
const WRAPS = ["can", "slimcan", "flask", "bottle", "dropper", "pump", "jar", "tub"];
export default function Drape({ s, saved, locked, patch, say }: { s: Spec; saved: string; locked: boolean; patch: (p: Partial<Spec>) => void; say: (m: string) => void }) {
  const [list, setList] = useState<Artwork[]>([]), [busy, setBusy] = useState("");
  useEffect(() => { api<Artwork[]>("/api/images").then(setList).catch(() => {}); }, []);
  const round = WRAPS.includes(s.shape) || (s.shape === "custom" && s.projection === "wrap");
  // Artwork made to the pack's wrap size goes edge to edge, so its two ends meet at the back
  const exact = (a: Artwork) => { const r = sheetRatio(s.shape); return r > 0 && Math.abs(a.w / a.h / r - 1) < 0.08; };
  const use = (a: Artwork) => patch({ drapeId: a.id, drapeArea: round && a.w / a.h < 1.8 ? "front" : "all", drapeFit: exact(a) ? "stretch" : "cover", drapeScale: 1, drapeX: 0, drapeY: 0, drapeTurn: 0 });
  const upload = async (f: File) => {
    try {
      const { art: j, cmyk } = await uploadArtwork(f, setBusy);
      setList((o) => [j, ...o]); use(j); say(cmyk ? "Artwork draped. It’s a CMYK file, so screen colours are approximate." : "Artwork draped.");
    } catch (e: any) { say(e.message); }
    setBusy("");
  };
  const del = async () => { const id = s.drapeId; if (!confirm("Delete this artwork?")) return; try { await api(`/api/images/${id}`, "DELETE"); setList((o) => o.filter((x) => x.id !== id)); patch({ drapeId: "" }); } catch (e: any) { say(e.message); } };
  const seg = <K extends "drapeArea" | "drapeFit">(k: K, label: string, o: [Spec[K], string][]) => <fieldset className="f"><legend>{label}</legend><div className="seg">{o.map(([v, t]) => <button type="button" key={v} className="own" aria-pressed={s[k] === v} onClick={() => patch({ [k]: v } as Partial<Spec>)}>{t}</button>)}</div></fieldset>;
  const slide = (k: "drapeScale" | "drapeX" | "drapeY" | "drapeTurn", label: string, min: number, max: number, step: number) => <label className="f">{label}<input type="range" min={min} max={max} step={step} value={s[k]} onChange={(e) => patch({ [k]: +e.target.value })} /></label>;
  return <>
    {!s.drapeId && <p className="fine">Upload a finished design and it wraps over the pack. TIFF, PNG or JPG.</p>}
    {list.length > 0 && <div className="arts">{list.map((a) => <button type="button" key={a.id} aria-pressed={s.drapeId === a.id} aria-label={`Drape ${a.name}`} title={a.name} onClick={() => use(a)}><img src={`/api/images/${a.id}`} alt="" loading="lazy" /></button>)}</div>}
    <div className="row"><label className={`btn${locked || busy ? " off" : ""}`}>{busy || "Upload TIFF"}<input type="file" className="sr" accept={ARTWORK_TYPES} disabled={locked || !!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} /></label>
      {s.drapeId && <button type="button" className="btn" onClick={() => patch({ drapeId: "" })}>Take off</button>}{s.drapeId && s.drapeId !== saved && <button type="button" className="btn" onClick={del}>Delete file</button>}</div>
    {s.drapeId && <>
      {seg("drapeArea", "Covers", s.shape === "sneaker" ? [["all", "Whole upper"], ["front", "Base leather"]] : [["all", round ? "All the way round" : "Every side"], ["front", "Front only"]])}
      {seg("drapeFit", "Fit", [["cover", "Fill"], ["contain", "Show it all"], ["stretch", "Stretch"]])}
      {slide("drapeScale", "Size", 0.2, 3, 0.02)}{slide("drapeX", round ? "Slide round" : "Left and right", -0.5, 0.5, 0.005)}{slide("drapeY", "Up and down", -0.5, 0.5, 0.005)}{slide("drapeTurn", "Rotate", -180, 180, 1)}
      {s.shape !== "sneaker" && <label className="chk"><input type="checkbox" checked={s.drapeText} onChange={(e) => patch({ drapeText: e.target.checked })} />Keep the label text on top</label>}</>}
  </>;
}
