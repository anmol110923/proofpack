"use client";
import { useEffect, useState } from "react";
import type { Part, Spec } from "@/lib/spec";
import type { Model } from "@/lib/store";
import type { Picked, Viewer } from "@/lib/viewer";
const BLANK: Omit<Part, "i"> = { name: "", color: "", x: 0, y: 0, z: 0, turn: 0, hide: false };
const plain = (p: Part) => (Object.keys(BLANK) as (keyof typeof BLANK)[]).every((k) => p[k] === BLANK[k]);
export const withPart = (s: Spec, i: number, c: Partial<Part>): Part[] => [...s.parts.filter((p) => p.i !== i), { ...BLANK, i, ...s.parts.find((p) => p.i === i), ...c }].filter((p) => !plain(p)).sort((a, b) => a.i - b.i);
/** Move, colour, turn or hide the separate pieces of an uploaded STL, or shift the whole thing. */
export default function Parts({ s, model, viewer, locked, patch }: { s: Spec; model?: Model; viewer: Viewer | null; locked: boolean; patch: (f: (s: Spec) => Partial<Spec>) => void }) {
  const [sel, setSel] = useState<Picked>(null), list = model?.info.parts ?? [], p = typeof sel === "number" ? { ...BLANK, i: sel, ...s.parts.find((x) => x.i === sel) } : null;
  useEffect(() => {
    if (!viewer || locked) return;
    viewer.setMover({ pick: setSel, part: (i, at) => patch((o) => ({ parts: withPart(o, i, at) })), model: (at) => patch(() => ({ modelX: at.x, modelY: at.y, modelZ: at.z })) });
    return () => viewer.setMover(null);
  }, [viewer, locked]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { viewer?.select(sel); }, [viewer, sel]);
  useEffect(() => { setSel(null); }, [s.modelId]);
  const nameOf = (i: number) => s.parts.find((x) => x.i === i)?.name || `Part ${i + 1}`;
  const slide = (label: string, v: number, min: number, max: number, step: number, on: (n: number) => void) => <label className="f">{label}<input type="range" min={min} max={max} step={step} value={v} onChange={(e) => on(+e.target.value)} /></label>;
  const set = (c: Partial<Part>) => patch((o) => ({ parts: withPart(o, p!.i, c) }));
  return <>
    <p className="fine">Click a part on the model or in this list, then drag its arrows.</p>
    <div className="seg"><button type="button" className="own" aria-pressed={sel === "all"} onClick={() => setSel(sel === "all" ? null : "all")}>Whole model</button>
      {list.map(({ i }) => { const x = s.parts.find((q) => q.i === i); return <button type="button" key={i} className={`own${x?.hide ? " gone" : ""}`} aria-pressed={sel === i} onClick={() => setSel(sel === i ? null : i)}>{x?.color && <i className="dot" style={{ background: x.color }} />}{nameOf(i)}</button>; })}</div>
    {sel === "all" && <>
      {slide("Left and right", s.modelX, -1, 1, 0.005, (n) => patch(() => ({ modelX: n })))}{slide("Lift", s.modelY, 0, 1, 0.005, (n) => patch(() => ({ modelY: n })))}{slide("Back and forward", s.modelZ, -1, 1, 0.005, (n) => patch(() => ({ modelZ: n })))}
      {slide("Lean", s.modelTilt, -90, 90, 1, (n) => patch(() => ({ modelTilt: n })))}
      <div className="row"><button type="button" className="btn" onClick={() => patch(() => ({ modelX: 0, modelY: 0, modelZ: 0, modelTilt: 0 }))}>Put model back</button></div></>}
    {p && <>
      <label className="f">Part name<input value={p.name} maxLength={40} placeholder={`Part ${p.i + 1}`} onChange={(e) => set({ name: e.target.value })} /></label>
      <label className="chk"><input type="checkbox" checked={!!p.color} onChange={(e) => set({ color: e.target.checked ? s.accentColor : "" })} />Own colour</label>
      {p.color && <label className="c"><input type="color" value={p.color} onChange={(e) => set({ color: e.target.value })} /><span>Part colour<small>{p.color.toUpperCase()}</small></span></label>}
      <label className="chk"><input type="checkbox" checked={p.hide} onChange={(e) => set({ hide: e.target.checked })} />Hide this part</label>
      {slide("Left and right", p.x, -1, 1, 0.005, (n) => set({ x: n }))}{slide("Up and down", p.y, -1, 1, 0.005, (n) => set({ y: n }))}{slide("Back and forward", p.z, -1, 1, 0.005, (n) => set({ z: n }))}{slide("Swing round the model", p.turn, -180, 180, 1, (n) => set({ turn: n }))}
      <div className="row"><button type="button" className="btn" onClick={() => set({ x: 0, y: 0, z: 0, turn: 0, hide: false })}>Put part back</button></div></>}
    {s.parts.some((x) => x.x || x.y || x.z || x.turn || x.hide) && <div className="row"><button type="button" className="btn" onClick={() => patch((o) => ({ parts: o.parts.map((x) => ({ ...x, x: 0, y: 0, z: 0, turn: 0, hide: false })).filter((x) => !plain(x)) }))}>Put every part back</button></div>}
  </>;
}
