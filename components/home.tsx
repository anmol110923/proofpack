"use client";
import { useEffect, useRef, useState } from "react";
import { SAMPLES } from "@/lib/samples";
import { SHOWCASE } from "@/lib/showcase";
import { contrast, SHAPE_NAMES, type Spec } from "@/lib/spec";
import { api, ColourBar, Logo, Stage, Thumb } from "./client";
import { OpenStudio } from "./open";
import "./home.css";

const ALL = [...SHOWCASE, ...SAMPLES], find = (n: string) => ALL.find((s) => s.name.startsWith(n))!;
const COMET = SHOWCASE.filter((s) => s.shape === "sneaker");
const HERO = [...COMET, ...["Ridgeline", "FIKN", "Goodbrew", "Ember"].map(find)];
const SHELF: [string, string[]][] = [
  ["Footwear", [...COMET.map((s) => s.name), "Northlane"]],
  ["Drinks", ["Goodbrew", "Diet Coke", "Tidal", "Ridgeline"]],
  ["Food", ["Monsoon", "Ember", "Oat & Co", "Stonepine"]],
  ["Beauty", ["FIKN", "Lune", "Fernhill", "Petal Post", "Harbour"]],
];
const unofficial = (s: Spec) => SHOWCASE.includes(s);
const RECORD: [string, string, string, string][] = [
  ["Version 1", "Claude", "Designed from the brief", ""],
  ["Version 2", "By hand", "Tagline and finish changed", ""],
  ["Version 2", "Asha Menon, client", "“Can the sun be a little bigger?”", "changes"],
  ["Version 3", "Claude", "Artwork enlarged, hand edits kept", ""],
  ["Version 3", "Asha Menon, client", "Signed off and locked", "approved"],
];
const TOOLS: [string, string][] = [
  ["Thirteen product shapes", "Cartons, cans, pouches, bottles, tubes, jars, a glass perfume bottle and a panelled sneaker. For anything else, upload an STL of up to 80 MB."],
  ["Your print files", "Drop in a TIFF, PNG or JPG and it wraps over the product. CMYK TIFFs open in the browser, up to 200 MB."],
  ["Materials you can see", "Matte, satin, gloss, metallic and powder coat for packs. Leather, suede and canvas for shoes."],
  ["Checks before you share", "Low contrast, a missing net quantity and overlong names are flagged while there is still time to fix them."],
  ["Ready for the deck", "Export a 2000 × 2400 PNG, or embed the live 3D product on any page."],
  ["Works from Claude", "Claude writes the copy and draws the artwork on your own plan, then builds the mockup in your studio."],
];
const CONTROL: [string, string][] = [
  ["Private by default", "Each studio opens only with its own key. Client links are separate, and never reveal it."],
  ["Locked on approval", "An approved design can’t be edited by anyone, including Claude, until a person reopens it."],
  ["No accidental overwrites", "If two people save at once, the later save is stopped instead of replacing the first."],
  ["No AI inside the app", "Proofpack makes no AI calls and holds no AI keys. Claude connects to it from your side."],
];
const FAQ: [string, string][] = [
  ["Does my client need an account?", "No. They open a link on any phone or computer, turn the product round, comment, and approve or ask for changes."],
  ["Do I need Claude?", "Only to have designs made for you. You can also start from a template and do everything by hand."],
  ["Can I use artwork we already have?", "Yes. Upload a flattened TIFF, PNG or JPG and it wraps over the product, so you can go straight to review."],
  ["Is an approval legally binding?", "It records a typed name, the time and the exact version. It isn’t a legal e-signature."],
  ["Do you have single sign-on or user roles?", "Not yet. Everyone in a studio shares one private key, so treat it like a password."],
  ["Are the exports ready for print?", "No. PNG exports are for presentations and reviews. Keep your printer’s own artwork file as the master."],
];

/** Draws its picture only when it is about to be seen, so a long page still opens quickly. */
function Shot({ s }: { s: Spec }) {
  const el = useRef<HTMLSpanElement>(null), [on, set] = useState(false);
  useEffect(() => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { set(true); o.disconnect(); } }, { rootMargin: "300px" }); o.observe(el.current!); return () => o.disconnect(); }, []);
  return <span ref={el} className="shot" style={{ background: s.backdrop }}>{on && <Thumb id={`home:${s.name}`} spec={s} />}</span>;
}

