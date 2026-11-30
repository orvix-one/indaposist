/* Límite de compra de cada RAU (IND-02.16): hectáreas certificadas × rendimiento permitido, por campaña. */

// Ruta relativa con extensión: los tests de dominio corren con node --test, que no resuelve el alias @/.
import { divideRounded, formatScaled } from "../../../shared/money.ts";
import { ticketLoadGrams } from "./rules.ts";
import { parseHectares, type Rau } from "./supplier.ts";
import type { TicketFields, TicketStatus } from "./types.ts";

/** Toneladas que se pueden comprar por hectárea certificada. Provisional hasta que Administración lo confirme (D03). */
export const RAU_TONNES_PER_HECTARE = "2,5";
const GRAMS_PER_HECTARE = 2_500_000n;

/** Desde qué porcentaje del límite se avisa que el RAU está por agotarse. */
export const RAU_NEAR_PERCENT = 90n;

/** Boletas que consumen el límite: las que se están comprando o ya se compraron. Borradores y rechazadas no cuentan. */
export const RAU_COUNTED_STATUSES: readonly TicketStatus[] = ["in_review", "observed", "approved"];

export type RauStatus = "ok" | "near" | "exceeded" | "unknown";

export type RauUsage = {
  /** Id del RAU, o "" para la suma de todos los del proveedor. */
  rauId: string;
  limitGrams: bigint | null;
  usedGrams: bigint;
  ticketCount: number;
  status: RauStatus;
};

export type SupplierRauUsage = {
  raus: RauUsage[];
  /** Boletas de un proveedor con varios RAU que todavía no indican a cuál corresponden. */
  unassigned: { usedGrams: bigint; ticketCount: number };
  total: RauUsage;
};

type TicketLike = { id: string; status: TicketStatus; fields: Pick<TicketFields, "supplierId" | "campaignId" | "rauId" | "quantity" | "quantityUnit"> };

/** Toneladas permitidas para un RAU, en gramos. Null si las hectáreas no son válidas. */
export function rauLimitGrams(hectares: string): bigint | null {
  const centi = parseHectares(hectares);
  return centi === null ? null : (centi * GRAMS_PER_HECTARE) / 100n;
}

/**
 * RAU al que se carga una boleta: el elegido si sigue siendo del proveedor; si el proveedor tiene un solo RAU, ese.
 * Cadena vacía si tiene varios y no se eligió, o si no tiene ninguno.
 */
export function ticketRauId(fields: Pick<TicketFields, "rauId">, raus: Array<Pick<Rau, "id">>): string {
  if (fields.rauId && raus.some((rau) => rau.id === fields.rauId)) return fields.rauId;
  return raus.length === 1 ? raus[0].id : "";
}

export function rauStatus(usedGrams: bigint, limitGrams: bigint | null): RauStatus {
  if (limitGrams === null) return "unknown";
  if (usedGrams > limitGrams) return "exceeded";
  if (usedGrams * 100n >= limitGrams * RAU_NEAR_PERCENT) return "near";
  return "ok";
}

/**
 * Cuánto lleva comprado cada RAU del proveedor en la campaña.
 * `current` reemplaza a la boleta con ese id por sus valores en edición y la cuenta aunque todavía sea borrador.
 */
export function supplierRauUsage(
  supplier: { id: string; raus: Rau[] },
  tickets: TicketLike[],
  campaignId: string,
  current?: TicketLike,
): SupplierRauUsage {
  const counted = tickets.filter((ticket) => ticket.id !== current?.id && RAU_COUNTED_STATUSES.includes(ticket.status));
  if (current) counted.push(current);
  const mine = counted.filter((ticket) => ticket.fields.supplierId === supplier.id && ticket.fields.campaignId === campaignId);

  const used = new Map<string, { grams: bigint; count: number }>();
  for (const ticket of mine) {
    const grams = ticketLoadGrams(ticket.fields);
    if (grams === null) continue;
    const key = ticketRauId(ticket.fields, supplier.raus);
    const entry = used.get(key) ?? { grams: 0n, count: 0 };
    used.set(key, { grams: entry.grams + grams, count: entry.count + 1 });
  }

  const raus = supplier.raus.map((rau) => {
    const entry = used.get(rau.id) ?? { grams: 0n, count: 0 };
    const limitGrams = rauLimitGrams(rau.hectares);
    return { rauId: rau.id, limitGrams, usedGrams: entry.grams, ticketCount: entry.count, status: rauStatus(entry.grams, limitGrams) };
  });
  const unassigned = used.get("") ?? { grams: 0n, count: 0 };

  const limits = raus.map((rau) => rau.limitGrams).filter((limit): limit is bigint => limit !== null);
  const totalLimit = limits.length > 0 ? limits.reduce((sum, limit) => sum + limit, 0n) : null;
  const totalUsed = [...used.values()].reduce((sum, entry) => sum + entry.grams, 0n);
  const totalCount = [...used.values()].reduce((sum, entry) => sum + entry.count, 0);

  return {
    raus,
    unassigned: { usedGrams: unassigned.grams, ticketCount: unassigned.count },
    total: { rauId: "", limitGrams: totalLimit, usedGrams: totalUsed, ticketCount: totalCount, status: rauStatus(totalUsed, totalLimit) },
  };
}

/** Peor estado entre los RAU de un proveedor y su total, para listados. */
export function worstRauStatus(usage: SupplierRauUsage): RauStatus {
  const order: RauStatus[] = ["exceeded", "near", "ok", "unknown"];
  const all = [...usage.raus.map((rau) => rau.status), usage.total.status];
  return order.find((status) => all.includes(status)) ?? "unknown";
}

/** Porcentaje usado del límite, entero y redondeado. */
export function usedPercent(usage: Pick<RauUsage, "usedGrams" | "limitGrams">): number | null {
  if (usage.limitGrams === null || usage.limitGrams === 0n) return null;
  return Number(divideRounded(usage.usedGrams * 100n, usage.limitGrams));
}

/** Toneladas con hasta 3 decimales, por ejemplo «62,5 t». */
export function formatTonnes(grams: bigint): string {
  return `${formatScaled(divideRounded(grams, 1000n), 3, 0)} t`;
}

/** Hectáreas con sus decimales, por ejemplo «25 ha» o «12,75 ha». */
export function formatHectares(hectares: string): string {
  const centi = parseHectares(hectares);
  return centi === null ? "—" : `${formatScaled(centi, 2, 0)} ha`;
}
