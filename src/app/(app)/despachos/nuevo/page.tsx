import type { Metadata } from "next";
import { DispatchPage } from "@/modules/sales";

export const metadata: Metadata = { title: "Nuevo despacho · INDAPO" };

export default async function Page({ searchParams }: PageProps<"/despachos/nuevo">) {
  const { cliente } = await searchParams;
  return <DispatchPage customerId={typeof cliente === "string" ? cliente : undefined} />;
}
