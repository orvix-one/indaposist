import type { Metadata } from "next";
import { CollectionsList } from "@/modules/sales";

export const metadata: Metadata = { title: "Cobros · INDAPO" };

export default function Page() {
  return <CollectionsList />;
}
