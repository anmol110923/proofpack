"use client";
import { Fragment, useEffect, useRef, useState } from "react";
import { type ColourKey, colourParts, FINISHES, FONTS, LAYOUTS, LIGHTS, printChecks, SHAPE_NAMES, SHAPES, type Spec, svgProblem, UPS } from "@/lib/spec";
import type { getHistory, Mockup, Model } from "@/lib/store";
import type { Viewer } from "@/lib/viewer";
import { api, ColourBar, Copy, download, Icon, Stage, Status, usePoll, When } from "./client";
import Drape from "./drape";
import Parts from "./parts";
import { getModels, StlButton, useModel as modelSpec } from "./stl";
import { SHOE_AUTO, UPPERS } from "@/lib/spec";
type Full = Mockup & Awaited<ReturnType<typeof getHistory>>;
const same = (a: Spec, b: Spec) => (Object.keys(a) as (keyof Spec)[]).every((k) => a[k] === b[k] || (typeof a[k] === "object" && JSON.stringify(a[k]) === JSON.stringify(b[k])));

export default function Editor({ initial }: { initial: Full }) {
  const [m, setM] = useState(initial), [s, setS] = useState<Spec>(initial.spec), [tab, setTab] = useState<"design" | "feedback" | "versions">("design");
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), [share, setShare] = useState(false), [origin, setOrigin] = useState("");
  const [models, setModels] = useState<Model[]>([]); useEffect(() => { getModels().then(setModels).catch(() => {}); }, []);
  const v = useRef<Viewer | null>(null), [stage, setStage] = useState<Viewer | null>(null), dirty = !same(s, m.spec), locked = m.status === "approved", url = `/api/mockups/${m.id}`;
  const dirtyRef = useRef(dirty); dirtyRef.current = dirty;
  useEffect(() => { setOrigin(location.origin); const f = (e: BeforeUnloadEvent) => { if (dirtyRef.current) e.preventDefault(); }; addEventListener("beforeunload", f); return () => removeEventListener("beforeunload", f); }, []);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(""), 6000); return () => clearTimeout(t); }, [msg]);
  const take = (n: Full, spec = true) => { setM(n); if (spec) setS(n.spec); };
  // Picks up changes from Claude or the client. Unsaved work is never overwritten.
  usePoll(async () => {
    if (busy) return;
    const n = await api<Full>(url).catch(() => null); if (!n) return;
    if (n.version === m.version) return setM(n);
    if (!dirtyRef.current) { take(n); setMsg(`Updated to version ${n.version}`); }
    else setMsg(`Version ${n.version} was saved elsewhere. Discard your changes to load it.`);
  }, 3000);
  const set = <K extends keyof Spec>(k: K, x: Spec[K]) => { setMsg(""); setS((o) => ({ ...o, [k]: x, ...(k === "shape" && { drapeFit: "cover" as const }) })); };
  const act = async (fn: () => Promise<void>) => { setBusy(true); setMsg(""); try { await fn(); } catch (e: any) { setMsg(e.message); } setBusy(false); };
  const save = () => act(async () => { await api(url, "PUT", { spec: s, base: m.version }); const n = await api<Full>(url); take(n); setMsg(`Saved as version ${n.version}`); });
  const reload = () => act(async () => take(await api<Full>(url)));
  const reopen = () => act(async () => { await api(url, "POST"); take(await api<Full>(url)); setMsg("Reopened. Your client will need to approve again."); });
  const remove = () => { if (confirm(`Delete “${m.spec.name}”? Its client link and versions go too. This can’t be undone.`)) act(async () => { await api(url, "DELETE"); dirtyRef.current = false; location.href = "/studio"; }); };

  const text = (k: "name" | "brand" | "product" | "tagline" | "details" | "size", label: string, max: number) => <label className="f">{label}<input value={s[k]} maxLength={max} onChange={(e) => set(k, e.target.value)} /></label>;
  const pick = <K extends "shape" | "finish" | "layout" | "font" | "lighting" | "upper">(k: K, label: string, opts: readonly Spec[K][]) => <fieldset className="f"><legend>{label}</legend><div className="seg">{opts.map((o) => <button type="button" key={o} aria-pressed={s[k] === o} onClick={() => set(k, o)}>{k === "shape" ? SHAPE_NAMES[o as keyof typeof SHAPE_NAMES] : o}</button>)}</div></fieldset>;
  const col = (k: ColourKey | "backdrop", label: string) => <label className="c"><input type="color" value={s[k]} onChange={(e) => set(k, e.target.value)} /><span>{label}<small>{s[k].toUpperCase()}</small></span></label>;
  const checks = printChecks(s), client = `${origin}/p/${m.shareToken}`, embed = `<iframe src="${origin}/embed/${m.shareToken}" width="480" height="560" style="border:0" title="3D pack mockup"></iframe>`;
  return <main className="editor">
    <header className="top"><a href="/studio" className="iconbtn" aria-label="All mockups"><Icon n="back" /></a><h1>{s.name || "Untitled"}</h1><Status s={m.status} /><span className="ver">v{m.version}</span>
      <nav>{dirty && !locked && <button className="btn" disabled={busy} onClick={reload}>Discard</button>}
        {locked ? <button className="btn" disabled={busy} onClick={reopen}>Reopen to edit</button> : <button className="btn" disabled={busy || !dirty || !s.name.trim()} onClick={save}>{busy ? "Working…" : "Save version"}</button>}
        <button className="btn solid" aria-expanded={share} onClick={() => setShare(!share)}>Share with client</button></nav></header>
    <section className="view">
      <Stage spec={s} onReady={(x) => { v.current = x; setStage(x); }} label={`3D mockup: ${s.name}`} />
      <div className="cams" role="group" aria-label="View">{(["front", "angle", "back"] as const).map((x) => <button key={x} onClick={() => v.current?.face(x)}>{x}</button>)}<button onClick={() => download(v.current, s.name)}>Download PNG</button></div>
      <ColourBar s={s} />
      <p className="toast" role="status">{msg}</p>
      {share && <div className="share"><h2>Client link</h2>{dirty && <p className="warn">You have unsaved changes. Your client sees version {m.version}.</p>}<p>Anyone with this link can view, comment and approve.</p><div className="copyrow"><code>{client}</code><Copy text={client} className="solid" /></div><a href={client} target="_blank">Open client view</a><h2>Embed</h2><p>Put the live 3D pack on any website.</p><Copy text={embed}>Copy embed code</Copy></div>}
    </section>
    <aside className="panel">
      <div className="tabs" role="tablist">{(["design", "feedback", "versions"] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t}{t === "feedback" && m.feedback.length > 0 && <b>{m.feedback.length}</b>}</button>)}</div>
      {tab === "design" && <fieldset className="controls" disabled={locked}>
        {locked && <p className="warn">Approved by {m.approvedBy}. Reopen it to make changes.</p>}
        {checks.length > 0 && <ul className="checks" aria-label="Print checks">{checks.map((c) => <li key={c}>{c}</li>)}</ul>}
        <Group title="Content" open>{text("brand", "Brand", 40)}{text("product", "Product", 60)}{s.shape !== "sneaker" && <>{text("tagline", "Tagline", 90)}{text("details", "Details", 90)}{text("size", "Net quantity", 30)}
        <label className="f">Back of pack<textarea rows={4} maxLength={420} value={s.backText} onChange={(e) => set("backText", e.target.value)} /></label></>}</Group>
        <Group title="Colour" open><div className="cols">{colourParts(s).map(([k, n]) => <Fragment key={k}>{col(k, n)}</Fragment>)}</div>{s.shape === "sneaker" && <ShoeColours s={s} set={set} />}</Group>
        <Group title="Shape and finish" open>{pick("shape", "Shape", SHAPES.filter((x) => x !== "custom"))}
        <fieldset className="f"><legend>Your own shape</legend>{models.length > 0 && <div className="seg">{models.map((x) => <button type="button" key={x.id} className="own" aria-pressed={s.shape === "custom" && s.modelId === x.id} onClick={() => { setMsg(""); setS((o) => ({ ...o, ...modelSpec(x) })); }}>{x.name}</button>)}</div>}
          <div className="row"><StlButton disabled={locked} children={s.shape === "custom" ? "Replace STL" : "Upload STL"} onError={setMsg} onDone={(x, note) => { setModels((o) => [x, ...o]); setS((o) => ({ ...o, ...modelSpec(x) })); setMsg(note || `${x.name} added.`); }} />{s.shape === "custom" && s.modelId !== m.spec.modelId && <button type="button" className="btn" onClick={async () => { const id = s.modelId; if (!confirm("Delete this uploaded shape?")) return; try { await api(`/api/models/${id}`, "DELETE"); setModels((o) => o.filter((x) => x.id !== id)); setS((o) => ({ ...o, shape: m.spec.shape, modelId: m.spec.modelId })); } catch (e: any) { setMsg(e.message); } }}>Delete shape</button>}</div></fieldset>
        {s.shape === "custom" && <>
          <fieldset className="f"><legend>Print goes</legend><div className="seg">{(["wrap", "front"] as const).map((o) => <button type="button" key={o} aria-pressed={s.projection === o} onClick={() => set("projection", o)}>{o === "wrap" ? "Around it" : "Front and back"}</button>)}</div></fieldset>
          <fieldset className="f"><legend>Side that points up</legend><div className="seg up">{UPS.map((o) => <button type="button" key={o} aria-pressed={s.modelUp === o} onClick={() => set("modelUp", o)}>{o}</button>)}</div></fieldset>
          <label className="f">Turn the shape<input type="range" min={0} max={355} step={5} value={s.modelTurn} onChange={(e) => set("modelTurn", +e.target.value)} /></label>
          <label className="f">Print size<input type="range" min={0.3} max={1.5} step={0.05} value={s.printScale} onChange={(e) => set("printScale", +e.target.value)} /></label>
          <label className="f">Print height<input type="range" min={-0.45} max={0.45} step={0.01} value={s.printY} onChange={(e) => set("printY", +e.target.value)} /></label></>}{pick("finish", "Finish", FINISHES)}{s.shape === "pouch" && <label className="chk"><input type="checkbox" checked={s.valve} onChange={(e) => set("valve", e.target.checked)} />Coffee valve</label>}{s.shape === "sneaker" && <label className="chk"><input type="checkbox" checked={s.sidePatch} onChange={(e) => set("sidePatch", e.target.checked)} />Star side patch</label>}{s.shape === "sneaker" && pick("upper", "Upper material", UPPERS)}</Group>
        {s.shape === "custom" && <Group title="Move and colour parts" open><Parts s={s} model={models.find((x) => x.id === s.modelId)} viewer={stage} locked={locked} patch={(f) => { setMsg(""); setS((o) => ({ ...o, ...f(o) })); }} /></Group>}
        <Group title="Drape artwork" open={!!s.drapeId}><Drape s={s} saved={m.spec.drapeId} locked={locked} say={setMsg} patch={(p) => { setMsg(""); setS((o) => ({ ...o, ...p })); }} /></Group>
        <Group title="Label design">{s.shape !== "sneaker" && pick("layout", "Layout", LAYOUTS)}{pick("font", "Typeface", FONTS)}{s.shape !== "sneaker" && <>
        {s.artworkSvg && <><fieldset className="f"><legend>Artwork placement</legend><div className="seg">{(["emblem", "cover"] as const).map((o) => <button type="button" key={o} aria-pressed={s.artworkMode === o} onClick={() => set("artworkMode", o)}>{o === "emblem" ? "In the layout" : "Full cover"}</button>)}</div></fieldset>
          <label className="f">Artwork size<input type="range" min={0.3} max={2} step={0.05} value={s.artworkScale} onChange={(e) => set("artworkScale", +e.target.value)} /></label></>}
        <div className="row"><label className="btn">{s.artworkSvg ? "Replace artwork" : "Add SVG artwork"}<input type="file" accept=".svg,image/svg+xml" hidden disabled={locked} onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const t = (await f.text()).trim().replace(/^<\?xml[^>]*\?>\s*/, ""); const p = t.length > 60000 ? "That SVG is over 60 KB. Simplify it and try again." : svgProblem(t); if (p) setMsg(p); else set("artworkSvg", t); }} /></label>{s.artworkSvg && <button type="button" className="btn" onClick={() => set("artworkSvg", "")}>Remove artwork</button>}</div></>}</Group>
        <Group title="Scene">{pick("lighting", "Lighting", LIGHTS)}<div className="cols">{col("backdrop", "Backdrop")}</div></Group>
        <Group title="Mockup">{text("name", "Name", 80)}
        <button type="button" className="btn danger" onClick={remove}>Delete mockup</button></Group>
      </fieldset>}
      {tab === "feedback" && (m.feedback.length ? <Feed items={m.feedback} /> : <p className="none">No feedback yet. Share the client link to get comments or approval.</p>)}
      {tab === "versions" && <ul className="versions">{m.versions.map((x) => <li key={x.version}><div><strong>Version {x.version}</strong><span>{x.source === "claude" ? "Claude" : "Edited by hand"}, <When d={x.createdAt} /></span></div>{x.version === m.version ? <em>Current</em> : <button className="btn" disabled={locked} onClick={() => { setS(x.spec); setMsg(`Showing version ${x.version}. Save to restore it.`); }}>Load</button>}</li>)}</ul>}
    </aside>
  </main>;
}
const Group = ({ title, open, children }: { title: string; open?: boolean; children: React.ReactNode }) => <details className="group" open={open}><summary>{title}</summary><div>{children}</div></details>;
function ShoeColours({ s, set }: { s: Spec; set: (k: any, v: any) => void }) {
  return <div className="cols">{SHOE_AUTO.map(([k, n, from]) => { const v = s[k] || s[from]; return <label className="c" key={k}><input type="color" value={v} onChange={(e) => set(k, e.target.value)} /><span>{n}<small>{s[k] ? v.toUpperCase() : "Auto"}</small></span></label>; })}</div>;
}
export function Feed({ items }: { items: Full["feedback"] }) {
  return <ul className="feed">{items.map((f) => <li key={f.id} className={f.kind}><strong>{f.author}</strong> <span>{f.kind === "approve" ? "approved" : f.kind === "changes" ? "asked for changes on" : "commented on"} version {f.version}, <When d={f.createdAt} /></span>{f.body && <p>{f.body}</p>}</li>)}</ul>;
}
