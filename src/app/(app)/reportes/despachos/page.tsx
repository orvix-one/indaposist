import type { Metadata } from "next";
import { DispatchesReport } from "@/modules/reports";

export const metadata: Metadata = { title: "Reporte de despachos · INDAPO" };

export default function Page() {
  return <DispatchesReport />;
}
