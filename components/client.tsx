"use client";
import { useEffect, useRef, useState } from "react";
import { colourParts, type Spec } from "@/lib/spec";
import type { Viewer } from "@/lib/viewer";

export async function api<T = any>(url: string, method = "GET", body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch(url, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new Error("You seem to be offline. Check your connection and try again."); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error ?? "Something went wrong. Try again."), { status: r.status });
  return j;
}
export function when(d: string) {
  const s = (Date.now() - +new Date(d)) / 1000;
  return s < 60 ? "just now" : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
export function Stage({ spec, spin, onReady, label }: { spec: Spec; spin?: boolean; onReady?: (v: Viewer) => void; label: string }) {
  const el = useRef<HTMLCanvasElement>(null), v = useRef<Viewer | null>(null), latest = useRef(spec);
  const [state, setState] = useState<"loading" | "ok" | "fail">("loading");
  latest.current = spec;
  useEffect(() => {
    let off = false;
    import("@/lib/viewer").then(async ({ Viewer }) => {
      if (off || !el.current) return;
      const x = (v.current = new Viewer(el.current, { interactive: true, spin }));
      await x.show(latest.current);
      if (!off) { setState("ok"); onReady?.(x); }
    }).catch((e) => { console.error(e); if (!off) setState("fail"); });
    return () => { off = true; v.current?.dispose(); v.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { const t = setTimeout(() => v.current?.show(spec).catch(console.error), 60); return () => clearTimeout(t); }, [spec]);
  return <div className="stage" style={{ background: spec.backdrop }}>
    <canvas ref={el} role="img" aria-label={label} className={state} />
    {state === "loading" && <p className="stage-msg">Loading 3D model…</p>}
    {state === "fail" && <p className="stage-msg">This browser couldn’t start 3D graphics. Turn on hardware acceleration or try another browser.</p>}
  </div>;
}
/** Times depend on the viewer's clock and locale, so server and browser text may differ. */
export const When = ({ d }: { d: string }) => <time dateTime={new Date(d).toISOString()} suppressHydrationWarning>{when(d)}</time>;
export function Copy({ text, children = "Copy", className = "" }: { text: string; children?: React.ReactNode; className?: string }) {
  const [done, set] = useState(false);
  return <button type="button" className={`btn ${className}`} onClick={async () => { try { await navigator.clipboard.writeText(text); set(true); setTimeout(() => set(false), 1600); } catch { prompt("Copy this:", text); } }}>{done ? "Copied" : children}</button>;
}
export function Status({ s }: { s: string }) { return <span className={`status ${s}`}>{s === "changes" ? "Changes requested" : s === "approved" ? "Approved" : "Draft"}</span>; }
/** Printer's colour bar, built from the colours really used on the pack. */
export function ColourBar({ s }: { s: Spec }) {
  const c = [...new Set(colourParts(s).filter(([k]) => k !== "textColor" || !s.drapeId || s.drapeText).map(([k]) => s[k].toUpperCase()))];
  return <ul className="bar" aria-label="Pack colours">{c.map((x) => <li key={x}><i style={{ background: x }} />{x}</li>)}</ul>;
}
/** Still picture of a design, rendered once by a shared hidden canvas. */
export function Thumb({ id, spec }: { id: string; spec: Spec }) {
  const [src, set] = useState("");
  useEffect(() => { let on = true; import("@/lib/viewer").then((v) => v.thumbnail(id, spec)).then((u) => on && set(u)).catch(console.error); return () => { on = false; }; }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span className="thumb" style={{ background: spec.backdrop }}>{src && <img src={src} alt="" />}</span>;
}
const ICONS = { grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z", list: "M4 6h16M4 12h16M4 18h16", box: "M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10", layers: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5", plug: "M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4", search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4", back: "M15 5l-7 7 7 7", key: "M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM11 12l9-9M16 7l3 3" };
export const Icon = ({ n }: { n: keyof typeof ICONS }) => <svg className="ic" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d={ICONS[n]} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>;
export function Logo() { return <a href="/" className="logo"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="6.2" /><path d="M12 0v24M0 12h24" /></g></svg>Proofpack</a>; }
export function usePoll(fn: () => void, ms: number) {
  const f = useRef(fn); f.current = fn;
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) f.current(); }, ms); return () => clearInterval(t); }, [ms]);
}
export function download(v: Viewer | null, name: string) {
  if (!v) return;
  const a = document.createElement("a"); a.href = v.snap(2000, 2400); a.download = name.replace(/[^\w]+/g, "-").toLowerCase().replace(/^-|-$/g, "") + ".png"; a.click();
}
