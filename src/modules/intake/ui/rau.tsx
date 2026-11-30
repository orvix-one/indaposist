"use client";

/* Piezas de interfaz del RAU (IND-02.16): marcas, barra de consumo y texto del límite. */

import { Badge, type Tone } from "@/shared/ui";
import { RAU_TONNES_PER_HECTARE, formatTonnes, usedPercent, type RauStatus, type RauUsage } from "../domain/rau";
import { hasRau, type SupplierInput } from "../domain/supplier";
import styles from "./suppliers.module.css";

export const rauStatusMeta: Record<RauStatus, { label: string; tone: Tone }> = {
  ok: { label: "Dentro del límite", tone: "success" },
  near: { label: "Cerca del límite", tone: "warning" },
  exceeded: { label: "Límite superado", tone: "danger" },
  unknown: { label: "Sin hectáreas", tone: "neutral" },
};

export const RAU_RULE = `${RAU_TONNES_PER_HECTARE} t por hectárea certificada, por campaña`;

export function RauBadge({ supplier }: { supplier: Pick<SupplierInput, "raus"> }) {
  if (!hasRau(supplier)) {
    return (
      <Badge tone="warning" dot>
        Sin RAU
      </Badge>
    );
  }
  return (
    <Badge tone="success" dot>
      {supplier.raus.length === 1 ? "Con RAU" : `${supplier.raus.length} RAU`}
    </Badge>
  );
}

export function RauStatusBadge({ status }: { status: RauStatus }) {
  const meta = rauStatusMeta[status];
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  );
}

/** «25,3 t de 62,5 t (40 %) · quedan 37,2 t», o «supera el límite por 3 t». */
export function usageSummary(usage: Pick<RauUsage, "usedGrams" | "limitGrams">): string {
  if (usage.limitGrams === null) return `${formatTonnes(usage.usedGrams)} comprados, sin límite calculable`;
  const percent = usedPercent(usage);
  const base = `${formatTonnes(usage.usedGrams)} de ${formatTonnes(usage.limitGrams)} (${percent} %)`;
  return usage.usedGrams > usage.limitGrams
    ? `${base}: supera el límite por ${formatTonnes(usage.usedGrams - usage.limitGrams)}`
    : `${base}, quedan ${formatTonnes(usage.limitGrams - usage.usedGrams)}`;
}

/** Barra del consumo del límite; se llena en rojo si lo supera. */
export function RauMeter({ usage }: { usage: RauUsage }) {
  const percent = usedPercent(usage);
  if (percent === null) return null;
  return (
    <div className={styles.meter} data-status={usage.status} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(percent, 100)} aria-label="Consumo del límite del RAU">
      <span style={{ width: `${Math.min(percent, 100)}%` }} />
    </div>
  );
}
