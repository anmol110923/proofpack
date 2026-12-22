"use client";
import { useEffect, useState } from "react";
import type { Artwork, Mockup, Model } from "@/lib/store";
import { SAMPLES } from "@/lib/samples";
import { SHOWCASE } from "@/lib/showcase";
import { SHAPE_NAMES, type Spec } from "@/lib/spec";
import { ARTWORK_TYPES } from "@/lib/artwork";
import { uploadArtwork } from "./drape";
import { getModels, StlButton, useModel as modelSpec } from "./stl";
import { api, Copy, Icon, Logo, Status, Thumb, usePoll, When } from "./client";
const ASK = "Use Proofpack to make a stand-up pouch for Monsoon Chai, a loose-leaf masala chai brand. Deep green matte pack, warm gold accents, and an illustration of a steaming chai glass with cardamom. 200 g.";
const VIEWS = [["mockups", "Mockups", "grid"], ["templates", "Templates", "box"], ["library", "Library", "layers"], ["connect", "Connect Claude", "plug"]] as const;
type View = (typeof VIEWS)[number][0];
const FILTERS = [["all", "All"], ["draft", "Draft"], ["changes", "Changes requested"], ["approved", "Approved"]] as const;

export default function Studio({ initial, mcp, studioKey }: { initial: Mockup[]; mcp: string; studioKey: string }) {
  const [list, set] = useState(initial), [view, setView] = useState<View>("mockups"), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const [q, setQ] = useState(""), [filter, setFilter] = useState<string>("all"), [rows, setRows] = useState(false);
  useEffect(() => {
    const f = () => { const h = location.hash.slice(1); setView(VIEWS.some(([v]) => v === h) ? (h as View) : "mockups"); }; f(); addEventListener("hashchange", f);
    try { setRows(localStorage.getItem("pp_rows") === "1"); } catch { /* private window */ }
    return () => removeEventListener("hashchange", f);
  }, []);
  const layout = (r: boolean) => { setRows(r); try { localStorage.setItem("pp_rows", r ? "1" : "0"); } catch { /* private window */ } };
  usePoll(() => api<Mockup[]>("/api/mockups").then(set).catch(() => {}), 3000);
  const add = async (s: object) => { setBusy(true); setErr(""); try { const m = await api<Mockup>("/api/mockups", "POST", s); location.href = `/studio/${m.id}`; } catch (e: any) { setErr(e.message); setBusy(false); } };
  const shown = list.filter((m) => (filter === "all" || m.status === filter) && `${m.spec.name} ${m.spec.brand} ${m.spec.product} ${SHAPE_NAMES[m.spec.shape]}`.toLowerCase().includes(q.trim().toLowerCase()));
  const count = (f: string) => (f === "all" ? list.length : list.filter((m) => m.status === f).length);
  return <div className="shell">
    <aside className="side"><Logo /><nav aria-label="Studio">{VIEWS.map(([v, t, i]) => <a key={v} href={`#${v}`} aria-current={view === v ? "page" : undefined}><Icon n={i} />{t}</a>)}</nav>
      <div className="keybox"><p>Your studio key opens this studio in another browser. Keep it private.</p><Copy text={studioKey}>Copy studio key</Copy></div></aside>
    <main className="work">
      <header className="workhead"><h1>{VIEWS.find(([v]) => v === view)![1]}</h1>
        {view === "mockups" && <nav><StlButton disabled={busy} onError={setErr} onDone={(m) => add({ ...modelSpec(m), name: m.name, layout: "classic" })} /><button className="btn solid" disabled={busy} onClick={() => add({})}>New mockup</button></nav>}</header>
      {err && <p className="err" role="alert">{err}</p>}
      {view === "mockups" && (list.length ? <>
        <div className="tools"><div className="filters" role="group" aria-label="Filter by status">{FILTERS.map(([f, t]) => <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{t}<b>{count(f)}</b></button>)}</div>
          <label className="search"><Icon n="search" /><span className="sr">Search mockups</span><input type="search" value={q} placeholder="Search mockups" onChange={(e) => setQ(e.target.value)} /></label>
          <div className="toggle" role="group" aria-label="Layout"><button aria-pressed={!rows} aria-label="Grid" onClick={() => layout(false)}><Icon n="grid" /></button><button aria-pressed={rows} aria-label="List" onClick={() => layout(true)}><Icon n="list" /></button></div></div>
        {!shown.length ? <p className="none pad">Nothing matches. Try another search or status.</p> : rows
          ? <div className="tablewrap"><table><thead><tr><th>Mockup</th><th>Shape</th><th>Status</th><th>Version</th><th>Comments</th><th>Last changed</th></tr></thead><tbody>{shown.map((m) => <tr key={m.id}><td><a href={`/studio/${m.id}`}><Thumb key={m.version} id={`${m.id}:${m.version}`} spec={m.spec} /><strong>{m.spec.name}</strong></a></td><td>{SHAPE_NAMES[m.spec.shape]}</td><td><Status s={m.status} /></td><td>{m.version}</td><td>{m.feedbackCount}</td><td>{m.source === "claude" ? "Claude" : "By hand"}, <When d={m.updatedAt} /></td></tr>)}</tbody></table></div>
          : <ul className="grid">{shown.map((m) => <li key={m.id}><a href={`/studio/${m.id}`}><Thumb key={m.version} id={`${m.id}:${m.version}`} spec={m.spec} /><span className="cardhead"><strong>{m.spec.name}</strong><Status s={m.status} /></span><span className="meta">{SHAPE_NAMES[m.spec.shape]}, version {m.version}, <When d={m.updatedAt} />{m.source === "claude" && ", by Claude"}</span></a></li>)}</ul>}
      </> : <div className="blank"><h2>Start your first mockup</h2><p>Ask Claude for one, open a template, or begin with a blank pack.</p><div className="row"><a className="btn solid" href="#connect">Connect Claude</a><a className="btn" href="#templates">Browse templates</a></div></div>)}
      {view === "templates" && <><Templates title="Product recreations" note="Unofficial recreations of products on sale today. Names and marks belong to their owners." list={SHOWCASE} busy={busy} add={add} /><Templates title="Pack templates" list={SAMPLES} busy={busy} add={add} /></>}
      {view === "library" && <Library say={setErr} busy={busy} add={add} />}
      {view === "connect" && <section className="connect">
        <ol className="steps"><li>In Claude, open <b>Settings</b>, then <b>Connectors</b>, and choose <b>Add custom connector</b>.</li>
          <li>Name it <b>Proofpack</b>, paste this link and add it.<div className="copyrow"><code>{mcp}</code><Copy text={mcp} className="solid">Copy MCP link</Copy></div><span className="fine">This link works like a password: anyone who has it can edit this studio.</span></li>
          <li>Start a new chat, turn Proofpack on, and ask for a product. It appears here within a few seconds.</li></ol>
        <div className="try"><h2>Try asking</h2><blockquote>{ASK}</blockquote><Copy text={ASK}>Copy request</Copy></div></section>}
    </main>
  </div>;
}
function Templates({ title, note, list, busy, add }: { title: string; note?: string; list: Spec[]; busy: boolean; add: (s: object) => void }) {
  return <section className="block"><h2>{title}</h2>{note && <p className="fine">{note}</p>}<ul className="grid">{list.map((s) => <li key={s.name}><button disabled={busy} onClick={() => add(s)}><Thumb id={`tpl:${s.name}`} spec={s} /><span className="cardhead"><strong>{s.name}</strong></span><span className="meta">{SHAPE_NAMES[s.shape]}</span></button></li>)}</ul></section>;
}
function Library({ say, busy, add }: { say: (m: string) => void; busy: boolean; add: (s: object) => void }) {
  const [models, setModels] = useState<Model[] | null>(null), [art, setArt] = useState<Artwork[] | null>(null), [up, setUp] = useState("");
  useEffect(() => { getModels().then(setModels).catch((e) => say(e.message)); api<Artwork[]>("/api/images").then(setArt).catch((e) => say(e.message)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const drop = async (kind: "models" | "images", id: string, name: string) => { if (!confirm(`Delete “${name}”? This can’t be undone.`)) return; say(""); try { await api(`/api/${kind}/${id}`, "DELETE"); if (kind === "models") setModels((o) => o!.filter((x) => x.id !== id)); else setArt((o) => o!.filter((x) => x.id !== id)); } catch (e: any) { say(e.message); } };
  return <>
    <section className="block"><div className="blockhead"><h2>Shapes</h2><StlButton onError={say} onDone={(m) => setModels((o) => [m, ...(o ?? [])])} /></div>
      {models?.length === 0 && <p className="none">No shapes yet. Upload an STL to design on your own product.</p>}
      {!!models?.length && <ul className="files">{models.map((m) => <li key={m.id}><Icon n="box" /><div><strong>{m.name}</strong><span>{m.tris.toLocaleString("en")} triangles</span></div><button className="btn" disabled={busy} onClick={() => add({ ...modelSpec(m), name: m.name })}>New mockup</button><button className="btn quiet" onClick={() => drop("models", m.id, m.name)}>Delete</button></li>)}</ul>}</section>
    <section className="block"><div className="blockhead"><h2>Artwork</h2><label className={`btn${up ? " off" : ""}`}>{up || "Upload TIFF"}<input type="file" className="sr" accept={ARTWORK_TYPES} disabled={!!up} onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; say(""); try { const r = await uploadArtwork(f, setUp); setArt((o) => [r.art, ...(o ?? [])]); } catch (x: any) { say(x.message); } setUp(""); }} /></label></div>
      {art?.length === 0 && <p className="none">No artwork yet. Upload a TIFF, PNG or JPG to drape over a product.</p>}
      {!!art?.length && <ul className="files">{art.map((a) => <li key={a.id}><img src={`/api/images/${a.id}`} alt="" loading="lazy" /><div><strong>{a.name}</strong><span>{a.w} × {a.h} px</span></div><button className="btn quiet" onClick={() => drop("images", a.id, a.name)}>Delete</button></li>)}</ul>}</section></>;
}
