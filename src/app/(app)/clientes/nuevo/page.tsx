import type { Metadata } from "next";
import { CustomerFormPage } from "@/modules/sales";

export const metadata: Metadata = { title: "Nuevo cliente · INDAPO" };

export default function Page() {
  return <CustomerFormPage />;
}
