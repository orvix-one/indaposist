"use client";

/* Reporte de despachos y cuentas por cobrar (IND-06.03), por fecha de despacho. */

import { useState } from "react";
import { dispatchTitle, dispatchTotals, receivableStatusMeta, useSales } from "@/modules/sales";
import type { Currency } from "@/shared/money";
import { SegmentedControl, ToolbarGroup } from "@/shared/ui";
import { inRange, reportFileName, sumByCurrency, type Column, type TotalLine } from "../domain/report";
import { CurrencySelect, CustomerSelect, DateRange } from "./report-filters";
import { ReportView } from "./report-view";

type Scope = "open" | "collected" | "confirmed" | "all";

type DispatchRow = {
  id: string;
  document: string;
  dispatchedOn: string;
  customer: string;
  taxId: string;
  destination: string;
  lines: number;
  grams: bigint;
  currency: Currency;
  amountCents: bigint;
  collectedCents: bigint | null;
  balanceCents: bigint | null;
  status: string;
  confirmedBy: string;
};

const COLUMNS: Column<DispatchRow>[] = [
  { key: "document", label: "N° de documento", kind: "text", width: 16, value: (row) => row.document },
  { key: "date", label: "Fecha del despacho", kind: "text", width: 11, value: (row) => row.dispatchedOn },
  { key: "customer", label: "Cliente", kind: "text", width: 30, value: (row) => row.customer },
  { key: "taxId", label: "NIT / CI", kind: "text", width: 16, value: (row) => row.taxId },
  { key: "destination", label: "Destino", kind: "text", width: 24, value: (row) => row.destination },
  { key: "lines", label: "Líneas", kind: "count", width: 8, value: (row) => row.lines },
  { key: "kg", label: "Cantidad (kg)", kind: "weight", value: (row) => row.grams },
  { key: "currency", label: "Moneda", kind: "text", width: 8, value: (row) => row.currency },
  { key: "amount", label: "Importe", kind: "money", value: (row) => row.amountCents },
  { key: "collected", label: "Cobrado", kind: "money", value: (row) => row.collectedCents },
  { key: "balance", label: "Saldo", kind: "money", value: (row) => row.balanceCents },
  { key: "status", label: "Estado", kind: "text", width: 18, value: (row) => row.status },
  { key: "confirmedBy", label: "Confirmado por", kind: "text", width: 18, value: (row) => row.confirmedBy },
];

const SCOPE_LABELS: Record<Scope, string> = { open: "por cobrar", collected: "cobrados", confirmed: "confirmados", all: "confirmados y borradores" };

export function DispatchesReport() {
  const { dispatches, receivables, customers } = useSales();
  const [customerId, setCustomerId] = useState("");
  const [currency, setCurrency] = useState<Currency | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [scope, setScope] = useState<Scope>("confirmed");

  const report: DispatchRow[] = dispatches
    .map((dispatch) => ({ dispatch, receivable: receivables.find((row) => row.dispatchId === dispatch.id) }))
    .filter(({ receivable }) => {
      if (scope === "all") return true;
      if (!receivable) return false;
      if (scope === "open") return receivable.status !== "collected";
      if (scope === "collected") return receivable.status === "collected";
      return true;
    })
    .filter(({ dispatch }) => (!customerId || dispatch.customerId === customerId) && (!currency || dispatch.currency === currency) && inRange(dispatch.dispatchedOn, from, to))
    .sort((a, b) => a.dispatch.dispatchedOn.localeCompare(b.dispatch.dispatchedOn) || a.dispatch.documentNumber.localeCompare(b.dispatch.documentNumber, "es", { numeric: true }))
    .map(({ dispatch, receivable }) => {
      const customer = customers.find((row) => row.id === dispatch.customerId);
      const totals = dispatchTotals(dispatch.lines);
      return {
        id: dispatch.id,
        document: dispatchTitle(dispatch),
        dispatchedOn: dispatch.dispatchedOn,
        customer: customer?.name ?? "Cliente eliminado",
        taxId: customer?.taxId ?? "",
        destination: dispatch.destination,
        lines: dispatch.lines.length,
        grams: totals.grams,
        currency: dispatch.currency,
        amountCents: totals.amountCents,
        collectedCents: receivable?.collectedCents ?? null,
        balanceCents: receivable?.balanceCents ?? null,
        status: receivable ? receivableStatusMeta[receivable.status].label : "Borrador",
        confirmedBy: dispatch.confirmedBy ?? "",
      };
    });

  // Los borradores no tienen cuenta por cobrar: se listan pero no suman.
  const confirmed = report.filter((row) => row.balanceCents !== null);
  const amount = sumByCurrency(confirmed, (row) => row.currency, (row) => row.amountCents);
  const collected = sumByCurrency(confirmed, (row) => row.currency, (row) => row.collectedCents);
  const balance = sumByCurrency(confirmed, (row) => row.currency, (row) => row.balanceCents);
  const totals: TotalLine[] = (["BOB", "USD"] as const)
    .filter((code) => confirmed.some((row) => row.currency === code))
    .flatMap((code) => [
      { label: `Despachado ${code}`, currency: code, cents: amount[code] },
      { label: `Cobrado ${code}`, currency: code, cents: collected[code] },
      { label: `Por cobrar ${code}`, currency: code, cents: balance[code] },
    ]);

  const filterSummary = [
    `Cliente: ${customerId ? (customers.find((row) => row.id === customerId)?.name ?? "") : "Todos"}`,
    `Moneda: ${currency || "Todas"}`,
    `Fecha del despacho: ${from || "inicio"} a ${to || "hoy"}`,
    `Despachos: ${SCOPE_LABELS[scope]}`,
    "Importes por moneda, sin conversión. Los borradores no suman.",
  ];

  return (
    <ReportView
      current="/reportes/despachos"
      title="Despachos"
      description="Despachos a clientes con su importe, lo cobrado y el saldo por cobrar, por fecha de despacho."
      filterSummary={filterSummary}
      columns={COLUMNS}
      rows={report}
      rowKey={(row) => row.id}
      rowHref={(row) => `/despachos/${row.id}`}
      totals={totals}
      fileName={reportFileName("Despachos", from, to)}
      filters={
        <>
          <ToolbarGroup>
            <CustomerSelect value={customerId} onChange={setCustomerId} customers={customers} />
            <CurrencySelect value={currency} onChange={setCurrency} />
            <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
          </ToolbarGroup>
          <SegmentedControl
            name="dispatches-scope"
            label="Despachos"
            value={scope}
            onValueChange={(value) => setScope(value as Scope)}
            options={[
              { value: "confirmed", label: "Confirmados" },
              { value: "open", label: "Por cobrar" },
              { value: "collected", label: "Cobrados" },
              { value: "all", label: "Con borradores" },
            ]}
          />
        </>
      }
    />
  );
}
