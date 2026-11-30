/*
 * Cobros a clientes con aplicación FIFO (IND-05.01).
 * Supuestos provisionales de D06, aprobados por Orvix el 30/11/2026 y a validar con Administración:
 * orden por fecha del despacho y, a igual fecha, por número de documento; un cobro solo se aplica a
 * despachos de su misma moneda; no se acepta un cobro mayor que el saldo pendiente (sin saldo a favor).
 */

// Ruta relativa con extensión: los tests de dominio corren con node --test, que no resuelve el alias @/.
import { parseScaled, type Currency } from "../../../shared/money.ts";
import type { DispatchDocument, Receivable } from "./dispatch.ts";

export const COLLECTION_METHODS = ["transfer", "qr", "check", "deposit", "cash", "other"] as const;
export type CollectionMethod = (typeof COLLECTION_METHODS)[number];

/** Parte de un cobro aplicada a un despacho. */
export type Application = { dispatchId: string; appliedCents: bigint };

export type Annulment = { annulledOn: string; reason: string; annulledBy: string; recordedAt: string };

export type Collection = {
  id: string;
  customerId: string;
  receivedOn: string;
  amountCents: bigint;
  currency: Currency;
  method: CollectionMethod;
  bank: string;
  /** Número de la transferencia, cheque o depósito. */
  reference: string;
  receipt: DispatchDocument;
  notes: string;
  applications: Application[];
  recordedBy: string;
  recordedAt: string;
  annulment?: Annulment;
};

export type CollectionInput = {
  customerId: string;
  receivedOn: string;
  amount: string;
  currency: Currency;
  method: CollectionMethod | "";
  bank: string;
  reference: string;
  receipt: DispatchDocument | null;
  notes: string;
};

export type CollectionField = "customerId" | "receivedOn" | "amount" | "method" | "receipt" | "form";
export type CollectionErrors = Partial<Record<CollectionField, string>>;

export type AnnulmentInput = { annulledOn: string; reason: string };
export type AnnulmentValidation = { ok: true } | { ok: false; errors: Partial<Record<keyof AnnulmentInput | "form", string>> };

export function isAnnulled(collection: Pick<Collection, "annulment">): boolean {
  return collection.annulment !== undefined;
}

/** Lo cobrado por despacho, sin contar los cobros anulados. */
export function collectedByDispatch(collections: Collection[]): Map<string, bigint> {
  const totals = new Map<string, bigint>();
  for (const collection of collections) {
    if (isAnnulled(collection)) continue;
    for (const { dispatchId, appliedCents } of collection.applications) totals.set(dispatchId, (totals.get(dispatchId) ?? 0n) + appliedCents);
  }
  return totals;
}

/** Despachos con saldo de un cliente en una moneda, del más antiguo al más nuevo. */
export function fifoQueue(receivables: Receivable[], customerId: string, currency: Currency): Receivable[] {
  return receivables
    .filter((row) => row.customerId === customerId && row.currency === currency && row.balanceCents > 0n)
    .sort((a, b) => a.dispatchedOn.localeCompare(b.dispatchedOn) || a.documentNumber.localeCompare(b.documentNumber, "es", { numeric: true }) || a.dispatchId.localeCompare(b.dispatchId));
}

/** Reparte un importe sobre la cola FIFO. Devuelve null si supera el saldo pendiente. */
export function allocateFifo(amountCents: bigint, queue: Receivable[]): Application[] | null {
  const pending = queue.reduce((sum, row) => sum + row.balanceCents, 0n);
  if (amountCents > pending) return null;
  const applications: Application[] = [];
  let left = amountCents;
  for (const row of queue) {
    if (left === 0n) break;
    const applied = left < row.balanceCents ? left : row.balanceCents;
    applications.push({ dispatchId: row.dispatchId, appliedCents: applied });
    left -= applied;
  }
  return applications;
}

export type CollectionValidation =
  | { ok: true; amountCents: bigint; applications: Application[] }
  | { ok: false; errors: CollectionErrors; applications?: Application[] };

/** Valida un cobro contra los saldos vigentes y devuelve su distribución FIFO. */
export function validateCollection(input: CollectionInput, receivables: Receivable[], today: string): CollectionValidation {
  const errors: CollectionErrors = {};
  if (!input.customerId) errors.customerId = "Elige el cliente.";
  if (!input.receivedOn) errors.receivedOn = "Ingresa la fecha del cobro.";
  else if (input.receivedOn > today) errors.receivedOn = "La fecha no puede ser futura.";
  if (!input.method) errors.method = "Elige el método.";
  if (!input.receipt) errors.receipt = "Adjunta el comprobante.";

  const amountCents = parseScaled(input.amount, 2);
  let applications: Application[] | undefined;
  if (input.amount.trim() === "") errors.amount = "Ingresa el importe.";
  else if (amountCents === null || amountCents === 0n) errors.amount = "Usa un importe mayor que cero, con hasta 2 decimales.";
  else if (input.customerId) {
    const queue = fifoQueue(receivables, input.customerId, input.currency);
    const allocated = allocateFifo(amountCents, queue);
    if (queue.length === 0) errors.amount = "El cliente no tiene saldo pendiente en esta moneda.";
    else if (!allocated) errors.amount = "Supera el saldo pendiente del cliente en esta moneda.";
    else applications = allocated;
  }

  if (Object.keys(errors).length > 0 || !applications || amountCents === null) return { ok: false, errors, applications };
  return { ok: true, amountCents, applications };
}

/** True si la distribución mostrada al usuario coincide con la que se aplicaría ahora. */
export function samePreview(shown: Application[], current: Application[]): boolean {
  return shown.length === current.length && shown.every((row, index) => row.dispatchId === current[index].dispatchId && row.appliedCents === current[index].appliedCents);
}

export function validateAnnulment(input: AnnulmentInput, collection: Collection, today: string): AnnulmentValidation {
  if (isAnnulled(collection)) return { ok: false, errors: { form: "El cobro ya está anulado." } };
  const errors: Partial<Record<keyof AnnulmentInput, string>> = {};
  if (!input.annulledOn) errors.annulledOn = "Ingresa la fecha de la anulación.";
  else if (input.annulledOn < collection.receivedOn) errors.annulledOn = "No puede ser anterior al cobro.";
  else if (input.annulledOn > today) errors.annulledOn = "La fecha no puede ser futura.";
  if (!input.reason.trim()) errors.reason = "Indica el motivo.";
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true };
}
