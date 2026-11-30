/*
 * Definición común de un reporte (IND-06.02): las mismas columnas alimentan la tabla en pantalla y la hoja XLSX,
 * así la exportación usa los mismos filtros y definiciones que la vista.
 * Supuestos provisionales (D04): importes sumados por moneda, sin conversión; fechas en texto AAAA-MM-DD.
 */

// Rutas relativas con extensión: los tests de dominio corren con node --test, que no resuelve el alias @/.
import { formatDate } from "../../../shared/dates.ts";
import { formatScaled, type Currency } from "../../../shared/money.ts";
import type { Cell, Sheet } from "../../../shared/xlsx/index.ts";

/** money: centavos; weight: kg con 3 decimales (gramos); rate: Bs por USD con 4 decimales; count: entero; date: AAAA-MM-DD. */
export type ColumnKind = "text" | "date" | "money" | "weight" | "rate" | "count";
export type ReportValue = string | bigint | number | null;

export type Column<R> = { key: string; label: string; kind: ColumnKind; width?: number; value: (row: R) => ReportValue };

export type TotalLine = { label: string; currency: Currency; cents: bigint };

const SCALE: Record<"money" | "weight" | "rate", number> = { money: 2, weight: 3, rate: 4 };

/** Texto para la tabla en pantalla. */
export function formatValue(kind: ColumnKind, value: ReportValue): string {
  if (value === null || value === "") return "—";
  if (kind === "date") return formatDate(String(value));
  if (typeof value === "string") return value;
  if (kind === "money" || kind === "rate") return formatScaled(BigInt(value), SCALE[kind]);
  if (kind === "weight") return formatScaled(BigInt(value), SCALE.weight, 0);
  return String(value);
}

/** Celda para la hoja: números como números, con su formato; fechas como texto AAAA-MM-DD, que Excel ordena bien. */
export function exportCell(kind: ColumnKind, value: ReportValue): Cell {
  if (value === null || value === "") return null;
  if (typeof value === "string") return value;
  if (kind === "text" || kind === "date") return String(value);
  if (kind === "count") return { value: Number(value), format: "integer" };
  const number = Number(value) / 10 ** SCALE[kind];
  return { value: number, format: kind === "money" ? "money" : kind === "weight" ? "decimal3" : "rate" };
}

export function inRange(day: string, from: string, to: string): boolean {
  const date = day.slice(0, 10);
  if (from && (!date || date < from)) return false;
  if (to && (!date || date > to)) return false;
  return true;
}

/** Suma por moneda, sin mezclarlas. Los valores nulos no suman. */
export function sumByCurrency<R>(rows: R[], currency: (row: R) => Currency, cents: (row: R) => bigint | null): Record<Currency, bigint> {
  const totals: Record<Currency, bigint> = { BOB: 0n, USD: 0n };
  for (const row of rows) {
    const value = cents(row);
    if (value !== null) totals[currency(row)] += value;
  }
  return totals;
}

/** Hoja del reporte: título, filtros aplicados, encabezados, filas y totales. */
export function reportSheet<R>({
  title,
  filters,
  generatedAt,
  columns,
  rows,
  totals,
}: {
  title: string;
  filters: string[];
  generatedAt: string;
  columns: Column<R>[];
  rows: R[];
  totals: TotalLine[];
}): Sheet {
  const sheetRows: Cell[][] = [
    [{ text: title, bold: true }],
    ...filters.map((filter): Cell[] => [filter]),
    [`Generado: ${generatedAt}`],
    [],
    columns.map((column) => ({ text: column.label, bold: true })),
    ...rows.map((row) => columns.map((column) => exportCell(column.kind, column.value(row)))),
  ];
  if (totals.length > 0) {
    sheetRows.push([]);
    for (const total of totals) sheetRows.push([{ text: total.label, bold: true }, total.currency, exportCell("money", total.cents)]);
  }
  return { name: title, rows: sheetRows, widths: columns.map((column) => column.width ?? (column.kind === "text" ? 18 : 14)) };
}

/** Nombre de archivo sin acentos ni espacios: «pagos-2026-11-01-al-2026-11-30.xlsx». */
export function reportFileName(title: string, from: string, to: string): string {
  const slug = title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const range = from || to ? `-${from || "inicio"}-al-${to || "hoy"}` : "";
  return `${slug}${range}.xlsx`;
}
