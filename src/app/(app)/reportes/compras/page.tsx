import type { Metadata } from "next";
import { PurchasesReport } from "@/modules/reports";

export const metadata: Metadata = { title: "Reporte de compras · INDAPO" };

export default function Page() {
  return <PurchasesReport />;
}
