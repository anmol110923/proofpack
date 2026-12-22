import { notFound } from "next/navigation";
import { currentKey } from "@/lib/http";
import { getHistory, getMockup, Oops, studioByKey } from "@/lib/store";
import { Gate } from "@/components/open";
import Editor from "@/components/editor";
export const metadata = { title: "Editor · Proofpack" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const studio = await studioByKey(await currentKey());
  if (!studio) return <Gate />;
  const m = await getMockup(studio, (await params).id).catch((e) => { if (e instanceof Oops) notFound(); throw e; });
  return <Editor initial={JSON.parse(JSON.stringify({ ...m, ...(await getHistory(m.id)) }))} />;
}
