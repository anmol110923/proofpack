import { currentKey } from "@/lib/http";
import Home from "@/components/home";
export default async function Page() { return <Home hasStudio={!!(await currentKey())} />; }
