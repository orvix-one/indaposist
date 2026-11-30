// Ruta relativa con extensión: los tests de dominio corren con node --test, que no resuelve el alias @/.
import type { Currency } from "../../../shared/money.ts";

export type { Currency };

export const PAYMENT_METHODS = ["transfer", "qr", "check", "deposit", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Concepto del pago: un pago a cuenta del importe o un anticipo de una boleta con precio abierto (IND-03.06). */
export const PAYMENT_KINDS = ["payment", "advance"] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number];

export type Receipt = {
  name: string;
  kind: "pdf" | "image";
  url: string;
  sha256: string;
  sizeBytes: number;
  synthetic?: boolean;
};

/** Parte de un pago aplicada a una boleta, en la moneda de la boleta. */
export type Allocation = { ticketId: string; appliedCents: bigint };

/** Reversión total de un pago: el pago queda visible pero deja de contar en lo pagado. */
export type Reversal = { reversedOn: string; reason: string; reversedBy: string; recordedAt: string };

export type ReversalInput = { reversedOn: string; reason: string };

/** Pago registrado: un comprobante que cubre una o varias boletas. Importes en centavos; tipo de cambio en Bs por USD con 4 decimales. */
export type Payment = {
  id: string;
  kind: PaymentKind;
  paidOn: string;
  amountCents: bigint;
  currency: Currency;
  rate: bigint;
  /** Moneda de las boletas que cubre; todas comparten moneda. */
  ticketCurrency: Currency;
  /** Total aplicado a las boletas, convertido con `rate`. Es la suma de las asignaciones. */
  appliedCents: bigint;
  allocations: Allocation[];
  gloss: string;
  method: PaymentMethod;
  bank: string;
  account: string;
  responsible: string;
  receipt: Receipt;
  notes: string;
  recordedBy: string;
  recordedAt: string;
  /** Presente si el pago se revirtió. Los demás datos del pago no cambian. */
  reversal?: Reversal;
};

/** Lo que el formulario envía, tal como lo escribió la persona. */
export type PaymentInput = {
  kind: PaymentKind;
  paidOn: string;
  amount: string;
  currency: Currency;
  rate: string;
  method: PaymentMethod | "";
  bank: string;
  account: string;
  responsible: string;
  gloss: string;
  notes: string;
  receipt: Receipt | null;
};

export type PaymentField = Exclude<keyof PaymentInput, "notes" | "kind">;

/** Estado de pago: abierta sin pagos, abierta con pago parcial o cerrada. */
export type ObligationStatus = "pending" | "partial" | "paid";

export type Obligation = {
  ticketId: string;
  currency: Currency;
  amountCents: bigint;
  paidCents: bigint;
  balanceCents: bigint;
  status: ObligationStatus;
};

/** Boleta vista desde compras: solo lo necesario para pagarla. */
export type QuantityUnit = "t" | "kg";

/**
 * Ajuste excepcional del líquido pagable decidido al pagar (IND-03.07): quita o reduce el descuento por calidad.
 * Cantidades en la unidad de la carga de la boleta, con 3 decimales. La boleta no cambia.
 */
export type LoadAdjustment = {
  id: string;
  ticketId: string;
  paymentId: string;
  quantity: bigint;
  previousQuantity: bigint;
  reason: string;
  adjustedBy: string;
  recordedAt: string;
};

export type AdjustmentInput = { quantity: string; reason: string };

/** Cierre del precio de una boleta con precio abierto (IND-03.06). Precios por unidad de la carga, en centavos de la moneda de la boleta. */
export type PriceClosing = {
  id: string;
  ticketId: string;
  finalPriceCents: bigint;
  bonusCents: bigint;
  previousPriceCents: bigint;
  closedOn: string;
  notes: string;
  closedBy: string;
  recordedAt: string;
};

export type ClosingInput = { finalPrice: string; bonus: string; closedOn: string; notes: string };

export type PayableTicket = {
  id: string;
  supplierId: string;
  unitId: string;
  /** Llegada a oficina (AAAA-MM-DD): ordena el reparto de un pago entre varias boletas. */
  arrivalDate: string;
  /** Identificador que se nombra en la glosa: tiquete de balanza o, si falta, el código de la boleta. */
  label: string;
  /** Carga a pagar en gramos, para sumar toneladas exactas. Null si falta. */
  loadGrams: bigint | null;
  approved: boolean;
  currency: Currency;
  /** Importe vigente: el de la boleta o el recalculado por un ajuste. */
  amountCents: bigint | null;
  unit: QuantityUnit;
  /** Carga registrada en la boleta (3 decimales, en `unit`). */
  baseQuantity: bigint | null;
  /** Peso neto en `unit` (3 decimales): tope del ajuste. */
  netQuantity: bigint | null;
  unitPriceCents: bigint | null;
  /** Importe según la boleta, sin ajustes. */
  baseAmountCents: bigint | null;
  /** Ajuste vigente, si lo hay. */
  adjustment?: LoadAdjustment;
  /** Modalidad de precio abierta: el importe es estimado hasta el cierre. */
  priceOpen: boolean;
  /** Cierre de precio vigente, si lo hay. */
  closing?: PriceClosing;
};

export type PayableEntry = { ticket: PayableTicket; obligation: Obligation | null };
