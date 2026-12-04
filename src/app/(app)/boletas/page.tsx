import type { Metadata } from "next";
import type { TicketStatus } from "@/modules/intake";
import { TicketsWithPayments } from "./tickets-with-payments";

export const metadata: Metadata = { title: "Boletas · INDAPO" };

const STATUSES: TicketStatus[] = ["draft", "in_review", "approved", "observed", "rejected"];

export default async function TicketsPage({ searchParams }: PageProps<"/boletas">) {
  const { estado } = await searchParams;
  const status = STATUSES.find((value) => value === estado);
  return <TicketsWithPayments key={status ?? "all"} status={status} />;
}
