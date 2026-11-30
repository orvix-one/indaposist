import type { Metadata } from "next";
import { DispatchesList } from "@/modules/sales";

export const metadata: Metadata = { title: "Despachos · INDAPO" };

export default function Page() {
  return <DispatchesList />;
}
