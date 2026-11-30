/* Reglas de pagos (funcional.md § Pagos por boleta y § Un pago para varias boletas). Sin IO: el estado vive en el store en memoria. */

import { RATE_DECIMALS, convertCents, divideRounded, formatMoney, formatScaled, parseScaled, productToCents, type Currency } from "../../../shared/money.ts";
import {
  PAYMENT_METHODS,
  type Allocation,
  type Obligation,
  type PayableEntry,
  type PayableTicket,
  type Payment,
  type PaymentField,
  type AdjustmentInput,
  type ClosingInput,
  type LoadAdjustment,
  type PriceClosing,
  type PaymentInput,
  type ReversalInput,
} from "./types.ts";

/** Lo que un pago aplicó a una boleta (0 si no la cubre). */
export function appliedTo(payment: Pick<Payment, "allocations">, ticketId: string): bigint {
  return payment.allocations.filter((allocation) => allocation.ticketId === ticketId).reduce((sum, allocation) => sum + allocation.appliedCents, 0n);
}

export function isReversed(payment: Pick<Payment, "reversal">): boolean {
  return payment.reversal !== undefined;
}

export function coversTicket(payment: Pick<Payment, "allocations">, ticketId: string): boolean {
  return payment.allocations.some((allocation) => allocation.ticketId === ticketId);
}

/** Obligación de pago de una boleta. Solo una boleta aprobada y con importe genera obligación. */
export function obligationFor(ticket: Pick<PayableTicket, "id" | "currency" | "amountCents" | "approved">, payments: Payment[]): Obligation | null {
  if (!ticket.approved || ticket.amountCents === null) return null;
  // Un pago revertido sigue en el historial pero no cuenta en lo pagado.
  const paidCents = payments.filter((payment) => !isReversed(payment)).reduce((sum, payment) => sum + appliedTo(payment, ticket.id), 0n);
  const balanceCents = ticket.amountCents - paidCents;
  return {
    ticketId: ticket.id,
    currency: ticket.currency,
    amountCents: ticket.amountCents,
    paidCents,
    balanceCents,
    status: paidCents === 0n ? "pending" : balanceCents > 0n ? "partial" : "paid",
  };
}

/** Motivo por el que la boleta no admite pagos, o null si los admite. */
export function paymentBlocker(ticket: PayableTicket, obligation: Obligation | null): string | null {
  if (!ticket.approved) return "Solo se registran pagos de boletas aprobadas.";
  if (!obligation) return "La boleta no tiene importe: faltan carga o precio.";
  if (obligation.balanceCents <= 0n) return "La boleta ya está pagada.";
  return null;
}

/** Motivo por el que estas boletas no se pueden pagar con un mismo comprobante, o null si se puede. */
export function batchBlocker(entries: PayableEntry[]): string | null {
  if (entries.length === 0) return "Elige al menos una boleta.";
  for (const { ticket, obligation } of entries) {
    const blocker = paymentBlocker(ticket, obligation);
    if (blocker) return entries.length === 1 ? blocker : `${ticket.label}: ${blocker}`;
  }
  const distinct = (pick: (ticket: PayableTicket) => string) => new Set(entries.map(({ ticket }) => pick(ticket))).size > 1;
  if (distinct((ticket) => ticket.supplierId)) return "Las boletas son de proveedores distintos.";
  if (distinct((ticket) => ticket.unitId)) return "Las boletas son de unidades de negocio distintas: págalas por separado.";
  if (distinct((ticket) => ticket.currency)) return "Las boletas tienen monedas distintas: págalas por separado.";
  return null;
}

/** Orden de reparto: llegada a oficina más antigua primero; a igual fecha, por identificador. */
export function sortForAllocation<T extends PayableEntry>(entries: T[]): T[] {
  return [...entries].sort((a, b) => a.ticket.arrivalDate.localeCompare(b.ticket.arrivalDate) || a.ticket.id.localeCompare(b.ticket.id));
}

/** Reparte un total de la boleta más antigua a la más nueva, saldando cada una antes de pasar a la siguiente. Incluye las boletas que reciben 0. */
export function allocateOldestFirst(totalCents: bigint, entries: PayableEntry[]): Allocation[] {
  let remaining = totalCents;
  return sortForAllocation(entries).map(({ ticket, obligation }) => {
    const balance = obligation?.balanceCents ?? 0n;
    const appliedCents = remaining > balance ? balance : remaining > 0n ? remaining : 0n;
    remaining -= appliedCents;
    return { ticketId: ticket.id, appliedCents };
  });
}