export default function Home({ hasStudio }: { hasStudio: boolean }) {
  const [s, show] = useState<Spec>(HERO[0]), [tab, setTab] = useState(0), top = useRef<HTMLElement>(null);
  const dark = contrast(s.backdrop, "#FFFFFF") > 6, pouch = find("Ember"), pick = HERO.includes(s) ? HERO : [s, ...HERO];
  const start = hasStudio ? <a className="btn solid big" href="/studio">Open your studio</a> : <NewStudio />;
  return <main className="home">
    <header className="h-nav"><Logo /><nav aria-label="Main"><a href="#examples">Examples</a><a href="#approval">Approval</a><a href="#product">Product</a><a href="#control">Security</a><a href="#questions">Questions</a></nav>{hasStudio ? <a className="btn solid" href="/studio">Open studio</a> : <a className="btn" href="#open">Sign in with key</a>}</header>

    <section ref={top} className={`h-hero${dark ? " dark" : ""}`} style={{ background: s.backdrop }}>
      <div className="h-pitch">
        <h1>See the product before you make it. Sign it off in one link.</h1>
        <p>Proofpack turns a brief into a live 3D mockup. Your team refines it, your client approves the exact version, and the design locks.</p>
        <div className="row">{start}<a className="btn big" href="#examples">See examples</a></div>
      </div>
      <Stage spec={s} spin label={`3D mockup of ${s.brand} ${s.product}. Drag to turn it.`} />
      <div className="h-dock">
        <div><strong>{s.brand} {s.product}</strong>{unofficial(s) && <span>Unofficial recreation</span>}</div>
        <div className="h-pick" role="group" aria-label="Choose a product">{pick.map((x) => <button key={x.name} aria-pressed={x === s} aria-label={`${x.brand} ${x.product}`} title={`${x.brand} ${x.product}`} onClick={() => show(x)}><Shot s={x} /></button>)}</div>
        <ColourBar s={s} />
      </div>
    </section>

    <section className="h-band" id="examples">
      <div className="h-head"><h2>From sneakers to serums</h2><p>Every picture here is a live Proofpack design. Choose one to turn it in 3D.</p></div>
      <div className="h-tabs" role="group" aria-label="Filter examples">{SHELF.map(([n], i) => <button key={n} aria-pressed={i === tab} onClick={() => setTab(i)}>{n}</button>)}</div>
      <ul className="h-shelf" data-n={SHELF[tab][1].length}>{SHELF[tab][1].map(find).map((x) => <li key={x.name}><button onClick={() => { show(x); top.current?.scrollIntoView(); }}><Shot s={x} /><strong>{x.brand} {x.product}</strong><span>{SHAPE_NAMES[x.shape]}{unofficial(x) && ", unofficial recreation"}</span></button></li>)}</ul>
    </section>

    <section className="h-band h-tint" id="approval">
      <div className="h-head"><h2>One record, from brief to approval</h2><p>No more hunting through message threads for the version everyone agreed on.</p></div>
      <div className="h-record">
        <figure><Shot s={pouch} /><div className="stamp" aria-hidden="true">Approved<small>v3, Asha Menon</small></div></figure>
        <div>
          <blockquote>Make a matte black coffee pouch for Ember Roasters, with an orange sun on the label.</blockquote>
          <ol>{RECORD.map(([v, who, what, st], i) => <li key={i} className={st}><span>{v}</span><div><strong>{who}</strong><p>{what}</p></div>{st && <em className={`status ${st}`}>{st === "approved" ? "Approved" : "Changes requested"}</em>}</li>)}</ol>
          <p className="fine">Sample project with a made-up brand and client.</p>
        </div>
      </div>
    </section>

    <section className="h-band" id="product">
      <div className="h-head"><h2>Everything a review needs</h2></div>
      <dl className="h-tools">{TOOLS.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
    </section>

    <section className="h-band h-ink" id="control">
      <div className="h-head"><h2>Control over who changes what</h2><p>Sign-off only means something if the design stays put afterwards.</p></div>
      <dl className="h-ctl">{CONTROL.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
    </section>

    <section className="h-band h-two" id="connect">
      <div className="h-head"><h2>Connect Claude in three steps</h2><p>Proofpack works over MCP, the open standard for connecting tools to AI assistants.</p></div>
      <ol className="steps"><li>Create a studio and copy its private MCP link.</li><li>In Claude, open Settings, then Connectors, and add a custom connector with that link.</li><li>Ask for a product. It appears in your studio within a few seconds.</li></ol>
    </section>

    <section className="h-band h-two h-line" id="questions">
      <div className="h-head"><h2>Questions teams ask</h2></div>
      <div className="h-faq">{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
    </section>

    <section className="h-band h-end" id="open">
      <div><h2>Put your next product in front of a client</h2><div className="row">{start}</div></div>
      {!hasStudio && <div><h3>Already have a studio?</h3><p>Paste your studio key or MCP link to open it in this browser.</p><OpenStudio /></div>}
    </section>

    <footer className="h-foot"><Logo /><nav aria-label="Footer"><a href="#examples">Examples</a><a href="#approval">Approval</a><a href="#product">Product</a><a href="#control">Security</a><a href="#connect">Connect Claude</a></nav>
      <p>The Comet, FIKN and Diet Coke designs are unofficial 3D recreations made to show what the studio can do. Proofpack isn’t affiliated with or endorsed by those companies, and their names and marks belong to them. All other brands shown are made up.</p></footer>
  </main>;
}
export function NewStudio() {
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  return <><button className="btn solid big" disabled={busy} onClick={async () => { setBusy(true); try { await api("/api/studio", "POST", {}); location.href = "/studio"; } catch (e: any) { setErr(e.message); setBusy(false); } }}>{busy ? "Creating studio…" : "Create a free studio"}</button>{err && <p className="err" role="alert">{err}</p>}</>;
}
