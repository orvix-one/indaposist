"use client";

/* Pagos en memoria mientras no hay persistencia. Se reinician al recargar, igual que las boletas. */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { currentUser } from "@/modules/access";
import { businessUnitIdFor, useCatalogs, type Issuer } from "@/modules/catalogs";
import { ticketAmountCents, ticketLoadGrams, useTickets, type Ticket } from "@/modules/intake";
import {
  applyAdjustment,
  applyClosing,
  effectiveAdjustment,
  effectiveClosing,
  validateClosing,
  type ClosingValidation,
  obligationFor,
  validateAdjustment,
  validateBatchPayment,
  validateReversal,
  type BatchValidation,
  type ReversalValidation,
} from "../domain/payments";
import { todayInLaPaz } from "@/shared/dates";
import { restoredSlice, saveSlice } from "@/shared/persistence";
import { divideRounded, parseScaled } from "@/shared/money";
import type { AdjustmentInput, ClosingInput, LoadAdjustment, Obligation, PayableTicket, Payment, PaymentInput, PriceClosing, ReversalInput } from "../domain/types";
import { seedPayments } from "../mock/seed";

export type PayableRow = { ticket: Ticket; payable: PayableTicket; obligation: Obligation | null };

export type AdjustmentErrors = Record<string, Partial<Record<keyof AdjustmentInput, string>>>;

export type RegisterResult =
  | { ok: true; payment: Payment }
  | (Extract<BatchValidation, { ok: false }> & { adjustmentErrors?: AdjustmentErrors });

type PaymentsContextValue = {
  payments: Payment[];
  rows: PayableRow[];
  /** Ajustes del líquido pagable hechos al pagar (IND-03.07). */
  adjustments: LoadAdjustment[];
  /**
   * Registra un comprobante para una o varias boletas. Sin `manual`, reparte de la más antigua a la más nueva.
   * `adjust` ajusta el líquido pagable de algunas boletas en el mismo acto (IND-03.07).
   */
  registerPayment: (ticketIds: string[], input: PaymentInput, manual?: Record<string, string>, adjust?: Record<string, AdjustmentInput>) => RegisterResult;
  closings: PriceClosing[];
  /** Cierra (o corrige el cierre de) el precio de una boleta con precio abierto (IND-03.06). */
  closePrice: (ticketId: string, input: ClosingInput) => ClosingValidation;
  /** Revierte un pago completo: queda en el historial pero deja de contar en lo pagado. */
  reversePayment: (paymentId: string, input: ReversalInput) => ReversalValidation;
};

const PaymentsContext = createContext<PaymentsContextValue | null>(null);

/** La boleta vista desde compras, sin ajustes. */
export function toPayable(ticket: Ticket, issuers: Issuer[]): PayableTicket {
  const unit = ticket.fields.quantityUnit;
  const netKg = parseScaled(ticket.fields.netKg, 3);
  const amountCents = ticketAmountCents(ticket.fields);
  return {
    id: ticket.id,
    supplierId: ticket.fields.supplierId,
    unitId: businessUnitIdFor(ticket.fields.issuerId, issuers),
    arrivalDate: ticket.fields.officeArrivalDate,
    label: ticket.fields.scaleTicket || ticket.code,
    loadGrams: ticketLoadGrams(ticket.fields),
    approved: ticket.status === "approved",
    currency: ticket.fields.currency,
    amountCents,
    unit,
    baseQuantity: parseScaled(ticket.fields.quantity, 3),
    netQuantity: netKg === null ? null : unit === "kg" ? netKg : divideRounded(netKg, 1000n),
    unitPriceCents: parseScaled(ticket.fields.price, 2),
    baseAmountCents: amountCents,
    priceOpen: ticket.fields.modality === "open",
  };
}

/** La boleta con su cierre de precio y su ajuste vigentes aplicados. */
function payableWithTerms(ticket: Ticket, issuers: Issuer[], closings: PriceClosing[], adjustments: LoadAdjustment[], payments: Payment[]): PayableTicket {
  const closed = applyClosing(toPayable(ticket, issuers), effectiveClosing(ticket.id, closings));
  return applyAdjustment(closed, effectiveAdjustment(ticket.id, adjustments, payments));
}

