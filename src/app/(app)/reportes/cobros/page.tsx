import type { Metadata } from "next";
import { CollectionsReport } from "@/modules/reports";

export const metadata: Metadata = { title: "Reporte de cobros · INDAPO" };

export default function Page() {
  return <CollectionsReport />;
}
