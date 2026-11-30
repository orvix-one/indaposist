"use client";

/* Reporte de compras (IND-06.02): boletas con importe, pagado y saldo, filtrables por campaña, unidad, proveedor y fechas. */

import { useState } from "react";
import { campaignLabel, useCatalogs } from "@/modules/catalogs";
import { ticketStatusMeta, useSuppliers } from "@/modules/intake";
import { isEstimated, obligationStatusMeta, usePayments } from "@/modules/purchasing";
import { parseScaled, type Currency } from "@/shared/money";
import { Input, SegmentedControl, Select, ToolbarGroup } from "@/shared/ui";
import { inRange, reportFileName, sumByCurrency, type Column, type TotalLine } from "../domain/report";
import { ReportView } from "./report-view";
import styles from "./reports.module.css";

type DateBasis = "weighed" | "arrival";
type Scope = "approved" | "all";

type PurchaseRow = {
  id: string;
  code: string;
  scaleTicket: string;
  supplier: string;
  taxId: string;
  unit: string;
  site: string;
  campaign: string;
  weighedOn: string;
  arrivalOn: string;
  status: string;
  netGrams: bigint | null;
  liquidGrams: bigint | null;
  quantity: bigint | null;
  quantityUnit: string;
  priceCents: bigint | null;
  currency: Currency;
  amountCents: bigint | null;
  estimated: string;
  paidCents: bigint | null;
  balanceCents: bigint | null;
  paymentStatus: string;
};

const COLUMNS: Column<PurchaseRow>[] = [
  { key: "code", label: "N° boleta", kind: "text", width: 15, value: (row) => row.code },
  { key: "ticket", label: "Tiquete", kind: "text", width: 11, value: (row) => row.scaleTicket },
  { key: "supplier", label: "Proveedor", kind: "text", width: 30, value: (row) => row.supplier },
  { key: "taxId", label: "NIT / CI", kind: "text", width: 16, value: (row) => row.taxId },
  { key: "unit", label: "Unidad", kind: "text", width: 15, value: (row) => row.unit },
  { key: "site", label: "Acopio", kind: "text", width: 20, value: (row) => row.site },
  { key: "campaign", label: "Campaña", kind: "text", width: 28, value: (row) => row.campaign },
  { key: "weighed", label: "Pesaje", kind: "text", width: 11, value: (row) => row.weighedOn },
  { key: "arrival", label: "Llegada a oficina", kind: "text", width: 11, value: (row) => row.arrivalOn },
  { key: "status", label: "Estado", kind: "text", width: 12, value: (row) => row.status },
  { key: "net", label: "Peso neto (kg)", kind: "weight", value: (row) => row.netGrams },
  { key: "liquid", label: "Líquido (kg)", kind: "weight", value: (row) => row.liquidGrams },
  { key: "quantity", label: "Carga a pagar", kind: "weight", value: (row) => row.quantity },
  { key: "quantityUnit", label: "Unidad de carga", kind: "text", width: 8, value: (row) => row.quantityUnit },
  { key: "price", label: "Precio por unidad", kind: "money", value: (row) => row.priceCents },
  { key: "currency", label: "Moneda", kind: "text", width: 8, value: (row) => row.currency },
  { key: "amount", label: "Importe", kind: "money", value: (row) => row.amountCents },
  { key: "estimated", label: "Estimado", kind: "text", width: 9, value: (row) => row.estimated },
  { key: "paid", label: "Pagado", kind: "money", value: (row) => row.paidCents },
  { key: "balance", label: "Saldo", kind: "money", value: (row) => row.balanceCents },
  { key: "paymentStatus", label: "Estado de pago", kind: "text", width: 20, value: (row) => row.paymentStatus },
];