type FieldErrors = Partial<Record<PaymentField | "form", string>>;

function checkFields(input: PaymentInput, today: string) {
  const errors: FieldErrors = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.paidOn)) errors.paidOn = "Indica la fecha del pago.";
  else if (input.paidOn > today) errors.paidOn = "La fecha no puede ser posterior a hoy.";

  const amountCents = parseScaled(input.amount, 2);
  if (input.amount.trim() === "") errors.amount = "Indica el importe.";
  else if (amountCents === null) errors.amount = "Número no válido (hasta 2 decimales).";
  else if (amountCents === 0n) errors.amount = "Debe ser mayor que cero.";

  const rate = parseScaled(input.rate, RATE_DECIMALS);
  if (input.rate.trim() === "") errors.rate = "Indica el tipo de cambio de la fecha del pago.";
  else if (rate === null) errors.rate = `Número no válido (hasta ${RATE_DECIMALS} decimales).`;
  else if (rate === 0n) errors.rate = "Debe ser mayor que cero.";

  if (!PAYMENT_METHODS.includes(input.method as never)) errors.method = "Elige el método de pago.";
  if (!input.bank.trim()) errors.bank = "Indica el banco.";
  if (!input.account.trim()) errors.account = "Indica la cuenta bancaria.";
  if (!input.responsible.trim()) errors.responsible = "Indica quién realizó el pago.";
  if (!input.gloss.trim()) errors.gloss = "Indica la glosa para Contabilidad.";
  if (!input.receipt) errors.receipt = "Adjunta el comprobante.";
  return { errors, amountCents, rate };
}

export type BatchValidation =
  | { ok: true; amountCents: bigint; rate: bigint; appliedCents: bigint; allocations: Allocation[] }
  | { ok: false; errors: FieldErrors; allocationErrors: Record<string, string> };

/**
 * Valida un comprobante que cubre una o varias boletas contra los saldos vigentes.
 * Sin `manual`, reparte de la más antigua a la más nueva; con `manual`, usa los montos escritos por boleta (en la moneda de las boletas).
 * `today` es la fecha de negocio (America/La_Paz) en AAAA-MM-DD.
 */
export function validateBatchPayment(input: PaymentInput, entries: PayableEntry[], today: string, manual?: Record<string, string>): BatchValidation {
  const blocker = batchBlocker(entries);
  if (blocker) return { ok: false, errors: { form: blocker }, allocationErrors: {} };

  const { errors, amountCents, rate } = checkFields(input, today);
  const allocationErrors: Record<string, string> = {};
  const currency = entries[0].ticket.currency;
  const balances = new Map(entries.map(({ ticket, obligation }) => [ticket.id, obligation?.balanceCents ?? 0n]));
  const totalBalance = [...balances.values()].reduce((sum, value) => sum + value, 0n);

  let appliedCents = 0n;
  let allocations: Allocation[] = [];
  if (amountCents && rate) {
    appliedCents = convertCents(amountCents, input.currency, currency, rate);
    if (appliedCents === 0n) errors.amount ??= "Convertido a la moneda de las boletas da cero.";
    else if (appliedCents > totalBalance) {
      errors.amount ??= `Supera el saldo pendiente${entries.length > 1 ? " de las boletas elegidas" : ""}, de ${formatMoney(totalBalance, currency)}.`;
    } else if (!manual) {
      allocations = allocateOldestFirst(appliedCents, entries);
    } else {
      allocations = sortForAllocation(entries).map(({ ticket }) => {
        const raw = manual[ticket.id] ?? "";
        const value = raw.trim() === "" ? 0n : parseScaled(raw, 2);
        if (value === null) {
          allocationErrors[ticket.id] = "Número no válido (hasta 2 decimales).";
          return { ticketId: ticket.id, appliedCents: 0n };
        }
        if (value > balances.get(ticket.id)!) allocationErrors[ticket.id] = `Supera su saldo de ${formatMoney(balances.get(ticket.id)!, currency)}.`;
        return { ticketId: ticket.id, appliedCents: value };
      });
      const sum = allocations.reduce((total, allocation) => total + allocation.appliedCents, 0n);
      if (Object.keys(allocationErrors).length === 0 && sum !== appliedCents) {
        errors.form = `Los montos por boleta suman ${formatMoney(sum, currency)}; deben sumar ${formatMoney(appliedCents, currency)}, el importe convertido.`;
      }
    }
  }

  if (Object.keys(errors).length > 0 || Object.keys(allocationErrors).length > 0 || amountCents === null || rate === null) {
    return { ok: false, errors, allocationErrors };
  }
  return { ok: true, amountCents, rate, appliedCents, allocations: allocations.filter((allocation) => allocation.appliedCents > 0n) };
}

