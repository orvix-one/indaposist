import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { exportCell, formatValue, inRange, reportFileName, reportSheet, sumByCurrency, type Column } from "./report.ts";

type Row = { code: string; currency: "BOB" | "USD"; amount: bigint | null; kg: bigint };
const rows: Row[] = [
  { code: "BL-1", currency: "BOB", amount: 1_234_567n, kg: 27_256_000n },
  { code: "BL-2", currency: "USD", amount: 831_313n, kg: 500n },
  { code: "BL-3", currency: "BOB", amount: null, kg: 0n },
];
const columns: Column<Row>[] = [
  { key: "code", label: "Boleta", kind: "text", value: (row) => row.code },
  { key: "amount", label: "Importe", kind: "money", value: (row) => row.amount },
  { key: "kg", label: "Líquido (kg)", kind: "weight", width: 12, value: (row) => row.kg },
];

describe("valores", () => {
  it("formatea en pantalla como en Bolivia", () => {
    assert.equal(formatValue("money", 1_234_567n), "12.345,67");
    assert.equal(formatValue("weight", 27_256_000n), "27.256");
    assert.equal(formatValue("weight", 500n), "0,5");
    assert.equal(formatValue("rate", 69_600n), "6,9600");
    assert.equal(formatValue("money", null), "—");
    assert.match(formatValue("date", "2026-11-05"), /^05 nov\.? 2026$/);
    assert.equal(exportCell("date", "2026-11-05"), "2026-11-05");
  });

  it("exporta números como números con su formato", () => {
    assert.deepEqual(exportCell("money", 1_234_567n), { value: 12345.67, format: "money" });
    assert.deepEqual(exportCell("weight", 27_256_000n), { value: 27256, format: "decimal3" });
    assert.deepEqual(exportCell("rate", 69_600n), { value: 6.96, format: "rate" });
    assert.deepEqual(exportCell("count", 3), { value: 3, format: "integer" });
    assert.equal(exportCell("text", "x"), "x");
    assert.equal(exportCell("money", null), null);
  });
});

describe("filtros y totales", () => {
  it("filtra por rango de fechas inclusivo", () => {
    assert.ok(inRange("2026-11-05T08:00", "2026-11-05", "2026-11-05"));
    assert.equal(inRange("2026-11-04", "2026-11-05", ""), false);
    assert.equal(inRange("", "2026-11-05", ""), false);
    assert.ok(inRange("", "", ""));
  });

  it("suma por moneda sin mezclarlas", () => {
    assert.deepEqual(sumByCurrency(rows, (row) => row.currency, (row) => row.amount), { BOB: 1_234_567n, USD: 831_313n });
  });
});

describe("hoja", () => {
  it("lleva título, filtros, encabezados, filas y totales", () => {
    const sheet = reportSheet({ title: "Compras", filters: ["Campaña: Invierno 2026"], generatedAt: "30/11/2026", columns, rows, totals: [{ label: "Saldo", currency: "BOB", cents: 100n }] });
    assert.deepEqual(sheet.rows[0], [{ text: "Compras", bold: true }]);
    assert.deepEqual(sheet.rows[1], ["Campaña: Invierno 2026"]);
    assert.deepEqual(sheet.rows[4], [{ text: "Boleta", bold: true }, { text: "Importe", bold: true }, { text: "Líquido (kg)", bold: true }]);
    assert.deepEqual(sheet.rows[5], ["BL-1", { value: 12345.67, format: "money" }, { value: 27256, format: "decimal3" }]);
    assert.deepEqual(sheet.rows.at(-1), [{ text: "Saldo", bold: true }, "BOB", { value: 1, format: "money" }]);
    assert.deepEqual(sheet.widths, [18, 14, 12]);
  });

  it("nombra el archivo sin acentos y con el período", () => {
    assert.equal(reportFileName("Compras y saldos", "2026-11-01", "2026-11-30"), "compras-y-saldos-2026-11-01-al-2026-11-30.xlsx");
    assert.equal(reportFileName("Pagos", "", ""), "pagos.xlsx");
    assert.equal(reportFileName("Cobros", "2026-11-01", ""), "cobros-2026-11-01-al-hoy.xlsx");
  });
});
