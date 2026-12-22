"use client";
import { useState } from "react";
import type { Spec } from "@/lib/spec";
import type { getFeedback } from "@/lib/store";
import { api, ColourBar, Logo, Stage, Status, usePoll } from "./client";
import { Feed } from "./editor";
type P = { spec: Spec; version: number; status: string; approvedBy: string | null; approvedAt: string | null; feedback: Awaited<ReturnType<typeof getFeedback>> };
export default function Proof({ token, initial }: { token: string; initial: P }) {
  const [p, set] = useState(initial), [next, setNext] = useState<P | null>(null), [author, setAuthor] = useState(""), [body, setBody] = useState(""), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const url = `/api/share/${token}`, done = p.status === "approved";
  // Never swap the design under someone about to approve it: offer the new version instead
  usePoll(() => api<P>(url).then((n) => (n.version === p.version ? set(n) : setNext(n))).catch(() => {}), 5000);
  const send = async (kind: "comment" | "changes" | "approve") => {
    setMsg("");
    if (!author.trim()) return setMsg("Add your name first.");
    if (kind !== "approve" && !body.trim()) return setMsg("Write what you’d like to say first.");
    setBusy(true);
    try { set(await api<P>(url, "POST", { kind, author, body, version: p.version })); setBody(""); setMsg(kind === "approve" ? "" : "Sent."); } catch (e: any) { setMsg(e.message); }
    setBusy(false);
  };
  return <main className="proofpage">
    <header className="top"><Logo /><nav><span className="ver">Version {p.version}</span><Status s={p.status} /></nav></header>
    <section className="view"><Stage spec={p.spec} spin label={`3D mockup of ${p.spec.brand} ${p.spec.product}. Drag to turn it.`} />{done && <div className="stamp" aria-hidden="true">Approved<small>v{p.version}, {p.approvedBy}</small></div>}<ColourBar s={p.spec} />{next && <button className="newer btn solid" onClick={() => { set(next); setNext(null); }}>See new version {next.version}</button>}</section>
    <aside className="panel">{!done && <p className="ver">For your approval</p>}<h1>{p.spec.drapeId && !p.spec.drapeText ? p.spec.name : `${p.spec.brand} ${p.spec.product}`}</h1>
      {done ? <p className="okay" suppressHydrationWarning>Approved by {p.approvedBy} on {new Date(p.approvedAt!).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}. This version is locked.</p> : <p>Drag the pack to turn it. Approve it as it is, or say what should change.</p>}
      <label className="f">Your name<input value={author} maxLength={60} autoComplete="name" onChange={(e) => setAuthor(e.target.value)} /></label>
      <label className="f">{done ? "Comment" : "Comment (needed only for changes)"}<textarea rows={3} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} /></label>
      <div className="row">{done ? <button className="btn" disabled={busy} onClick={() => send("comment")}>Send comment</button> : <><button className="btn go" disabled={busy || !!next} onClick={() => send("approve")}>Approve version {p.version}</button><button className="btn" disabled={busy || !!next} onClick={() => send("changes")}>Request changes</button></>}</div>
      <p role="status" className="note">{msg}</p>
      {p.feedback.length > 0 && <><h2>History</h2><Feed items={p.feedback} /></>}
      <p className="fine">Colours on screen can differ from print.</p>
    </aside></main>;
}
