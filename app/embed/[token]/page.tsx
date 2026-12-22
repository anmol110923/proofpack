import { notFound } from "next/navigation";
import { byToken, Oops } from "@/lib/store";
import { Stage } from "@/components/client";
export const dynamic = "force-dynamic";
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const m = await byToken((await params).token).catch((e) => { if (e instanceof Oops) notFound(); throw e; });
  return <main className="embed"><Stage spec={m.spec} spin label={`3D mockup of ${m.spec.brand} ${m.spec.product}`} /></main>;
}
