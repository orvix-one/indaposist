import type { Metadata } from "next";
import { CollectionDetail } from "@/modules/sales";

export const metadata: Metadata = { title: "Cobro · INDAPO" };

export default async function Page({ params, searchParams }: PageProps<"/cobros/[id]">) {
  const { id } = await params;
  const { registrado } = await searchParams;
  return <CollectionDetail key={id} collectionId={id} registered={registrado === "1"} />;
}
