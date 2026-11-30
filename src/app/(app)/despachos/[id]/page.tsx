import type { Metadata } from "next";
import { DispatchPage } from "@/modules/sales";

export const metadata: Metadata = { title: "Despacho · INDAPO" };

export default async function Page({ params, searchParams }: PageProps<"/despachos/[id]">) {
  const { id } = await params;
  const { confirmado } = await searchParams;
  return <DispatchPage key={id} dispatchId={id} confirmed={confirmado === "1"} />;
}
