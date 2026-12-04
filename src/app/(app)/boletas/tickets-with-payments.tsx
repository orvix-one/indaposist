"use client";

/* Listado de boletas con su estado de pago: une recepción y compras sin que una dependa de la otra. */

import { TicketsList, type TicketStatus } from "@/modules/intake";
import { useTicketPaymentStatus } from "@/modules/purchasing";

export function TicketsWithPayments({ status }: { status?: TicketStatus }) {
  const paymentStatus = useTicketPaymentStatus();
  return <TicketsList status={status} paymentStatus={paymentStatus} />;
}
