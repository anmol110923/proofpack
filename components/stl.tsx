"use client";
import { useState } from "react";
import type { Part } from "@/lib/spec";
import type { Model } from "@/lib/store";
import { api } from "./client";
/** Reads the STL in the browser, then uploads only the compact version. */
export function StlButton({ onDone, onError, disabled, children = "Upload STL" }: { onDone: (m: Model, note: string) => void | Promise<void>; onError: (m: string) => void; disabled?: boolean; children?: React.ReactNode }) {
  const [busy, setBusy] = useState("");
  return <label className={`btn${disabled || busy ? " off" : ""}`}>{busy || children}<input type="file" accept=".stl,model/stl" className="sr" disabled={disabled || !!busy} onChange={async (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    try {
      setBusy("Reading STL…"); await new Promise((r) => setTimeout(r, 40));
      const { data, reducedFrom } = await (await import("@/lib/stl")).readStl(f);
      setBusy("Uploading…");
      const r = await fetch(`/api/models?name=${encodeURIComponent(f.name.replace(/\.stl$/i, "").slice(0, 60))}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: data });
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? "The upload didn’t finish. Try again.");
      await onDone(j, reducedFrom ? `Simplified from ${reducedFrom.toLocaleString()} to ${j.tris.toLocaleString()} triangles so it loads quickly.` : "");
    } catch (x: any) { onError(x.message); }
    setBusy("");
  }} /></label>;
}
export const useModel = (m: Model) => ({ shape: "custom" as const, modelId: m.id, projection: m.info.projection, modelUp: m.info.up, modelTurn: 0, modelX: 0, modelY: 0, modelZ: 0, modelTilt: 0, parts: [] as Part[] });
export const getModels = () => api<Model[]>("/api/models");
