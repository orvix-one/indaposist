"use client";

/* Reporte de pagos a proveedores (IND-06.02): cada comprobante con su tipo de cambio, lo aplicado y su estado, por fecha de pago. */

import { useState } from "react";
import { useSuppliers, useTickets } from "@/modules/intake";
import { paymentMethodLabels, usePayments } from "@/modules/purchasing";
import type { Currency } from "@/shared/money";
import { Input, SegmentedControl, Select, ToolbarGroup } from "@/shared/ui";
import { inRange, reportFileName, sumByCurrency, type Column, type TotalLine } from "../domain/report";
import { ReportView } from "./report-view";
import styles from "./reports.module.css";

type State = "valid" | "reversed" | "all";

type PaymentRow = {
  id: string;
  firstTicketId: string;
  paidOn: string;
  supplier: string;
  tickets: string;
  kind: string;
  method: string;
  bank: string;
  account: string;
  responsible: string;
  amountCents: bigint;
  currency: Currency;
  rate: bigint;
  appliedCents: bigint;
  ticketCurrency: Currency;
  gloss: string;
  state: string;
  reversedOn: string;
  reversalReason: string;
  reversed: boolean;
};

const COLUMNS: Column<PaymentRow>[] = [
  { key: "paidOn", label: "Fecha de pago", kind: "text", width: 11, value: (row) => row.paidOn },
  { key: "supplier", label: "Proveedor", kind: "text", width: 30, value: (row) => row.supplier },
  { key: "tickets", label: "Boletas", kind: "text", width: 28, value: (row) => row.tickets },
  { key: "kind", label: "Concepto", kind: "text", width: 10, value: (row) => row.kind },
  { key: "method", label: "Método", kind: "text", width: 20, value: (row) => row.method },
  { key: "bank", label: "Banco", kind: "text", width: 22, value: (row) => row.bank },
  { key: "account", label: "Cuenta", kind: "text", width: 18, value: (row) => row.account },
  { key: "responsible", label: "Responsable", kind: "text", width: 18, value: (row) => row.responsible },
  { key: "amount", label: "Importe pagado", kind: "money", value: (row) => row.amountCents },
  { key: "currency", label: "Moneda del pago", kind: "text", width: 8, value: (row) => row.currency },
  { key: "rate", label: "Tipo de cambio", kind: "rate", value: (row) => row.rate },
  { key: "applied", label: "Aplicado a boletas", kind: "money", value: (row) => row.appliedCents },
  { key: "ticketCurrency", label: "Moneda de las boletas", kind: "text", width: 8, value: (row) => row.ticketCurrency },
  { key: "gloss", label: "Glosa", kind: "text", width: 60, value: (row) => row.gloss },
  { key: "state", label: "Estado", kind: "text", width: 10, value: (row) => row.state },
  { key: "reversedOn", label: "Revertido el", kind: "text", width: 11, value: (row) => row.reversedOn },
  { key: "reason", label: "Motivo de la reversión", kind: "text", width: 30, value: (row) => row.reversalReason },
];

