import type { Metadata } from "next";
import { CollectionForm } from "@/modules/sales";

export const metadata: Metadata = { title: "Registrar cobro · INDAPO" };

export default async function Page({ searchParams }: PageProps<"/cobros/registrar">) {
  const { cliente } = await searchParams;
  return <CollectionForm customerId={typeof cliente === "string" ? cliente : undefined} />;
}