export function PaymentsProvider({ children }: { children: ReactNode }) {
  const tickets = useTickets();
  const { issuers } = useCatalogs();
  // En la etapa de prueba arranca con lo guardado en este navegador, si hay.
  const [saved] = useState(() => restoredSlice<{ payments: Payment[]; adjustments: LoadAdjustment[]; closings: PriceClosing[] }>("purchasing"));
  const [payments, setPayments] = useState<Payment[]>(() => saved?.payments ?? seedPayments(tickets));
  const [adjustments, setAdjustments] = useState<LoadAdjustment[]>(() => saved?.adjustments ?? []);
  const [closings, setClosings] = useState<PriceClosing[]>(() => saved?.closings ?? []);
  const closingsRef = useRef(closings);
  const paymentsRef = useRef(payments);
  const adjustmentsRef = useRef(adjustments);
  const ticketsRef = useRef(tickets);
  const issuersRef = useRef(issuers);

  useEffect(() => {
    paymentsRef.current = payments;
  }, [payments]);

  useEffect(() => {
    saveSlice("purchasing", { payments, adjustments, closings });
  }, [payments, adjustments, closings]);

  useEffect(() => {
    ticketsRef.current = tickets;
  }, [tickets]);

  useEffect(() => {
    adjustmentsRef.current = adjustments;
  }, [adjustments]);

  useEffect(() => {
    closingsRef.current = closings;
  }, [closings]);

  useEffect(() => {
    issuersRef.current = issuers;
  }, [issuers]);

  const rows = useMemo(
    () =>
      tickets.map((ticket) => {
        const payable = payableWithTerms(ticket, issuers, closings, adjustments, payments);
        return { ticket, payable, obligation: obligationFor(payable, payments) };
      }),
    [tickets, issuers, closings, adjustments, payments],
  );

  const registerPayment = useCallback((ticketIds: string[], input: PaymentInput, manual?: Record<string, string>, adjust?: Record<string, AdjustmentInput>): RegisterResult => {
    if (!currentUser.canRegisterPayments) return { ok: false, errors: { form: "No tienes permiso para registrar pagos." }, allocationErrors: {} };
    const selected = ticketIds.map((id) => ticketsRef.current.find((ticket) => ticket.id === id));
    if (selected.some((ticket) => !ticket)) return { ok: false, errors: { form: "Alguna boleta ya no existe." }, allocationErrors: {} };
    // Se valida contra los pagos vigentes al confirmar, no contra los que había al abrir el formulario.
    const paymentId = `pay-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const adjustmentErrors: AdjustmentErrors = {};
    const newAdjustments: LoadAdjustment[] = [];
    const entries = (selected as Ticket[]).map((ticket) => {
      let payable = payableWithTerms(ticket, issuersRef.current, closingsRef.current, adjustmentsRef.current, paymentsRef.current);
      const draft = adjust?.[ticket.id];
      if (draft) {
        const check = validateAdjustment(draft, payable);
        if (!check.ok) adjustmentErrors[ticket.id] = check.errors;
        else {
          const adjustment: LoadAdjustment = {
            id: `aj-${crypto.randomUUID().slice(0, 8)}`,
            ticketId: ticket.id,
            paymentId,
            quantity: check.quantity,
            previousQuantity: payable.adjustment?.quantity ?? payable.baseQuantity!,
            reason: draft.reason.trim(),
            adjustedBy: currentUser.name,
            recordedAt: now,
          };
          newAdjustments.push(adjustment);
          payable = applyAdjustment(payable, adjustment);
        }
      }
      return { ticket: payable, obligation: obligationFor(payable, paymentsRef.current) };
    });
    if (Object.keys(adjustmentErrors).length > 0) {
      return { ok: false, errors: { form: "Revisa el ajuste del líquido pagable." }, allocationErrors: {}, adjustmentErrors };
    }
    const result = validateBatchPayment(input, entries, todayInLaPaz(), manual);
    if (!result.ok) return result;
    if (!input.receipt || !input.method) return { ok: false, errors: { form: "Faltan datos." }, allocationErrors: {} };
    const payment: Payment = {
      id: paymentId,
      kind: input.kind,
      paidOn: input.paidOn,
      amountCents: result.amountCents,
      currency: input.currency,
      rate: result.rate,
      ticketCurrency: entries[0].ticket.currency,
      appliedCents: result.appliedCents,
      allocations: result.allocations,
      gloss: input.gloss.trim(),
      method: input.method,
      bank: input.bank.trim(),
      account: input.account.trim(),
      responsible: input.responsible.trim(),
      receipt: input.receipt,
      notes: input.notes.trim(),
      recordedBy: currentUser.name,
      recordedAt: now,
    };
    if (newAdjustments.length > 0) {
      adjustmentsRef.current = [...adjustmentsRef.current, ...newAdjustments];
      setAdjustments(adjustmentsRef.current);
    }
    paymentsRef.current = [...paymentsRef.current, payment];
    setPayments(paymentsRef.current);
    return { ok: true, payment };
  }, []);

  const reversePayment = useCallback((paymentId: string, input: ReversalInput): ReversalValidation => {
    if (!currentUser.canReversePayments) return { ok: false, errors: { form: "No tienes permiso para revertir pagos." } };
    const payment = paymentsRef.current.find((item) => item.id === paymentId);
    if (!payment) return { ok: false, errors: { form: "El pago ya no existe." } };
    const result = validateReversal(input, payment, todayInLaPaz());
    if (!result.ok) return result;
    const reversed: Payment = {
      ...payment,
      reversal: { reversedOn: input.reversedOn, reason: input.reason.trim(), reversedBy: currentUser.name, recordedAt: new Date().toISOString() },
    };
    paymentsRef.current = paymentsRef.current.map((item) => (item.id === paymentId ? reversed : item));
    setPayments(paymentsRef.current);
    return result;
  }, []);

  const closePrice = useCallback((ticketId: string, input: ClosingInput): ClosingValidation => {
    if (!currentUser.canRegisterPayments) return { ok: false, errors: { form: "No tienes permiso para cerrar precios." } };
    const ticket = ticketsRef.current.find((item) => item.id === ticketId);
    if (!ticket) return { ok: false, errors: { form: "Boleta no encontrada." } };
    const payable = payableWithTerms(ticket, issuersRef.current, closingsRef.current, adjustmentsRef.current, paymentsRef.current);
    const paid = obligationFor(payable, paymentsRef.current)?.paidCents ?? 0n;
    const result = validateClosing(input, payable, paid, todayInLaPaz());
    if (!result.ok) return result;
    const closing: PriceClosing = {
      id: `cierre-${crypto.randomUUID().slice(0, 8)}`,
      ticketId,
      finalPriceCents: result.finalPriceCents,
      bonusCents: result.bonusCents,
      previousPriceCents: payable.closing ? payable.closing.finalPriceCents + payable.closing.bonusCents : (payable.unitPriceCents ?? 0n),
      closedOn: input.closedOn,
      notes: input.notes.trim(),
      closedBy: currentUser.name,
      recordedAt: new Date().toISOString(),
    };
    closingsRef.current = [...closingsRef.current, closing];
    setClosings(closingsRef.current);
    return result;
  }, []);

  const value = useMemo(
    () => ({ payments, adjustments, closings, rows, registerPayment, closePrice, reversePayment }),
    [payments, adjustments, closings, rows, registerPayment, closePrice, reversePayment],
  );
  return <PaymentsContext.Provider value={value}>{children}</PaymentsContext.Provider>;
}

export function usePayments(): PaymentsContextValue {
  const context = useContext(PaymentsContext);
  if (!context) throw new Error("usePayments requiere PaymentsProvider.");
  return context;
}
