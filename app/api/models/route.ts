import { requireStudio, route } from "@/lib/http";
import { addModel, listModels } from "@/lib/store";
export const GET = route(async () => listModels(await requireStudio()));
export const POST = route(async (req: Request) => addModel(await requireStudio(), new URL(req.url).searchParams.get("name") ?? "", await req.arrayBuffer()));