export function PaymentsReport() {
  const { payments } = usePayments();
  const tickets = useTickets();
  const { suppliers } = useSuppliers();
  const [supplierId, setSupplierId] = useState("");
  const [currency, setCurrency] = useState<Currency | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [state, setState] = useState<State>("valid");

  const ticketOf = (id: string) => tickets.find((ticket) => ticket.id === id);
  const supplierOf = (payment: (typeof payments)[number]) => ticketOf(payment.allocations[0]?.ticketId ?? "")?.fields.supplierId ?? "";

  const report: PaymentRow[] = payments
    .filter((payment) => (state === "all" ? true : (payment.reversal !== undefined) === (state === "reversed")))
    .filter((payment) => (!supplierId || supplierOf(payment) === supplierId) && (!currency || payment.currency === currency) && inRange(payment.paidOn, from, to))
    .sort((a, b) => a.paidOn.localeCompare(b.paidOn) || a.recordedAt.localeCompare(b.recordedAt))
    .map((payment) => ({
      id: payment.id,
      firstTicketId: payment.allocations[0]?.ticketId ?? "",
      paidOn: payment.paidOn,
      supplier: suppliers.find((row) => row.id === supplierOf(payment))?.name ?? "Sin proveedor",
      tickets: payment.allocations.map((allocation) => ticketOf(allocation.ticketId)?.code ?? allocation.ticketId).join(", "),
      kind: payment.kind === "advance" ? "Anticipo" : "Pago",
      method: paymentMethodLabels[payment.method],
      bank: payment.bank,
      account: payment.account,
      responsible: payment.responsible,
      amountCents: payment.amountCents,
      currency: payment.currency,
      rate: payment.rate,
      appliedCents: payment.appliedCents,
      ticketCurrency: payment.ticketCurrency,
      gloss: payment.gloss,
      state: payment.reversal ? "Revertido" : "Vigente",
      reversedOn: payment.reversal?.reversedOn ?? "",
      reversalReason: payment.reversal?.reason ?? "",
      reversed: payment.reversal !== undefined,
    }));

  // Los pagos revertidos se listan pero no suman.
  const valid = report.filter((row) => !row.reversed);
  const paid = sumByCurrency(valid, (row) => row.currency, (row) => row.amountCents);
  const applied = sumByCurrency(valid, (row) => row.ticketCurrency, (row) => row.appliedCents);
  const totals: TotalLine[] = [
    ...(["BOB", "USD"] as const).filter((code) => valid.some((row) => row.currency === code)).map((code) => ({ label: `Pagado ${code}`, currency: code, cents: paid[code] })),
    ...(["BOB", "USD"] as const).filter((code) => valid.some((row) => row.ticketCurrency === code)).map((code) => ({ label: `Aplicado a boletas en ${code}`, currency: code, cents: applied[code] })),
  ];

  const filterSummary = [
    `Proveedor: ${supplierId ? (suppliers.find((row) => row.id === supplierId)?.name ?? "") : "Todos"}`,
    `Moneda del pago: ${currency || "Todas"}`,
    `Fecha de pago: ${from || "inicio"} a ${to || "hoy"}`,
    `Pagos: ${state === "valid" ? "vigentes" : state === "reversed" ? "revertidos" : "vigentes y revertidos"}`,
    "Los pagos revertidos no suman en los totales.",
  ];

  return (
    <ReportView
      current="/reportes/pagos"
      title="Pagos"
      description="Pagos a proveedores por fecha de pago, con su tipo de cambio y lo aplicado a las boletas."
      filterSummary={filterSummary}
      columns={COLUMNS}
      rows={report}
      rowKey={(row) => row.id}
      rowHref={(row) => `/boletas/${row.firstTicketId}`}
      totals={totals}
      fileName={reportFileName("Pagos", from, to)}
      filters={
        <>
          <ToolbarGroup>
            <Select controlSize="sm" className={styles.filterSelect} aria-label="Proveedor" value={supplierId} onChange={(event) => setSupplierId(event.target.value)}>
              <option value="">Todos los proveedores</option>
              {[...suppliers]
                .sort((a, b) => a.name.localeCompare(b.name, "es"))
                .map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
            </Select>
            <Select controlSize="sm" className={styles.filterSelect} aria-label="Moneda del pago" value={currency} onChange={(event) => setCurrency(event.target.value as Currency | "")}>
              <option value="">Todas las monedas</option>
              <option value="BOB">Bolivianos</option>
              <option value="USD">Dólares</option>
            </Select>
            <span className={styles.dateRange}>
              <Input controlSize="sm" type="date" className={styles.dateInput} aria-label="Desde" value={from} onChange={(event) => setFrom(event.target.value)} />a
              <Input controlSize="sm" type="date" className={styles.dateInput} aria-label="Hasta" value={to} onChange={(event) => setTo(event.target.value)} />
            </span>
          </ToolbarGroup>
          <SegmentedControl
            name="payments-state"
            label="Estado"
            value={state}
            onValueChange={(value) => setState(value as State)}
            options={[
              { value: "valid", label: "Vigentes" },
              { value: "reversed", label: "Revertidos" },
              { value: "all", label: "Todos" },
            ]}
          />
        </>
      }
    />
  );
}
