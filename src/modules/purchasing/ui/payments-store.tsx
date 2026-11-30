"use client";

/* Pagos en memoria mientras no hay persistencia. Se reinician al recargar, igual que las boletas. */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { currentUser } from "@/modules/access";
import { businessUnitIdFor, useCatalogs, type Issuer } from "@/modules/catalogs";
import { ticketAmountCents, ticketLoadGrams, useTickets, type Ticket } from "@/modules/intake";
import { obligationFor, validateBatchPayment, validateReversal, type BatchValidation, type ReversalValidation } from "../domain/payments";
import type { Obligation, PayableTicket, Payment, PaymentInput, ReversalInput } from "../domain/types";
import { seedPayments } from "../mock/seed";

export type PayableRow = { ticket: Ticket; payable: PayableTicket; obligation: Obligation | null };

export type RegisterResult = { ok: true; payment: Payment } | Extract<BatchValidation, { ok: false }>;

type PaymentsContextValue = {
  payments: Payment[];
  rows: PayableRow[];
  /** Registra un comprobante para una o varias boletas. Sin `manual`, reparte de la más antigua a la más nueva. */
  registerPayment: (ticketIds: string[], input: PaymentInput, manual?: Record<string, string>) => RegisterResult;
  /** Revierte un pago completo: queda en el historial pero deja de contar en lo pagado. */
  reversePayment: (paymentId: string, input: ReversalInput) => ReversalValidation;
};

const PaymentsContext = createContext<PaymentsContextValue | null>(null);

export function todayInLaPaz(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/La_Paz" }).format(new Date());
}

export function toPayable(ticket: Ticket, issuers: Issuer[]): PayableTicket {
  return {
    id: ticket.id,
    supplierId: ticket.fields.supplierId,
    unitId: businessUnitIdFor(ticket.fields.issuerId, issuers),
    arrivalDate: ticket.fields.officeArrivalDate,
    label: ticket.fields.scaleTicket || ticket.code,
    loadGrams: ticketLoadGrams(ticket.fields),
    approved: ticket.status === "approved",
    currency: ticket.fields.currency,
    amountCents: ticketAmountCents(ticket.fields),
  };
}

export function PaymentsProvider({ children }: { children: ReactNode }) {
  const tickets = useTickets();
  const { issuers } = useCatalogs();
  const [payments, setPayments] = useState<Payment[]>(() => seedPayments(tickets));
  const paymentsRef = useRef(payments);
  const ticketsRef = useRef(tickets);
  const issuersRef = useRef(issuers);

  useEffect(() => {
    paymentsRef.current = payments;
  }, [payments]);

  useEffect(() => {
    ticketsRef.current = tickets;
  }, [tickets]);

  useEffect(() => {
    issuersRef.current = issuers;
  }, [issuers]);

  const rows = useMemo(
    () =>
      tickets.map((ticket) => {
        const payable = toPayable(ticket, issuers);
        return { ticket, payable, obligation: obligationFor(payable, payments) };
      }),
    [tickets, issuers, payments],
  );

  const registerPayment = useCallback((ticketIds: string[], input: PaymentInput, manual?: Record<string, string>): RegisterResult => {
    if (!currentUser.canRegisterPayments) return { ok: false, errors: { form: "No tienes permiso para registrar pagos." }, allocationErrors: {} };
    const selected = ticketIds.map((id) => ticketsRef.current.find((ticket) => ticket.id === id));
    if (selected.some((ticket) => !ticket)) return { ok: false, errors: { form: "Alguna boleta ya no existe." }, allocationErrors: {} };
    // Se valida contra los pagos vigentes al confirmar, no contra los que había al abrir el formulario.
    const entries = (selected as Ticket[]).map((ticket) => {
      const payable = toPayable(ticket, issuersRef.current);
      return { ticket: payable, obligation: obligationFor(payable, paymentsRef.current) };
    });
    const result = validateBatchPayment(input, entries, todayInLaPaz(), manual);
    if (!result.ok) return result;
    if (!input.receipt || !input.method) return { ok: false, errors: { form: "Faltan datos." }, allocationErrors: {} };
    const payment: Payment = {
      id: `pay-${crypto.randomUUID().slice(0, 8)}`,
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
      recordedAt: new Date().toISOString(),
    };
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

  const value = useMemo(() => ({ payments, rows, registerPayment, reversePayment }), [payments, rows, registerPayment, reversePayment]);
  return <PaymentsContext.Provider value={value}>{children}</PaymentsContext.Provider>;
}

export function usePayments(): PaymentsContextValue {
  const context = useContext(PaymentsContext);
  if (!context) throw new Error("usePayments requiere PaymentsProvider.");
  return context;
}
