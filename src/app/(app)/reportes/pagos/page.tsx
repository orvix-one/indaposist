import type { Metadata } from "next";
import { PaymentsReport } from "@/modules/reports";

export const metadata: Metadata = { title: "Reporte de pagos · INDAPO" };

export default function Page() {
  return <PaymentsReport />;
}
