"use client";

/* Reporte de cobros a clientes (IND-06.03), por fecha de cobro. */

import { useState } from "react";
import { collectionMethodLabels, dispatchTitle, isAnnulled, useSales } from "@/modules/sales";
import { formatScaled, type Currency } from "@/shared/money";
import { SegmentedControl, ToolbarGroup } from "@/shared/ui";
import { inRange, reportFileName, sumByCurrency, type Column, type TotalLine } from "../domain/report";
import { CurrencySelect, CustomerSelect, DateRange } from "./report-filters";
import { ReportView } from "./report-view";

type State = "valid" | "annulled" | "all";

type CollectionRow = {
  id: string;
  receivedOn: string;
  customer: string;
  taxId: string;
  method: string;
  bank: string;
  reference: string;
  amountCents: bigint;
  currency: Currency;
  applications: string;
  state: string;
  annulledOn: string;
  annulmentReason: string;
  recordedBy: string;
  annulled: boolean;
};

const COLUMNS: Column<CollectionRow>[] = [
  { key: "date", label: "Fecha del cobro", kind: "date", width: 11, value: (row) => row.receivedOn },
  { key: "customer", label: "Cliente", kind: "text", width: 30, value: (row) => row.customer },
  { key: "taxId", label: "NIT / CI", kind: "text", width: 16, value: (row) => row.taxId },
  { key: "method", label: "Método", kind: "text", width: 20, value: (row) => row.method },
  { key: "bank", label: "Banco", kind: "text", width: 22, value: (row) => row.bank },
  { key: "reference", label: "N° de comprobante", kind: "text", width: 16, value: (row) => row.reference },
  { key: "amount", label: "Importe", kind: "money", value: (row) => row.amountCents },
  { key: "currency", label: "Moneda", kind: "text", width: 8, value: (row) => row.currency },
  { key: "applications", label: "Aplicado a", kind: "text", width: 44, value: (row) => row.applications },
  { key: "state", label: "Estado", kind: "text", width: 10, value: (row) => row.state },
  { key: "annulledOn", label: "Anulado el", kind: "date", width: 11, value: (row) => row.annulledOn },
  { key: "reason", label: "Motivo de la anulación", kind: "text", width: 30, value: (row) => row.annulmentReason },
  { key: "recordedBy", label: "Registrado por", kind: "text", width: 18, value: (row) => row.recordedBy },
];

export function CollectionsReport() {
  const { collections, customers, dispatches } = useSales();
  const [customerId, setCustomerId] = useState("");
  const [currency, setCurrency] = useState<Currency | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [state, setState] = useState<State>("valid");

  const titleOf = (id: string) => {
    const dispatch = dispatches.find((row) => row.id === id);
    return dispatch ? dispatchTitle(dispatch) : id;
  };

  const report: CollectionRow[] = collections
    .filter((collection) => state === "all" || isAnnulled(collection) === (state === "annulled"))
    .filter((collection) => (!customerId || collection.customerId === customerId) && (!currency || collection.currency === currency) && inRange(collection.receivedOn, from, to))
    .sort((a, b) => a.receivedOn.localeCompare(b.receivedOn) || a.recordedAt.localeCompare(b.recordedAt))
    .map((collection) => {
      const customer = customers.find((row) => row.id === collection.customerId);
      return {
        id: collection.id,
        receivedOn: collection.receivedOn,
        customer: customer?.name ?? "Cliente eliminado",
        taxId: customer?.taxId ?? "",
        method: collectionMethodLabels[collection.method],
        bank: collection.bank,
        reference: collection.reference,
        amountCents: collection.amountCents,
        currency: collection.currency,
        applications: collection.applications.map((row) => `${titleOf(row.dispatchId)}: ${formatScaled(row.appliedCents, 2)}`).join("; "),
        state: isAnnulled(collection) ? "Anulado" : "Vigente",
        annulledOn: collection.annulment?.annulledOn ?? "",
        annulmentReason: collection.annulment?.reason ?? "",
        recordedBy: collection.recordedBy,
        annulled: isAnnulled(collection),
      };
    });

  // Los cobros anulados se listan pero no suman.
  const valid = report.filter((row) => !row.annulled);
  const collected = sumByCurrency(valid, (row) => row.currency, (row) => row.amountCents);
  const totals: TotalLine[] = (["BOB", "USD"] as const).filter((code) => valid.some((row) => row.currency === code)).map((code) => ({ label: `Cobrado ${code}`, currency: code, cents: collected[code] }));

  const filterSummary = [
    `Cliente: ${customerId ? (customers.find((row) => row.id === customerId)?.name ?? "") : "Todos"}`,
    `Moneda: ${currency || "Todas"}`,
    `Fecha del cobro: ${from || "inicio"} a ${to || "hoy"}`,
    `Cobros: ${state === "valid" ? "vigentes" : state === "annulled" ? "anulados" : "vigentes y anulados"}`,
    "Importes por moneda, sin conversión. Los anulados no suman.",
  ];

  return (
    <ReportView
      current="/reportes/cobros"
      title="Cobros"
      description="Abonos de clientes por fecha de cobro, con los despachos a los que se aplicaron."
      filterSummary={filterSummary}
      columns={COLUMNS}
      rows={report}
      rowKey={(row) => row.id}
      rowHref={(row) => `/cobros/${row.id}`}
      totals={totals}
      fileName={reportFileName("Cobros", from, to)}
      filters={
        <>
          <ToolbarGroup>
            <CustomerSelect value={customerId} onChange={setCustomerId} customers={customers} />
            <CurrencySelect value={currency} onChange={setCurrency} />
            <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
          </ToolbarGroup>
          <SegmentedControl
            name="collections-state"
            label="Estado"
            value={state}
            onValueChange={(value) => setState(value as State)}
            options={[
              { value: "valid", label: "Vigentes" },
              { value: "annulled", label: "Anulados" },
              { value: "all", label: "Todos" },
            ]}
          />
        </>
      }
    />
  );
}
