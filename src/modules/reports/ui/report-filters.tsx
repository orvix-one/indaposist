"use client";

/* Filtros comunes de los reportes. */

import type { Currency } from "@/shared/money";
import { Input, Select } from "@/shared/ui";
import styles from "./reports.module.css";

export function CustomerSelect({ value, onChange, customers }: { value: string; onChange: (value: string) => void; customers: Array<{ id: string; name: string }> }) {
  return (
    <Select controlSize="sm" className={styles.filterSelect} aria-label="Cliente" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">Todos los clientes</option>
      {[...customers]
        .sort((a, b) => a.name.localeCompare(b.name, "es"))
        .map((row) => (
          <option key={row.id} value={row.id}>
            {row.name}
          </option>
        ))}
    </Select>
  );
}

export function CurrencySelect({ value, onChange }: { value: Currency | ""; onChange: (value: Currency | "") => void }) {
  return (
    <Select controlSize="sm" className={styles.filterSelect} aria-label="Moneda" value={value} onChange={(event) => onChange(event.target.value as Currency | "")}>
      <option value="">Todas las monedas</option>
      <option value="BOB">Bolivianos</option>
      <option value="USD">Dólares</option>
    </Select>
  );
}

export function DateRange({ from, to, onFrom, onTo }: { from: string; to: string; onFrom: (value: string) => void; onTo: (value: string) => void }) {
  return (
    <span className={styles.dateRange}>
      <Input controlSize="sm" type="date" className={styles.dateInput} aria-label="Desde" value={from} onChange={(event) => onFrom(event.target.value)} />a
      <Input controlSize="sm" type="date" className={styles.dateInput} aria-label="Hasta" value={to} onChange={(event) => onTo(event.target.value)} />
    </span>
  );
}
