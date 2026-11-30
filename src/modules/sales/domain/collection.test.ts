import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { allocateFifo, collectedByDispatch, fifoQueue, samePreview, validateAnnulment, validateCollection, type Collection, type CollectionInput } from "./collection.ts";
import type { Receivable } from "./dispatch.ts";

const receivable = (dispatchId: string, dispatchedOn: string, balance: bigint, extra: Partial<Receivable> = {}): Receivable => ({
  dispatchId,
  customerId: "c1",
  documentNumber: `REM-${dispatchId}`,
  currency: "BOB",
  dispatchedOn,
  amountCents: balance,
  collectedCents: 0n,
  balanceCents: balance,
  status: "pending",
  ...extra,
});

// Caso del relevamiento: saldos de Bs 5.000, 12.000 y 6.500 en orden de antigüedad.
const relevamiento = [receivable("d3", "2026-11-20", 650_000n), receivable("d1", "2026-11-05", 500_000n), receivable("d2", "2026-11-12", 1_200_000n)];

const receipt = { name: "comprobante.pdf", kind: "pdf" as const, url: "blob:x", sha256: "x", sizeBytes: 1 };
const input = (values: Partial<CollectionInput> = {}): CollectionInput => ({
  customerId: "c1",
  receivedOn: "2026-11-30",
  amount: "10.000",
  currency: "BOB",
  method: "transfer",
  bank: "",
  reference: "",
  receipt,
  notes: "",
  ...values,
});

describe("orden FIFO", () => {
  it("ordena por fecha del despacho y desempata por número de documento", () => {
    const sameDay = (id: string, documentNumber: string) => receivable(id, "2026-11-05", 100n, { documentNumber });
    const queue = fifoQueue([...relevamiento.filter((row) => row.dispatchId !== "d1"), sameDay("a", "REM-10"), sameDay("b", "REM-2"), sameDay("c", "REM-1")], "c1", "BOB");
    assert.deepEqual(queue.map((row) => row.dispatchId), ["c", "b", "a", "d2", "d3"]);
  });

  it("solo toma despachos con saldo del cliente y en la misma moneda", () => {
    const queue = fifoQueue(
      [...relevamiento, receivable("usd", "2026-11-01", 100n, { currency: "USD" }), receivable("otro", "2026-11-01", 100n, { customerId: "c2" }), receivable("pagado", "2026-11-01", 0n)],
      "c1",
      "BOB",
    );
    assert.deepEqual(queue.map((row) => row.dispatchId), ["d1", "d2", "d3"]);
  });
});

describe("allocateFifo", () => {
  it("reproduce el relevamiento: Bs 10.000 aplica 5.000 y 5.000 y deja 13.500 pendientes", () => {
    const queue = fifoQueue(relevamiento, "c1", "BOB");
    const applications = allocateFifo(1_000_000n, queue);
    assert.deepEqual(applications, [
      { dispatchId: "d1", appliedCents: 500_000n },
      { dispatchId: "d2", appliedCents: 500_000n },
    ]);
    const pending = queue.reduce((sum, row) => sum + row.balanceCents, 0n) - 1_000_000n;
    assert.equal(pending, 1_350_000n);
  });

  it("rechaza un importe mayor que el saldo pendiente y acepta el exacto", () => {
    const queue = fifoQueue(relevamiento, "c1", "BOB");
    assert.equal(allocateFifo(2_350_001n, queue), null);
    assert.equal(allocateFifo(2_350_000n, queue)?.length, 3);
  });
});

describe("validateCollection", () => {
  it("devuelve el importe y la distribución", () => {
    const result = validateCollection(input(), relevamiento, "2026-11-30");
    assert.ok(result.ok);
    assert.equal(result.amountCents, 1_000_000n);
    assert.equal(result.applications.length, 2);
  });

  it("exige los datos del comprobante y una fecha no futura", () => {
    const result = validateCollection(input({ receivedOn: "2026-12-01", method: "", receipt: null, amount: "" }), relevamiento, "2026-11-30");
    assert.ok(!result.ok);
    assert.deepEqual(Object.keys(result.errors).sort(), ["amount", "method", "receipt", "receivedOn"]);
  });

  it("explica por qué no se puede aplicar el importe", () => {
    const excess = validateCollection(input({ amount: "23.500,01" }), relevamiento, "2026-11-30");
    assert.ok(!excess.ok && excess.errors.amount?.includes("Supera el saldo"));
    const otherCurrency = validateCollection(input({ currency: "USD" }), relevamiento, "2026-11-30");
    assert.ok(!otherCurrency.ok && otherCurrency.errors.amount?.includes("no tiene saldo pendiente"));
  });
});

describe("vista previa y anulación", () => {
  it("detecta una vista previa desactualizada", () => {
    const shown = [{ dispatchId: "d1", appliedCents: 500_000n }];
    assert.ok(samePreview(shown, [{ dispatchId: "d1", appliedCents: 500_000n }]));
    assert.equal(samePreview(shown, [{ dispatchId: "d1", appliedCents: 400_000n }, { dispatchId: "d2", appliedCents: 100_000n }]), false);
  });

  const collection: Collection = {
    id: "cob-1",
    customerId: "c1",
    receivedOn: "2026-11-20",
    amountCents: 700_000n,
    currency: "BOB",
    method: "transfer",
    bank: "",
    reference: "",
    receipt,
    notes: "",
    applications: [
      { dispatchId: "d1", appliedCents: 500_000n },
      { dispatchId: "d2", appliedCents: 200_000n },
    ],
    recordedBy: "Lucía Méndez",
    recordedAt: "2026-11-20T12:00:00.000Z",
  };

  it("un cobro anulado deja de contar en lo cobrado", () => {
    assert.deepEqual([...collectedByDispatch([collection])], [["d1", 500_000n], ["d2", 200_000n]]);
    const annulled = { ...collection, annulment: { annulledOn: "2026-11-21", reason: "Cheque rechazado", annulledBy: "Lucía Méndez", recordedAt: "x" } };
    assert.equal(collectedByDispatch([annulled]).size, 0);
  });

  it("la anulación exige motivo y una fecha entre el cobro y hoy", () => {
    assert.deepEqual(validateAnnulment({ annulledOn: "2026-11-25", reason: "Cheque rechazado" }, collection, "2026-11-30"), { ok: true });
    const result = validateAnnulment({ annulledOn: "2026-11-19", reason: " " }, collection, "2026-11-30");
    assert.ok(!result.ok);
    assert.deepEqual(Object.keys(result.errors).sort(), ["annulledOn", "reason"]);
    const twice = validateAnnulment({ annulledOn: "2026-11-25", reason: "x" }, { ...collection, annulment: { annulledOn: "2026-11-21", reason: "x", annulledBy: "x", recordedAt: "x" } }, "2026-11-30");
    assert.ok(!twice.ok && twice.errors.form);
  });
});
