"use client";

/* Ventas en memoria mientras no hay persistencia. Se reinician al recargar, igual que las boletas y los pagos. */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { currentUser } from "@/modules/access";
import { todayInLaPaz } from "@/shared/dates";
import { restoredSlice, saveSlice } from "@/shared/persistence";
import { cleanCustomer, validateCustomer, type Customer, type CustomerErrors, type CustomerInput } from "../domain/customer";
import {
  collectedByDispatch,
  samePreview,
  validateAnnulment,
  validateCollection,
  type Annulment,
  type AnnulmentInput,
  type AnnulmentValidation,
  type Application,
  type Collection,
  type CollectionErrors,
  type CollectionInput,
} from "../domain/collection";
import { receivableFor, validateDispatch, type Dispatch, type DispatchErrors, type DispatchInput, type Receivable } from "../domain/dispatch";
import { seedCollections } from "../mock/collection-seed";
import { seedCustomers } from "../mock/customer-seed";
import { seedDispatches } from "../mock/dispatch-seed";

export type CustomerSaveResult = { ok: true; row: Customer } | { ok: false; errors: CustomerErrors };
export type DispatchSaveResult = { ok: true; row: Dispatch } | { ok: false; errors: DispatchErrors };
/** `stale` trae la distribución vigente cuando la vista previa mostrada quedó desactualizada. */
export type CollectionResult = { ok: true; collection: Collection } | { ok: false; errors: CollectionErrors; stale?: Application[] };

type SalesContextValue = {
  customers: Customer[];
  saveCustomer: (input: CustomerInput, id?: string) => CustomerSaveResult;
  removeCustomer: (id: string) => boolean;
  /** Motivo por el que un cliente no puede eliminarse, o null. */
  customerUsage: (id: string) => string | null;
  dispatches: Dispatch[];
  /** Cuentas por cobrar de los despachos confirmados. */
  receivables: Receivable[];
  /** Guarda un borrador. Un despacho confirmado ya no se edita. */
  saveDispatch: (input: DispatchInput, id?: string) => DispatchSaveResult;
  /** Guarda y confirma: genera la cuenta por cobrar. Confirmar dos veces conserva una sola. */
  confirmDispatch: (input: DispatchInput, id?: string) => DispatchSaveResult;
  removeDispatch: (id: string) => boolean;
  /** Errores que impedirían confirmar el despacho, sin guardar nada; null si se puede confirmar. */
  checkDispatch: (input: DispatchInput, id?: string) => DispatchErrors | null;
  collections: Collection[];
  /**
   * Registra un cobro y lo aplica FIFO con los saldos vigentes. `shown` es la distribución que vio el usuario:
   * si ya no coincide, no registra nada y devuelve la nueva para revisión.
   */
  registerCollection: (input: CollectionInput, shown: Application[]) => CollectionResult;
  /** Anula un cobro: queda en el historial y sus aplicaciones dejan de contar. */
  annulCollection: (id: string, input: AnnulmentInput) => AnnulmentValidation;
};

const SalesContext = createContext<SalesContextValue | null>(null);

function cleanDispatch(input: DispatchInput): DispatchInput {
  const tidy = (value: string) => value.trim().replace(/\s+/g, " ");
  return {
    ...input,
    documentNumber: tidy(input.documentNumber),
    destination: tidy(input.destination),
    notes: input.notes.trim(),
    lines: input.lines.map((line) => ({ ...line, quantity: line.quantity.trim(), price: line.price.trim() })),
  };
}

function receivablesOf(dispatches: Dispatch[], collections: Collection[]): Receivable[] {
  const collected = collectedByDispatch(collections);
  return dispatches.map((row) => receivableFor(row, collected.get(row.id) ?? 0n)).filter((row): row is Receivable => row !== null);
}