export type PaymentValidation =
  | { ok: true; amountCents: bigint; rate: bigint; appliedCents: bigint; allocations: Allocation[] }
  | { ok: false; errors: FieldErrors };

/** Valida un pago de una sola boleta: el mismo caso con una asignación. */
export function validatePayment(input: PaymentInput, ticket: PayableTicket, obligation: Obligation | null, today: string): PaymentValidation {
  const result = validateBatchPayment(input, [{ ticket, obligation }], today);
  return result.ok ? result : { ok: false, errors: result.errors };
}

/** Importe que se aplicaría a las boletas, en su moneda, mientras se escribe. Null si faltan datos. */
export function previewApplied(input: Pick<PaymentInput, "amount" | "currency" | "rate">, target: { currency: Currency }): bigint | null {
  const amountCents = parseScaled(input.amount, 2);
  const rate = parseScaled(input.rate, RATE_DECIMALS);
  if (!amountCents || !rate) return null;
  return convertCents(amountCents, input.currency, target.currency, rate);
}

function joinLabels(labels: string[]): string {
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} y ${labels[labels.length - 1]}`;
}

/**
 * Glosa propuesta para Contabilidad (provisional, D04): producto, boletas, unidad, toneladas y precio promedio.
 * El precio promedio es la suma de los importes de las boletas dividida por sus toneladas.
 */
export function proposeGloss(options: {
  productName: string;
  unitName: string;
  tickets: Array<Pick<PayableTicket, "label" | "loadGrams" | "amountCents" | "currency">>;
  kind?: Payment["kind"];
}): string {
  const { productName, unitName, tickets, kind = "payment" } = options;
  const labels = tickets.map((ticket) => ticket.label);
  const parts = [`${kind === "advance" ? "Anticipo por compra" : "Compra"} de ${productName || "grano"}`, `${labels.length === 1 ? "boleta" : "boletas"} ${joinLabels(labels)}`];
  if (unitName) parts.push(unitName);
  const complete = tickets.length > 0 && tickets.every((ticket) => ticket.loadGrams !== null && ticket.amountCents !== null);
  if (complete) {
    const grams = tickets.reduce((sum, ticket) => sum + ticket.loadGrams!, 0n);
    const amount = tickets.reduce((sum, ticket) => sum + ticket.amountCents!, 0n);
    if (grams > 0n) {
      parts.push(`${formatScaled(grams, 6, 0)} t`);
      parts.push(`precio promedio ${formatMoney(divideRounded(amount * 1_000_000n, grams), tickets[0].currency)}/t`);
    }
  }
  return parts.join(", ");
}

/** Totales por moneda, sin mezclarlas. */
export function totalsByCurrency(obligations: Obligation[]) {
  const totals = { BOB: { amount: 0n, paid: 0n, balance: 0n }, USD: { amount: 0n, paid: 0n, balance: 0n } };
  for (const obligation of obligations) {
    const total = totals[obligation.currency];
    total.amount += obligation.amountCents;
    total.paid += obligation.paidCents;
    total.balance += obligation.balanceCents;
  }
  return totals;
}

export type SupplierAccount = {
  totals: ReturnType<typeof totalsByCurrency>;
  obligations: Obligation[];
  openCount: number;
  paidCount: number;
  payments: Payment[];
};

/** Cuenta de un proveedor: sus boletas aprobadas con importe, lo pagado y el saldo por moneda, y sus pagos del más reciente al más antiguo. */
export function supplierAccount(supplierId: string, tickets: PayableTicket[], payments: Payment[]): SupplierAccount {
  const own = tickets.filter((ticket) => ticket.supplierId === supplierId && ticket.approved);
  const obligations = own.map((ticket) => obligationFor(ticket, payments)).filter((item): item is Obligation => item !== null);
  const ids = new Set(own.map((ticket) => ticket.id));
  return {
    totals: totalsByCurrency(obligations),
    obligations,
    openCount: obligations.filter((item) => item.status !== "paid").length,
    paidCount: obligations.filter((item) => item.status === "paid").length,
    payments: payments
      .filter((payment) => payment.allocations.some((allocation) => ids.has(allocation.ticketId)))
      .sort((a, b) => b.paidOn.localeCompare(a.paidOn) || b.recordedAt.localeCompare(a.recordedAt)),
  };
}

export type ReversalValidation = { ok: true } | { ok: false; errors: Partial<Record<keyof ReversalInput | "form", string>> };

/** Valida la reversión total de un pago (provisional, D04): fecha entre el pago y hoy, y motivo. */
export function validateReversal(input: ReversalInput, payment: Pick<Payment, "paidOn" | "reversal">, today: string): ReversalValidation {
  if (isReversed(payment)) return { ok: false, errors: { form: "El pago ya está revertido." } };
  const errors: Partial<Record<keyof ReversalInput, string>> = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.reversedOn)) errors.reversedOn = "Indica la fecha de la reversión.";
  else if (input.reversedOn < payment.paidOn) errors.reversedOn = "No puede ser anterior a la fecha del pago.";
  else if (input.reversedOn > today) errors.reversedOn = "La fecha no puede ser posterior a hoy.";
  if (input.reason.trim().length < 5) errors.reason = "Explica el motivo de la reversión.";
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true };
}

/** Ajuste vigente de una boleta: el más reciente cuyo pago no fue revertido. */
export function effectiveAdjustment(ticketId: string, adjustments: LoadAdjustment[], payments: Array<Pick<Payment, "id" | "reversal">>): LoadAdjustment | undefined {
  const reversed = new Set(payments.filter((payment) => payment.reversal).map((payment) => payment.id));
  return adjustments
    .filter((adjustment) => adjustment.ticketId === ticketId && !reversed.has(adjustment.paymentId))
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0];
}

/** Gramos de una cantidad con 3 decimales en su unidad. */
function toGrams(quantity: bigint, unit: PayableTicket["unit"]): bigint {
  return unit === "t" ? quantity * 1000n : quantity;
}

/** Precio por unidad vigente: el de la boleta o, si se cerró, el final más el bono. */
export function effectivePrice(ticket: Pick<PayableTicket, "unitPriceCents" | "closing">): bigint | null {
  return ticket.closing ? ticket.closing.finalPriceCents + ticket.closing.bonusCents : ticket.unitPriceCents;
}

/** Recalcula carga e importe con el precio vigente y la carga ajustada, si las hay. */
function recompute(ticket: PayableTicket): PayableTicket {
  const price = effectivePrice(ticket);
  const quantity = ticket.adjustment?.quantity ?? ticket.baseQuantity;
  if (price === null || quantity === null || (!ticket.adjustment && !ticket.closing)) return ticket;
  return { ...ticket, loadGrams: toGrams(quantity, ticket.unit), amountCents: productToCents(quantity, 3, price, 2) };
}

/** La boleta con un ajuste del líquido pagable aplicado. */
export function applyAdjustment(ticket: PayableTicket, adjustment: LoadAdjustment | undefined): PayableTicket {
  if (!adjustment || ticket.unitPriceCents === null) return ticket;
  return recompute({ ...ticket, adjustment });
}

/** La boleta con su cierre de precio aplicado. */
export function applyClosing(ticket: PayableTicket, closing: PriceClosing | undefined): PayableTicket {
  if (!closing) return ticket;
  return recompute({ ...ticket, closing });
}

/** Cierre vigente de una boleta: el más reciente. */
export function effectiveClosing(ticketId: string, closings: PriceClosing[]): PriceClosing | undefined {
  return closings.filter((closing) => closing.ticketId === ticketId).sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0];
}

/** Importe estimado: precio abierto todavía sin cerrar. */
export function isEstimated(ticket: Pick<PayableTicket, "priceOpen" | "closing">): boolean {
  return ticket.priceOpen && !ticket.closing;
}

/** Referencia del anticipo (40–60 % del importe estimado), solo informativa. */
export function advanceReference(ticket: Pick<PayableTicket, "amountCents">): { min: bigint; max: bigint } | null {
  if (ticket.amountCents === null) return null;
  return { min: divideRounded(ticket.amountCents * 40n, 100n), max: divideRounded(ticket.amountCents * 60n, 100n) };
}

export type ClosingValidation =
  | { ok: true; finalPriceCents: bigint; bonusCents: bigint; amountCents: bigint }
  | { ok: false; errors: Partial<Record<keyof ClosingInput | "form", string>> };

/** Valida el cierre de precio de una boleta con precio abierto (provisional, D04). `paidCents` es lo ya pagado. */
export function validateClosing(input: ClosingInput, ticket: PayableTicket, paidCents: bigint, today: string): ClosingValidation {
  if (!ticket.approved) return { ok: false, errors: { form: "Solo se cierra el precio de boletas aprobadas." } };
  if (!ticket.priceOpen) return { ok: false, errors: { form: "La boleta tiene precio cerrado desde su registro." } };
  const quantity = ticket.adjustment?.quantity ?? ticket.baseQuantity;
  if (quantity === null) return { ok: false, errors: { form: "La boleta no tiene carga para calcular el importe." } };

  const errors: Partial<Record<keyof ClosingInput | "form", string>> = {};
  const finalPriceCents = parseScaled(input.finalPrice, 2);
  if (input.finalPrice.trim() === "") errors.finalPrice = "Indica el precio final.";
  else if (finalPriceCents === null) errors.finalPrice = "Número no válido (hasta 2 decimales).";
  else if (finalPriceCents === 0n) errors.finalPrice = "Debe ser mayor que cero.";
  const bonusCents = input.bonus.trim() === "" ? 0n : parseScaled(input.bonus, 2);
  if (bonusCents === null) errors.bonus = "Número no válido (hasta 2 decimales).";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.closedOn)) errors.closedOn = "Indica la fecha del cierre.";
  else if (input.closedOn > today) errors.closedOn = "La fecha no puede ser posterior a hoy.";

  if (Object.keys(errors).length > 0 || finalPriceCents === null || bonusCents === null) return { ok: false, errors };
  const amountCents = productToCents(quantity, 3, finalPriceCents + bonusCents, 2);
  if (amountCents < paidCents) {
    return { ok: false, errors: { finalPrice: `Con ese precio el importe (${formatMoney(amountCents, ticket.currency)}) queda por debajo de lo pagado (${formatMoney(paidCents, ticket.currency)}).` } };
  }
  return { ok: true, finalPriceCents, bonusCents, amountCents };
}

export type AdjustmentValidation = { ok: true; quantity: bigint } | { ok: false; errors: Partial<Record<keyof AdjustmentInput, string>> };

/** Valida un ajuste del líquido pagable: entre la carga registrada y el neto, distinto de lo vigente y con motivo. */
export function validateAdjustment(input: AdjustmentInput, ticket: PayableTicket): AdjustmentValidation {
  const errors: Partial<Record<keyof AdjustmentInput, string>> = {};
  const { baseQuantity, netQuantity, unit } = ticket;
  const quantity = parseScaled(input.quantity, 3);
  const show = (value: bigint) => `${formatScaled(value, 3, 0)} ${unit}`;
  if (baseQuantity === null || netQuantity === null || ticket.unitPriceCents === null) {
    return { ok: false, errors: { quantity: "La boleta no tiene carga, neto o precio para recalcular." } };
  }
  if (quantity === null) errors.quantity = "Número no válido (hasta 3 decimales).";
  else if (quantity < baseQuantity) errors.quantity = `No puede ser menor a la carga registrada (${show(baseQuantity)}).`;
  else if (quantity > netQuantity) errors.quantity = `No puede superar el peso neto (${show(netQuantity)}).`;
  else if (quantity === (ticket.adjustment?.quantity ?? baseQuantity)) errors.quantity = "Es el mismo líquido pagable que ya tiene.";
  if (input.reason.trim().length < 5) errors.reason = "Explica el motivo del ajuste.";
  return Object.keys(errors).length > 0 || quantity === null ? { ok: false, errors } : { ok: true, quantity };
}
