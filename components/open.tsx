"use client";
import { useState } from "react";
import { api } from "./client";
export function OpenStudio() {
  const [k, set] = useState(""), [err, setErr] = useState("");
  return <form className="open" onSubmit={async (e) => { e.preventDefault(); setErr(""); try { await api("/api/studio", "POST", { key: k }); if (location.pathname === "/") location.href = "/studio"; else location.reload(); } catch (x: any) { setErr(x.message); } }}>
    <label htmlFor="key">Studio key or MCP link</label><div><input id="key" value={k} onChange={(e) => set(e.target.value)} placeholder="pp_…" autoComplete="off" required /><button className="btn solid">Open studio</button></div>
    {err && <p className="err" role="alert">{err}</p>}
  </form>;
}
export function Gate() {
  return <main className="gate"><h1>Open your studio</h1><p>This browser isn’t connected to a studio yet. Paste your studio key or MCP link to continue.</p><OpenStudio /><p><a href="/">Or create a new studio</a></p></main>;
}
