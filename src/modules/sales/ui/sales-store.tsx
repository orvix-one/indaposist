"use client";

/* Ventas en memoria mientras no hay persistencia. Se reinician al recargar, igual que las boletas y los pagos. */

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { cleanCustomer, validateCustomer, type Customer, type CustomerErrors, type CustomerInput } from "../domain/customer";
import { seedCustomers } from "../mock/customer-seed";

export type CustomerSaveResult = { ok: true; row: Customer } | { ok: false; errors: CustomerErrors };

type SalesContextValue = {
  customers: Customer[];
  saveCustomer: (input: CustomerInput, id?: string) => CustomerSaveResult;
  removeCustomer: (id: string) => boolean;
  /** Motivo por el que un cliente no puede eliminarse, o null. */
  customerUsage: (id: string) => string | null;
};

const SalesContext = createContext<SalesContextValue | null>(null);

export function SalesProvider({ children }: { children: ReactNode }) {
  const [customers, setCustomers] = useState<Customer[]>(seedCustomers);
  const customersRef = useRef(customers);

  const commitCustomers = (next: Customer[]) => {
    customersRef.current = next;
    setCustomers(next);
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

  // Los despachos (IND-04.02) bloquearán la eliminación de clientes con movimientos.
  const customerUsage = useCallback((id: string): string | null => (customersRef.current.some((row) => row.id === id) ? null : "El cliente ya no existe."), []);

  const removeCustomer = useCallback(
    (id: string) => {
      if (customerUsage(id)) return false;
      commitCustomers(customersRef.current.filter((row) => row.id !== id));
      return true;
    },
    [customerUsage],
  );

  const value = useMemo(() => ({ customers, saveCustomer, removeCustomer, customerUsage }), [customers, saveCustomer, removeCustomer, customerUsage]);
  return <SalesContext.Provider value={value}>{children}</SalesContext.Provider>;
}

export function useSales(): SalesContextValue {
  const context = useContext(SalesContext);
  if (!context) throw new Error("useSales requiere <SalesProvider>.");
  return context;
}
