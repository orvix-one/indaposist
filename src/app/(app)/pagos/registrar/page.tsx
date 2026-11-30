import type { Metadata } from "next";
import { BatchPaymentPage } from "@/modules/purchasing";

export const metadata: Metadata = { title: "Registrar pago · INDAPO" };

export default async function Page({ searchParams }: PageProps<"/pagos/registrar">) {
  const { boletas } = await searchParams;
  const ticketIds = (Array.isArray(boletas) ? boletas.join(",") : (boletas ?? "")).split(",").filter(Boolean);
  return <BatchPaymentPage key={ticketIds.join(",")} ticketIds={ticketIds} />;
}
