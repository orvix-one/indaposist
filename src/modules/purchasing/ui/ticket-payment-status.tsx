"use client";

/* Estado de pago de cada boleta para el listado de recepción: el listado lo pide por boleta sin depender de compras. */

import { useCallback, useMemo, type ReactNode } from "react";
import { Badge } from "@/shared/ui";
import type { Obligation } from "../domain/types";
import { obligationStatusMeta } from "./labels";
import { usePayments } from "./payments-store";
import styles from "./purchasing.module.css";

/** Devuelve una función que pinta el estado de pago de una boleta: nada si no está aprobada, «Sin importe» si le falta. */
export function useTicketPaymentStatus(): (ticketId: string) => ReactNode {
  const { rows } = usePayments();
  const byTicket = useMemo(() => new Map(rows.map((row) => [row.ticket.id, row])), [rows]);
  return useCallback(
    (ticketId: string) => {
      const row = byTicket.get(ticketId);
      if (!row?.payable.approved) return null;
      if (!row.obligation) return <span className={styles.muted}>Sin importe</span>;
      return <PaymentStatusBadge obligation={row.obligation} />;
    },
    [byTicket],
  );
}

export function PaymentStatusBadge({ obligation }: { obligation: Obligation }) {
  const meta = obligationStatusMeta[obligation.status];
  return (
    <Badge tone={meta.tone} dot>
      {meta.short}
    </Badge>
  );
}
