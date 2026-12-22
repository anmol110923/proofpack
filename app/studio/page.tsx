import { headers } from "next/headers";
import { currentKey } from "@/lib/http";
import { listMockups, studioByKey } from "@/lib/store";
import { Gate } from "@/components/open";
import Studio from "@/components/studio";
export const metadata = { title: "Studio · Proofpack" };
export default async function Page() {
  const key = await currentKey(), studio = await studioByKey(key);
  if (!studio) return <Gate />;
  const h = await headers(), host = h.get("x-forwarded-host") ?? h.get("host")!;
  const origin = `${h.get("x-forwarded-proto") ?? (/^(localhost|127\.)/.test(host) ? "http" : "https")}://${host}`;
  return <Studio initial={JSON.parse(JSON.stringify(await listMockups(studio)))} mcp={`${origin}/api/mcp/${key}`} studioKey={key!} />;
}
