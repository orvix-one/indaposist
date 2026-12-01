"use client";

/* Resumen del inicio (IND-00.10): lo que se debe a proveedores, lo que falta cobrar y lo que requiere atención. */

import { AlertTriangle, ArrowRight, Banknote, FileClock, Truck, Wallet } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { useCatalogs } from "@/modules/catalogs";
import { formatTonnes, useRauAlerts, useTickets } from "@/modules/intake";
import { isEstimated, usePayments } from "@/modules/purchasing";
import { useSales } from "@/modules/sales";
import { formatMoney } from "@/shared/money";
import { Badge, Card, CardBody, CardHeader, Stat, StatGrid } from "@/shared/ui";
import { sumByCurrency } from "../domain/report";
import styles from "./reports.module.css";

type Attention = { key: string; href: string; icon: ReactNode; text: string; tone?: "danger" | "warning" };

export function HomeSummary() {
  const { rows } = usePayments();
  const { receivables, dispatches } = useSales();
  const tickets = useTickets();
  const { currentCampaignId } = useCatalogs();
  const rauAlerts = useRauAlerts(currentCampaignId);

  const open = rows.filter((row) => row.obligation !== null && row.obligation.status !== "paid");
  const payable = sumByCurrency(open, (row) => row.obligation!.currency, (row) => row.obligation!.balanceCents);
  const estimated = open.filter((row) => isEstimated(row.payable)).length;
  const pending = receivables.filter((row) => row.status !== "collected");
  const receivable = sumByCurrency(pending, (row) => row.currency, (row) => row.balanceCents);
  const inReview = tickets.filter((ticket) => ticket.status === "in_review").length;
  const drafts = dispatches.filter((row) => row.status === "draft").length;

  const attention: Attention[] = [
    ...rauAlerts.map((alert) => ({
      key: `rau-${alert.supplierId}`,
      href: `/proveedores/${alert.supplierId}`,
      icon: <AlertTriangle aria-hidden />,
      tone: alert.status === "exceeded" ? ("danger" as const) : ("warning" as const),
      text: `${alert.supplierName}: ${alert.status === "exceeded" ? "superó el" : "está cerca del"} límite del RAU (${formatTonnes(alert.usedGrams)}${alert.limitGrams !== null ? ` de ${formatTonnes(alert.limitGrams)}` : ""})`,
    })),
    ...(inReview > 0 ? [{ key: "review", href: "/boletas?estado=in_review", icon: <FileClock aria-hidden />, text: `${inReview} boleta${inReview === 1 ? "" : "s"} esperando aprobación` }] : []),
    ...(drafts > 0 ? [{ key: "drafts", href: "/despachos", icon: <Truck aria-hidden />, text: `${drafts} despacho${drafts === 1 ? "" : "s"} en borrador sin confirmar` }] : []),
  ];

  return (
    <div className={styles.homeGrid}>
      <StatGrid>
        <Stat label="Por pagar a proveedores" icon={<Wallet aria-hidden />} value={formatMoney(payable.BOB, "BOB")} meta={`${formatMoney(payable.USD, "USD")} · ${open.length} boleta${open.length === 1 ? "" : "s"} abierta${open.length === 1 ? "" : "s"}${estimated ? `, ${estimated} con precio estimado` : ""}`} />
        <Stat label="Por cobrar a clientes" icon={<Banknote aria-hidden />} value={formatMoney(receivable.BOB, "BOB")} meta={`${formatMoney(receivable.USD, "USD")} · ${pending.length} despacho${pending.length === 1 ? "" : "s"} pendiente${pending.length === 1 ? "" : "s"}`} />
      </StatGrid>
      <Card>
        <CardHeader title="Para atender" description="Límites de RAU de la campaña actual, aprobaciones y despachos pendientes." />
        <CardBody>
          {attention.length === 0 ? (
            <p className={styles.reportNote}>Nada pendiente por ahora.</p>
          ) : (
            <ul className={styles.attentionList}>
              {attention.map((item) => (
                <li key={item.key}>
                  <Link href={item.href} className={styles.attentionItem}>
                    <span className={styles.attentionIcon} data-tone={item.tone}>
                      {item.icon}
                    </span>
                    <span>{item.text}</span>
                    {item.tone === "danger" && (
                      <Badge tone="danger" dot>
                        Límite superado
                      </Badge>
                    )}
                    <ArrowRight aria-hidden className={styles.attentionArrow} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