export function PurchasesReport() {
  const { rows } = usePayments();
  const { suppliers } = useSuppliers();
  const { campaigns, products, units, sites, currentCampaignId } = useCatalogs();
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const [unitId, setUnitId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [basis, setBasis] = useState<DateBasis>("weighed");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [scope, setScope] = useState<Scope>("approved");
  const campaign = campaignId ?? currentCampaignId;

  const nameOf = (list: Array<{ id: string; name: string }>, id: string) => list.find((row) => row.id === id)?.name ?? "";
  const campaignName = (id: string) => {
    const row = campaigns.find((item) => item.id === id);
    return row ? campaignLabel(row, products) : "";
  };

  const report: PurchaseRow[] = rows
    .filter(({ ticket }) => (scope === "approved" ? ticket.status === "approved" : ticket.status !== "draft"))
    .filter(({ ticket, payable }) => (!campaign || ticket.fields.campaignId === campaign) && (!unitId || payable.unitId === unitId) && (!supplierId || ticket.fields.supplierId === supplierId))
    .filter(({ ticket }) => inRange(basis === "weighed" ? ticket.fields.weighedAt : ticket.fields.officeArrivalDate, from, to))
    .sort((a, b) => (a.ticket.fields.weighedAt || "").localeCompare(b.ticket.fields.weighedAt || "") || a.ticket.code.localeCompare(b.ticket.code))
    .map(({ ticket, payable, obligation: computed }) => {
      // Solo una boleta aprobada genera obligación: las demás muestran su importe pero no pagado ni saldo.
      const obligation = ticket.status === "approved" ? computed : null;
      const supplier = suppliers.find((row) => row.id === ticket.fields.supplierId);
      const price = payable.closing ? payable.closing.finalPriceCents + payable.closing.bonusCents : payable.unitPriceCents;
      return {
        id: ticket.id,
        code: ticket.code,
        scaleTicket: ticket.fields.scaleTicket,
        supplier: supplier?.name ?? "Sin proveedor",
        taxId: supplier?.taxId ?? "",
        unit: nameOf(units, payable.unitId),
        site: nameOf(sites, ticket.fields.siteId),
        campaign: campaignName(ticket.fields.campaignId),
        weighedOn: ticket.fields.weighedAt.slice(0, 10),
        arrivalOn: ticket.fields.officeArrivalDate,
        status: ticketStatusMeta[ticket.status].label,
        netGrams: parseScaled(ticket.fields.netKg, 3),
        liquidGrams: parseScaled(ticket.fields.liquidKg, 3),
        quantity: payable.adjustment?.quantity ?? payable.baseQuantity,
        quantityUnit: payable.unit,
        priceCents: price,
        currency: payable.currency,
        amountCents: obligation?.amountCents ?? payable.amountCents,
        estimated: isEstimated(payable) ? "Sí" : "No",
        paidCents: obligation?.paidCents ?? null,
        balanceCents: obligation?.balanceCents ?? null,
        paymentStatus: obligation ? obligationStatusMeta[obligation.status].label : "Sin obligación (no aprobada)",
      };
    });

  const currencies = (["BOB", "USD"] as const).filter((currency) => report.some((row) => row.currency === currency));
  const amount = sumByCurrency(report, (row) => row.currency, (row) => (row.paidCents === null ? null : row.amountCents));
  const paid = sumByCurrency(report, (row) => row.currency, (row) => row.paidCents);
  const balance = sumByCurrency(report, (row) => row.currency, (row) => row.balanceCents);
  const totals: TotalLine[] = currencies.flatMap((currency) => [
    { label: `Importe aprobado ${currency}`, currency, cents: amount[currency] },
    { label: `Pagado ${currency}`, currency, cents: paid[currency] },
    { label: `Saldo ${currency}`, currency, cents: balance[currency] },
  ]);

  const basisLabel = basis === "weighed" ? "Fecha de pesaje" : "Llegada a oficina";
  const filterSummary = [
    `Campaña: ${campaign ? campaignName(campaign) : "Todas"}`,
    `Unidad de negocio: ${unitId ? nameOf(units, unitId) : "Todas"}`,
    `Proveedor: ${supplierId ? nameOf(suppliers, supplierId) : "Todos"}`,
    `${basisLabel}: ${from || "inicio"} a ${to || "hoy"}`,
    `Boletas: ${scope === "approved" ? "aprobadas" : "recibidas (en revisión, observadas, aprobadas y rechazadas)"}`,
    "Importes por moneda, sin conversión. Pagado y saldo solo en boletas aprobadas.",
  ];

  return (
    <ReportView
      current="/reportes/compras"
      title="Compras"
      description="Boletas recibidas con su importe, lo pagado y el saldo, en la moneda de cada boleta."
      filterSummary={filterSummary}
      columns={COLUMNS}
      rows={report}
      rowKey={(row) => row.id}
      rowHref={(row) => `/boletas/${row.id}`}
      totals={totals}
      fileName={reportFileName("Compras", from, to)}
      filters={
        <>
          <ToolbarGroup>
            <Select controlSize="sm" className={styles.filterSelect} aria-label="Campaña" value={campaign} onChange={(event) => setCampaignId(event.target.value)}>
              <option value="">Todas las campañas</option>
              {campaigns.map((row) => (
                <option key={row.id} value={row.id}>
                  {campaignLabel(row, products)}
                </option>
              ))}
            </Select>
            <Select controlSize="sm" className={styles.filterSelect} aria-label="Unidad de negocio" value={unitId} onChange={(event) => setUnitId(event.target.value)}>
              <option value="">Todas las unidades</option>
              {units.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </Select>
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
          </ToolbarGroup>
          <ToolbarGroup>
            <Select controlSize="sm" className={styles.filterSelect} aria-label="Fecha que filtra" value={basis} onChange={(event) => setBasis(event.target.value as DateBasis)}>
              <option value="weighed">Fecha de pesaje</option>
              <option value="arrival">Llegada a oficina</option>
            </Select>
            <span className={styles.dateRange}>
              <Input controlSize="sm" type="date" className={styles.dateInput} aria-label="Desde" value={from} onChange={(event) => setFrom(event.target.value)} />a
              <Input controlSize="sm" type="date" className={styles.dateInput} aria-label="Hasta" value={to} onChange={(event) => setTo(event.target.value)} />
            </span>
          </ToolbarGroup>
          <SegmentedControl
            name="purchases-scope"
            label="Boletas"
            value={scope}
            onValueChange={(value) => setScope(value as Scope)}
            options={[
              { value: "approved", label: "Aprobadas" },
              { value: "all", label: "Recibidas" },
            ]}
          />
        </>
      }
    />
  );
}
