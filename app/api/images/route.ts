import { requireStudio, route } from "@/lib/http";
import { addImage, listImages } from "@/lib/store";
export const GET = route(async () => listImages(await requireStudio()));
export const POST = route(async (req: Request) => {
  const q = new URL(req.url).searchParams;
  return addImage(await requireStudio(), q.get("name") ?? "", Number(q.get("w")), Number(q.get("h")), await req.arrayBuffer());
});
