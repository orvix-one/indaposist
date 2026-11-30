/* Despachos a clientes (IND-04.02): líneas de producto, respaldo y la cuenta por cobrar que nace al confirmar. */

// Ruta relativa con extensión: los tests de dominio corren con node --test, que no resuelve el alias @/.
import { parseScaled, productToCents, type Currency } from "../../../shared/money.ts";

export const QUANTITY_DECIMALS = 3;
export const PRICE_DECIMALS = 2;
export const DISPATCH_UNITS = ["t", "kg"] as const;
export type DispatchUnit = (typeof DISPATCH_UNITS)[number];

/** Documento de respaldo del despacho (remisión, factura o nota de entrega). */
export type DispatchDocument = {
  name: string;
  kind: "pdf" | "image";
  url: string;
  sha256: string;
  sizeBytes: number;
  synthetic?: boolean;
};

export type DispatchLine = {
  id: string;
  productId: string;
  /** Cantidad con hasta 3 decimales, en formato boliviano. */
  quantity: string;
  unit: DispatchUnit;
  /** Precio por unidad con hasta 2 decimales. */
  price: string;
};

export type DispatchInput = {
  customerId: string;
  dispatchedOn: string;
  /** Número de la remisión, factura o nota de entrega. */
  documentNumber: string;
  destination: string;
  currency: Currency;
  lines: DispatchLine[];
  document: DispatchDocument | null;
  notes: string;
};

export type DispatchStatus = "draft" | "confirmed";

export type Dispatch = DispatchInput & {
  id: string;
  status: DispatchStatus;
  confirmedAt?: string;
  confirmedBy?: string;
  createdAt: string;
  updatedAt: string;
};

export type LineField = "productId" | "quantity" | "price";
export type DispatchField = "customerId" | "dispatchedOn" | "documentNumber" | "destination" | "lines" | "form" | `lines.${string}.${LineField}`;
export type DispatchErrors = Partial<Record<DispatchField, string>>;
export type DispatchValidation = { ok: true } | { ok: false; errors: DispatchErrors };

export function lineErrorKey(lineId: string, field: LineField): DispatchField {
  return `lines.${lineId}.${field}`;
}

export function emptyLine(id: string): DispatchLine {
  return { id, productId: "", quantity: "", unit: "t", price: "" };
}

export function emptyDispatch(lineId: string): DispatchInput {
  return { customerId: "", dispatchedOn: "", documentNumber: "", destination: "", currency: "BOB", lines: [emptyLine(lineId)], document: null, notes: "" };
}

/** Importe de una línea en centavos (cantidad × precio, redondeado), o null si falta un valor. */
export function lineAmountCents(line: Pick<DispatchLine, "quantity" | "price">): bigint | null {
  const quantity = parseScaled(line.quantity, QUANTITY_DECIMALS);
  const price = parseScaled(line.price, PRICE_DECIMALS);
  if (quantity === null || price === null) return null;
  return productToCents(quantity, QUANTITY_DECIMALS, price, PRICE_DECIMALS);
}

/** Cantidad de una línea en kilogramos con 3 decimales (gramos), o null. */
export function lineGrams(line: Pick<DispatchLine, "quantity" | "unit">): bigint | null {
  const quantity = parseScaled(line.quantity, QUANTITY_DECIMALS);
  if (quantity === null) return null;
  return line.unit === "kg" ? quantity : quantity * 1000n;
}

/** Totales de las líneas completas: importe en la moneda del despacho y peso en gramos. */
export function dispatchTotals(lines: DispatchLine[]): { amountCents: bigint; grams: bigint; complete: boolean } {
  let amountCents = 0n;
  let grams = 0n;
  let complete = lines.length > 0;
  for (const line of lines) {
    const amount = lineAmountCents(line);
    const weight = lineGrams(line);
    if (amount === null || weight === null) complete = false;
    amountCents += amount ?? 0n;
    grams += weight ?? 0n;
  }
  return { amountCents, grams, complete };
}