export function SalesProvider({ children }: { children: ReactNode }) {
  // En la etapa de prueba arranca con lo guardado en este navegador, si hay.
  const [saved] = useState(() => restoredSlice<{ customers: Customer[]; dispatches: Dispatch[]; collections: Collection[] }>("sales"));
  const [customers, setCustomers] = useState<Customer[]>(() => saved?.customers ?? seedCustomers);
  const [dispatches, setDispatches] = useState<Dispatch[]>(() => saved?.dispatches ?? seedDispatches);
  const [collections, setCollections] = useState<Collection[]>(() => saved?.collections ?? seedCollections);
  const customersRef = useRef(customers);
  const dispatchesRef = useRef(dispatches);
  const collectionsRef = useRef(collections);

  const commitCustomers = (next: Customer[]) => {
    customersRef.current = next;
    setCustomers(next);
  };

  const commitDispatches = (next: Dispatch[]) => {
    dispatchesRef.current = next;
    setDispatches(next);
  };

  const commitCollections = (next: Collection[]) => {
    collectionsRef.current = next;
    setCollections(next);
  };

  const saveCustomer = useCallback((input: CustomerInput, id?: string): CustomerSaveResult => {
    const validation = validateCustomer(input, customersRef.current, id);
    if (!validation.ok) return validation;
    const clean = cleanCustomer(input);
    const now = new Date().toISOString();
    if (id) {
      const current = customersRef.current.find((row) => row.id === id);
      if (!current) return { ok: false, errors: { name: "El cliente ya no existe." } };
      const row = { ...current, ...clean, updatedAt: now };
      commitCustomers(customersRef.current.map((item) => (item.id === id ? row : item)));
      return { ok: true, row };
    }
    const row: Customer = { ...clean, id: `cli-${crypto.randomUUID().slice(0, 8)}`, createdAt: now, updatedAt: now };
    commitCustomers([...customersRef.current, row]);
    return { ok: true, row };
  }, []);

  const customerUsage = useCallback((id: string): string | null => {
    const count = dispatchesRef.current.filter((row) => row.customerId === id).length;
    return count > 0 ? `Tiene ${count} despacho${count === 1 ? "" : "s"}.` : null;
  }, []);

  const removeCustomer = useCallback(
    (id: string) => {
      if (customerUsage(id)) return false;
      commitCustomers(customersRef.current.filter((row) => row.id !== id));
      return true;
    },
    [customerUsage],
  );

  const persist = useCallback((input: DispatchInput, id: string | undefined, mode: "draft" | "confirm"): DispatchSaveResult => {
    const current = id ? dispatchesRef.current.find((row) => row.id === id) : undefined;
    if (id && !current) return { ok: false, errors: { form: "El despacho ya no existe." } };
    // Confirmar de nuevo no crea otra cuenta por cobrar: devuelve el despacho ya confirmado.
    if (current?.status === "confirmed") {
      return mode === "confirm" ? { ok: true, row: current } : { ok: false, errors: { form: "Un despacho confirmado no se edita." } };
    }
    if (mode === "confirm" && !currentUser.canConfirmDispatches) return { ok: false, errors: { form: "No tienes permiso para confirmar despachos." } };
    const validation = validateDispatch(input, mode, {
      existing: dispatchesRef.current,
      selfId: id,
      today: todayInLaPaz(),
      customerIds: customersRef.current.map((row) => row.id),
    });
    if (!validation.ok) return validation;
    const now = new Date().toISOString();
    const clean = cleanDispatch(input);
    const confirmation = mode === "confirm" ? { status: "confirmed" as const, confirmedAt: now, confirmedBy: currentUser.name } : { status: "draft" as const };
    const row: Dispatch = current
      ? { ...current, ...clean, ...confirmation, updatedAt: now }
      : { ...clean, ...confirmation, id: `dsp-${crypto.randomUUID().slice(0, 8)}`, createdAt: now, updatedAt: now };
    commitDispatches(current ? dispatchesRef.current.map((item) => (item.id === row.id ? row : item)) : [...dispatchesRef.current, row]);
    return { ok: true, row };
  }, []);

  const checkDispatch = useCallback((input: DispatchInput, id?: string): DispatchErrors | null => {
    const validation = validateDispatch(input, "confirm", {
      existing: dispatchesRef.current,
      selfId: id,
      today: todayInLaPaz(),
      customerIds: customersRef.current.map((row) => row.id),
    });
    return validation.ok ? null : validation.errors;
  }, []);

  const saveDispatch = useCallback((input: DispatchInput, id?: string) => persist(input, id, "draft"), [persist]);
  const confirmDispatch = useCallback((input: DispatchInput, id?: string) => persist(input, id, "confirm"), [persist]);

  const removeDispatch = useCallback((id: string) => {
    const current = dispatchesRef.current.find((row) => row.id === id);
    if (!current || current.status !== "draft") return false;
    commitDispatches(dispatchesRef.current.filter((row) => row.id !== id));
    return true;
  }, []);

  useEffect(() => {
    saveSlice("sales", { customers, dispatches, collections });
  }, [customers, dispatches, collections]);

  const receivables = useMemo(() => receivablesOf(dispatches, collections), [dispatches, collections]);

  const registerCollection = useCallback((input: CollectionInput, shown: Application[]): CollectionResult => {
    if (!currentUser.canRegisterCollections) return { ok: false, errors: { form: "No tienes permiso para registrar cobros." } };
    // Se valida contra los saldos vigentes al confirmar, no contra los que había al abrir el formulario.
    const current = receivablesOf(dispatchesRef.current, collectionsRef.current);
    const result = validateCollection(input, current, todayInLaPaz());
    if (!result.ok) return { ok: false, errors: result.errors };
    if (!samePreview(shown, result.applications)) {
      return { ok: false, errors: { form: "Los saldos cambiaron desde la vista previa. Revisa la nueva distribución y vuelve a confirmar." }, stale: result.applications };
    }
    if (!input.method || !input.receipt) return { ok: false, errors: { form: "Faltan datos." } };
    const collection: Collection = {
      id: `cob-${crypto.randomUUID().slice(0, 8)}`,
      customerId: input.customerId,
      receivedOn: input.receivedOn,
      amountCents: result.amountCents,
      currency: input.currency,
      method: input.method,
      bank: input.bank.trim(),
      reference: input.reference.trim(),
      receipt: input.receipt,
      notes: input.notes.trim(),
      applications: result.applications,
      recordedBy: currentUser.name,
      recordedAt: new Date().toISOString(),
    };
    commitCollections([...collectionsRef.current, collection]);
    return { ok: true, collection };
  }, []);

  const annulCollection = useCallback((id: string, input: AnnulmentInput): AnnulmentValidation => {
    if (!currentUser.canAnnulCollections) return { ok: false, errors: { form: "No tienes permiso para anular cobros." } };
    const collection = collectionsRef.current.find((row) => row.id === id);
    if (!collection) return { ok: false, errors: { form: "El cobro ya no existe." } };
    const result = validateAnnulment(input, collection, todayInLaPaz());
    if (!result.ok) return result;
    const annulment: Annulment = { annulledOn: input.annulledOn, reason: input.reason.trim(), annulledBy: currentUser.name, recordedAt: new Date().toISOString() };
    commitCollections(collectionsRef.current.map((row) => (row.id === id ? { ...row, annulment } : row)));
    return result;
  }, []);

  const value = useMemo(
    () => ({ customers, saveCustomer, removeCustomer, customerUsage, dispatches, receivables, saveDispatch, confirmDispatch, removeDispatch, checkDispatch, collections, registerCollection, annulCollection }),
    [customers, saveCustomer, removeCustomer, customerUsage, dispatches, receivables, saveDispatch, confirmDispatch, removeDispatch, checkDispatch, collections, registerCollection, annulCollection],
  );
  return <SalesContext.Provider value={value}>{children}</SalesContext.Provider>;
}

export function useSales(): SalesContextValue {
  const context = useContext(SalesContext);
  if (!context) throw new Error("useSales requiere <SalesProvider>.");
  return context;
}
