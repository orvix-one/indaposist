import { divideRounded, formatScaled } from "@/shared/money";
import type { Tone } from "@/shared/ui";
import type { CollectionMethod } from "../domain/collection";
import type { Dispatch, Receivable, ReceivableStatus } from "../domain/dispatch";

export const DISPATCHES_ROUTE = "/despachos";

export const receivableStatusMeta: Record<ReceivableStatus, { label: string; tone: Tone }> = {
  pending: { label: "Pendiente de cobro", tone: "warning" },
  partial: { label: "Cobro parcial", tone: "info" },
  collected: { label: "Cobrado", tone: "success" },
};

/** Estado visible de un despacho: borrador, o el de su cuenta por cobrar. */
export function dispatchStatusMeta(dispatch: Dispatch, receivable: Receivable | undefined): { label: string; tone: Tone } {
  if (dispatch.status === "draft" || !receivable) return { label: "Borrador", tone: "neutral" };
  return receivableStatusMeta[receivable.status];
}

const dateFormat = new Intl.DateTimeFormat("es-BO", { day: "2-digit", month: "short", year: "numeric", timeZone: "America/La_Paz" });

export function formatDate(value: string): string {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return dateFormat.format(new Date(Date.UTC(year, month - 1, day, 12)));
}

/** Peso en toneladas con hasta 3 decimales, a partir de gramos. */
export function formatTonnes(grams: bigint): string {
  return `${formatScaled(divideRounded(grams, 1000n), 3, 0)} t`;
}

export function dispatchTitle(dispatch: Pick<Dispatch, "documentNumber" | "status">): string {
  return dispatch.documentNumber || (dispatch.status === "draft" ? "Borrador sin número" : "Sin número");
}

export const COLLECTIONS_ROUTE = "/cobros";

export const collectionMethodLabels: Record<CollectionMethod, string> = {
  transfer: "Transferencia bancaria",
  qr: "QR",
  check: "Cheque",
  deposit: "Depósito",
  cash: "Efectivo",
  other: "Otro",
};
