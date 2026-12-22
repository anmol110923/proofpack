"use client";
import { useEffect, useState } from "react";
import { SAMPLES } from "@/lib/samples";
import { SHOWCASE } from "@/lib/showcase";
import { contrast, SHAPE_NAMES } from "@/lib/spec";
import { api, ColourBar, Logo, Stage, Thumb } from "./client";
import { OpenStudio } from "./open";
const ALL = [...SHOWCASE, ...SAMPLES];
const FACTS: [string, string][] = [
  ["Thirteen built-in shapes", "Cartons, cans, pouches, bottles, a steel water bottle, tubes, jars, a glass perfume bottle and a panelled sneaker. Upload an STL for anything else."],
  ["Print files, draped", "Drop in a TIFF, PNG or JPG and it wraps over the surface. CMYK files open in the browser."],
  ["Every save is a version", "See who made each change, Claude or a person, and load any earlier version back."],
  ["Approval locks the design", "A client approves the exact version on their screen. Nobody can edit it until you reopen it."],
  ["Print checks", "Low contrast, missing net quantity and overlong names are flagged before your client sees them."],
  ["Ready to hand over", "Export a 2000 × 2400 PNG, or embed the live 3D product on any page."],
];
export default function Home({ hasStudio }: { hasStudio: boolean }) {
  const [i, set] = useState(0), [idle, setIdle] = useState(false), s = ALL[i], dark = contrast(s.backdrop, "#FFFFFF") > 6;
  // Let the main product appear before drawing the small ones
  useEffect(() => { const t = setTimeout(() => setIdle(true), 1400); return () => clearTimeout(t); }, []);
  const start = hasStudio ? <a className="btn solid big" href="/studio">Open your studio</a> : <NewStudio />;
  return <main className="home">
    <section className={`hero${dark ? " dark" : ""}`} style={{ background: s.backdrop }}>
      <header className="top"><Logo /><nav><a className="navlink" href="#how">How it works</a><a className="navlink" href="#capabilities">Capabilities</a><a className="navlink" href="#connect">Connect Claude</a>{hasStudio ? <a className="btn" href="/studio">Open studio</a> : <a className="btn" href="#open">Sign in with key</a>}</nav></header>
      <div className="pitch">
        <h1>Product mockups your client can turn, check and approve</h1>
        <p className="lead">Describe a product to Claude and it arrives here in 3D. Adjust it by hand, then send one link for sign-off.</p>
        {start}
      </div>
      <Stage spec={s} spin label={`3D mockup of ${s.brand} ${s.product}. Drag to turn it.`} />
      <div className="caption"><strong>{s.brand} {s.product}</strong><ColourBar s={s} /></div>
      <div className="rail" role="group" aria-label="Choose a product">{ALL.map((x, n) => <button key={x.name} aria-pressed={n === i} onClick={() => set(n)}>{idle ? <Thumb id={`home:${x.name}`} spec={x} /> : <span className="thumb" style={{ background: x.backdrop }} />}<span>{SHAPE_NAMES[x.shape]}</span></button>)}</div>
    </section>
    <section className="band" id="how"><h2>From request to signed-off design</h2>
      <div className="flow">
        <article><div className="vig ask"><p>Make a matte black coffee pouch for Ember Roasters, with an orange sun on the label.</p><span>create_mockup</span></div><h3>Claude designs it</h3><p>It writes the copy, picks the colours and draws the label art, using your own Claude plan.</p></article>
        <article><div className="vig edit">{[["Pack", "#1F2024"], ["Text", "#F6EBDD"], ["Accent", "#EE6C2D"]].map(([n, c]) => <p key={n}><i style={{ background: c }} />{n}<code>{c}</code></p>)}</div><h3>Your team refines it</h3><p>Change words, colours, finish, shape or artwork. The product updates as you type.</p></article>
        <article><div className="vig ok"><div className="stamp">Approved<small>v4, Asha Menon</small></div></div><h3>Your client signs it off</h3><p>They open a link on any phone, turn the product round, comment, and approve.</p></article>
      </div></section>
    <section className="band split" id="capabilities"><h2>What the studio handles</h2><dl>{FACTS.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl></section>
    <section className="band split" id="connect"><div><h2>Runs from Claude</h2><p className="lead">Proofpack connects over MCP. There is no AI inside the app and no API key to manage.</p></div>
      <ol className="steps"><li>Create a studio and copy its private MCP link.</li><li>In Claude, open Settings, then Connectors, and add a custom connector with that link.</li><li>Ask for a product. It appears in your studio within a few seconds.</li></ol></section>
    {!hasStudio && <section id="open" className="band split"><div><h2>Already have a studio?</h2><p className="lead">Paste your studio key or MCP link to open it in this browser.</p></div><OpenStudio /></section>}
    <footer className="foot"><Logo /><p>The Comet, FIKN and Diet Coke designs are unofficial recreations made to show what the studio can do. Proofpack isn’t affiliated with those companies, and their names and marks belong to them.</p></footer>
  </main>;
}
export function NewStudio() {
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  return <><button className="btn solid big" disabled={busy} onClick={async () => { setBusy(true); try { await api("/api/studio", "POST", {}); location.href = "/studio"; } catch (e: any) { setErr(e.message); setBusy(false); } }}>{busy ? "Creating studio…" : "Create a free studio"}</button>{err && <p className="err" role="alert">{err}</p>}</>;
}
