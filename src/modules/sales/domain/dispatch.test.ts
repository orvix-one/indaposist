import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { balancesByCurrency, dispatchTotals, lineAmountCents, receivableFor, validateDispatch, type Dispatch, type DispatchInput, type DispatchLine } from "./dispatch.ts";

const line = (id: string, quantity: string, price: string, unit: "t" | "kg" = "t"): DispatchLine => ({ id, productId: "soy", quantity, unit, price });
const complete = (values: Partial<DispatchInput> = {}): DispatchInput => ({
  customerId: "c1",
  dispatchedOn: "2026-11-20",
  documentNumber: "REM-0001",
  destination: "Planta Warnes",
  currency: "BOB",
  lines: [line("l1", "2", "2.500")],
  document: null,
  notes: "",
  ...values,
});
const at = "2026-11-20T12:00:00.000Z";
const dispatch = (id: string, values: Partial<Dispatch> = {}): Dispatch => ({ ...complete(), id, status: "confirmed", createdAt: at, updatedAt: at, ...values });
const context = { existing: [] as Dispatch[], today: "2026-11-30", customerIds: ["c1", "c2"] };

describe("importes", () => {
  it("calcula cantidad × precio por línea y suma el despacho", () => {
    assert.equal(lineAmountCents(line("l", "4,8", "2.500")), 1_200_000n);
    assert.equal(lineAmountCents(line("l", "1.250,5", "0,35", "kg")), 43_768n);
    assert.equal(lineAmountCents(line("l", "", "1")), null);
    const totals = dispatchTotals([line("a", "2", "2.500"), line("b", "500", "2,5", "kg")]);
    assert.deepEqual(totals, { amountCents: 500_000n + 125_000n, grams: 2_500_000n, complete: true });
    assert.equal(dispatchTotals([line("a", "2", "")]).complete, false);
  });
});

describe("validateDispatch", () => {
  it("acepta un despacho completo para confirmar", () => {
    assert.deepEqual(validateDispatch(complete(), "confirm", context), { ok: true });
  });

  it("un borrador solo exige el cliente", () => {
    const draft = complete({ dispatchedOn: "", documentNumber: "", destination: "", lines: [line("l1", "", "")] });
    assert.deepEqual(validateDispatch(draft, "draft", context), { ok: true });
    const result = validateDispatch(draft, "confirm", context);
    assert.ok(!result.ok);
    assert.deepEqual(Object.keys(result.errors).sort(), ["destination", "dispatchedOn", "documentNumber", "lines.l1.price", "lines.l1.quantity"]);
    const noCustomer = validateDispatch({ ...draft, customerId: "" }, "draft", context);
    assert.ok(!noCustomer.ok && noCustomer.errors.customerId);
  });

  it("rechaza fecha futura, valores inválidos y despacho sin líneas", () => {
    const result = validateDispatch(complete({ dispatchedOn: "2026-12-01", lines: [line("l1", "0", "1,234")] }), "draft", context);
    assert.ok(!result.ok);
    assert.deepEqual(Object.keys(result.errors).sort(), ["dispatchedOn", "lines.l1.price", "lines.l1.quantity"]);
    const empty = validateDispatch(complete({ lines: [] }), "confirm", context);
    assert.ok(!empty.ok && empty.errors.lines);
  });

  it("no repite el número de documento, salvo el propio", () => {
    const existing = [dispatch("d1", { documentNumber: "rem 0001" })];
    const result = validateDispatch(complete(), "confirm", { ...context, existing });
    assert.ok(!result.ok && result.errors.documentNumber);
    assert.deepEqual(validateDispatch(complete(), "confirm", { ...context, existing, selfId: "d1" }), { ok: true });
  });
});

describe("cuenta por cobrar", () => {
  it("nace solo al confirmar, por el total del despacho", () => {
    assert.equal(receivableFor(dispatch("d1", { status: "draft" })), null);
    const receivable = receivableFor(dispatch("d1"));
    assert.equal(receivable?.amountCents, 500_000n);
    assert.equal(receivable?.balanceCents, 500_000n);
    assert.equal(receivable?.status, "pending");
    assert.equal(receivableFor(dispatch("d1"), 200_000n)?.status, "partial");
    assert.equal(receivableFor(dispatch("d1"), 500_000n)?.status, "collected");
  });

  it("suma saldos por moneda sin mezclarlas", () => {
    const receivables = [dispatch("a"), dispatch("b", { currency: "USD", lines: [line("x", "10", "340")] }), dispatch("c")].map((row) => receivableFor(row)!);
    assert.deepEqual(balancesByCurrency(receivables), { BOB: 1_000_000n, USD: 340_000n });
  });
});