export function normalizeDocumentNumber(value: string): string {
  return value.toUpperCase().replace(/[^0-9A-Z]/g, "");
}

type Context = { existing: Dispatch[]; selfId?: string; today: string; customerIds: string[] };

/**
 * Un borrador solo exige cliente y que lo escrito sea válido. La confirmación exige todo:
 * fecha no futura, número de documento único, destino y al menos una línea completa.
 */
export function validateDispatch(input: DispatchInput, mode: "draft" | "confirm", { existing, selfId, today, customerIds }: Context): DispatchValidation {
  const errors: DispatchErrors = {};
  const confirming = mode === "confirm";

  if (!input.customerId) errors.customerId = "Elige el cliente.";
  else if (!customerIds.includes(input.customerId)) errors.customerId = "El cliente ya no existe.";

  if (!input.dispatchedOn) {
    if (confirming) errors.dispatchedOn = "Ingresa la fecha del despacho.";
  } else if (input.dispatchedOn > today) errors.dispatchedOn = "La fecha no puede ser futura.";

  const number = normalizeDocumentNumber(input.documentNumber);
  if (!number) {
    if (confirming) errors.documentNumber = "Ingresa el número de la remisión o factura.";
  } else {
    const duplicate = existing.find((row) => row.id !== selfId && normalizeDocumentNumber(row.documentNumber) === number);
    if (duplicate) errors.documentNumber = "Ya existe otro despacho con este número.";
  }

  if (confirming && !input.destination.trim()) errors.destination = "Ingresa el destino.";

  if (input.lines.length === 0 && confirming) errors.lines = "Agrega al menos una línea.";
  for (const line of input.lines) {
    if (!line.productId && confirming) errors[lineErrorKey(line.id, "productId")] = "Elige el producto.";
    const quantity = parseScaled(line.quantity, QUANTITY_DECIMALS);
    if (line.quantity.trim() === "") {
      if (confirming) errors[lineErrorKey(line.id, "quantity")] = "Ingresa la cantidad.";
    } else if (quantity === null || quantity === 0n) errors[lineErrorKey(line.id, "quantity")] = "Mayor que cero, hasta 3 decimales.";
    const price = parseScaled(line.price, PRICE_DECIMALS);
    if (line.price.trim() === "") {
      if (confirming) errors[lineErrorKey(line.id, "price")] = "Ingresa el precio.";
    } else if (price === null || price === 0n) errors[lineErrorKey(line.id, "price")] = "Mayor que cero, hasta 2 decimales.";
  }

  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true };
}

export type ReceivableStatus = "pending" | "partial" | "collected";

/** Cuenta por cobrar de un despacho confirmado; `collectedCents` es lo aplicado por cobros vigentes (IND-05). */
export type Receivable = { dispatchId: string; customerId: string; documentNumber: string; currency: Currency; dispatchedOn: string; amountCents: bigint; collectedCents: bigint; balanceCents: bigint; status: ReceivableStatus };

export function receivableFor(dispatch: Dispatch, collectedCents = 0n): Receivable | null {
  if (dispatch.status !== "confirmed") return null;
  const { amountCents } = dispatchTotals(dispatch.lines);
  const balanceCents = amountCents - collectedCents;
  return {
    dispatchId: dispatch.id,
    customerId: dispatch.customerId,
    documentNumber: dispatch.documentNumber,
    currency: dispatch.currency,
    dispatchedOn: dispatch.dispatchedOn,
    amountCents,
    collectedCents,
    balanceCents,
    status: balanceCents <= 0n ? "collected" : collectedCents > 0n ? "partial" : "pending",
  };
}

/** Saldos por cobrar sumados por moneda, sin mezclarlas. */
export function balancesByCurrency(receivables: Receivable[]): Partial<Record<Currency, bigint>> {
  const totals: Partial<Record<Currency, bigint>> = {};
  for (const receivable of receivables) totals[receivable.currency] = (totals[receivable.currency] ?? 0n) + receivable.balanceCents;
  return totals;
}
