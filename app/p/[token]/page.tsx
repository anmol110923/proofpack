import { notFound } from "next/navigation";
import { byToken, getFeedback, Oops } from "@/lib/store";
import Proof from "@/components/proof";
export const metadata = { title: "Review this pack · Proofpack", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const m = await byToken(token).catch((e) => { if (e instanceof Oops) notFound(); throw e; });
  const { spec, version, status, approvedBy, approvedAt } = m;
  return <Proof token={token} initial={JSON.parse(JSON.stringify({ spec, version, status, approvedBy, approvedAt, feedback: await getFeedback(m.id) }))} />;
}
