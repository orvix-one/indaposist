import type { Metadata } from "next";
import { CustomersList } from "@/modules/sales";

export const metadata: Metadata = { title: "Clientes · INDAPO" };

export default function Page() {
  return <CustomersList />;
}
