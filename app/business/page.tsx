import { Outfit } from "next/font/google";
import { AppNav } from "@/components/AppNav";
import { CommandCenterView } from "@/components/command/CommandCenterView";
import { getCommandCenter } from "@/lib/command-center";

export const dynamic = "force-dynamic";
const outfit = Outfit({ subsets: ["latin"], display: "swap" });

export default async function BusinessPage() {
  const data = await getCommandCenter();
  return <div className={`money min-h-[100dvh] ${outfit.className}`}><main className="mx-auto max-w-5xl px-4 pb-16 pt-8"><header><p className="text-sm text-[var(--m-muted)]">One view across every venture</p><h1 className="text-2xl font-semibold">Business Command Center</h1></header><AppNav current="/business" /><CommandCenterView data={data} /></main></div>;
}
