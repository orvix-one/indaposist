import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  advanceReference,
  allocateOldestFirst,
  applyClosing,
  isEstimated,
  validateClosing,
  applyAdjustment,
  effectiveAdjustment,
  validateAdjustment,
  validateReversal,
  appliedTo,
  batchBlocker,
  obligationFor,
  paymentBlocker,
  previewApplied,
  proposeGloss,
  supplierAccount,
  totalsByCurrency,
  validateBatchPayment,
  validatePayment,
} from "./payments.ts";
import type { PayableEntry, PayableTicket, Payment, PaymentInput } from "./types.ts";

const TODAY = "2026-11-28";

function ticket(overrides: Partial<PayableTicket> = {}): PayableTicket {
  return {
    id: "bl-1",
    supplierId: "s1",
    unitId: "cc",
    arrivalDate: "2026-11-20",
    label: "0048001",
    loadGrams: 10_000_000n,
    approved: true,
    currency: "BOB",
    amountCents: 1_000_000n,
    unit: "t",
    baseQuantity: 10_000n,
    netQuantity: 10_500n,
    unitPriceCents: 10_000n,
    baseAmountCents: 1_000_000n,
    priceOpen: false,
    ...overrides,
  };
}

const bobTicket = ticket();
const usdTicket = ticket({ id: "bl-2", currency: "USD", label: "0048002" });

function payment(ticketId: string, appliedCents: bigint, extra: Partial<Payment> = {}): Payment {
  return {
    id: `p-${ticketId}-${appliedCents}`,
    kind: "payment",
    paidOn: "2026-11-27",
    amountCents: appliedCents,
    currency: "BOB",
    rate: 69600n,
    ticketCurrency: "BOB",
    appliedCents,
    allocations: [{ ticketId, appliedCents }],
    gloss: "Compra de soya",
    method: "transfer",
    bank: "Banco Ganadero",
    account: "1041-223344",
    responsible: "Lucía Méndez",
    receipt: { name: "comprobante.pdf", kind: "pdf", url: "blob:1", sha256: "x", sizeBytes: 1 },
    notes: "",
    recordedBy: "Lucía Méndez",
    recordedAt: "2026-11-27T10:00:00Z",
    ...extra,
  };
}

function input(overrides: Partial<PaymentInput> = {}): PaymentInput {
  return {
    kind: "payment",
    paidOn: "2026-11-28",
    amount: "4.000,00",
    currency: "BOB",
    rate: "6,96",
    method: "transfer",
    bank: "Banco Ganadero",
    account: "1041-223344",
    responsible: "Lucía Méndez",
    gloss: "Compra de soya, boleta 0048001",
    notes: "",
    receipt: { name: "comprobante.pdf", kind: "pdf", url: "blob:1", sha256: "x", sizeBytes: 1 },
    ...overrides,
  };
}

const entry = (item: PayableTicket, payments: Payment[] = []): PayableEntry => ({ ticket: item, obligation: obligationFor(item, payments) });

describe("obligationFor", () => {
  it("una boleta de Bs 10.000 con un pago de Bs 4.000 queda abierta con Bs 6.000 de saldo", () => {
    const obligation = obligationFor(bobTicket, [payment("bl-1", 400_000n)]);
    assert.equal(obligation?.balanceCents, 600_000n);
    assert.equal(obligation?.status, "partial");
  });

  it("sin pagos está abierta y al cubrir el saldo queda cerrada", () => {
    assert.equal(obligationFor(bobTicket, [])?.status, "pending");
    const paid = obligationFor(bobTicket, [payment("bl-1", 400_000n), payment("bl-1", 600_000n)]);
    assert.equal(paid?.status, "paid");
    assert.equal(paid?.balanceCents, 0n);
  });

  it("suma solo lo asignado a la boleta en pagos de varias boletas", () => {
    const shared = payment("bl-1", 0n, { appliedCents: 700_000n, allocations: [{ ticketId: "bl-1", appliedCents: 300_000n }, { ticketId: "bl-9", appliedCents: 400_000n }] });
    assert.equal(appliedTo(shared, "bl-1"), 300_000n);
    assert.equal(obligationFor(bobTicket, [shared])?.paidCents, 300_000n);
  });

  it("ignora pagos de otras boletas y no existe sin importe", () => {
    assert.equal(obligationFor(bobTicket, [payment("bl-9", 400_000n)])?.paidCents, 0n);
    assert.equal(obligationFor({ ...bobTicket, amountCents: null }, []), null);
    // Una boleta sin aprobar no genera obligación aunque tenga importe.
    assert.equal(obligationFor({ ...bobTicket, approved: false }, []), null);
  });
});

describe("validatePayment (una boleta)", () => {
  it("acepta un pago completo y válido", () => {
    const result = validatePayment(input(), bobTicket, obligationFor(bobTicket, []), TODAY);
    assert.deepEqual(result, { ok: true, amountCents: 400_000n, rate: 69_600n, appliedCents: 400_000n, allocations: [{ ticketId: "bl-1", appliedCents: 400_000n }] });
  });

  it("convierte un pago en bolivianos a una boleta en dólares con la tasa de ese pago", () => {
    const obligation = obligationFor(usdTicket, []);
    const first = validatePayment(input({ amount: "6.960,00", rate: "6,96" }), usdTicket, obligation, TODAY);
    const second = validatePayment(input({ amount: "6.970,00", rate: "6,97" }), usdTicket, obligation, TODAY);
    assert.ok(first.ok && second.ok);
    assert.equal(first.appliedCents, 100_000n);
    assert.equal(second.appliedCents, 100_000n);
    assert.equal(second.rate, 69_700n);
  });

  it("rechaza un pago mayor al saldo", () => {
    const obligation = obligationFor(bobTicket, [payment("bl-1", 800_000n)]);
    const result = validatePayment(input({ amount: "2.000,01" }), bobTicket, obligation, TODAY);
    assert.match(!result.ok ? result.errors.amount ?? "" : "", /Supera el saldo pendiente, de Bs 2\.000,00/);
  });

  it("exige todos los datos obligatorios, incluida la glosa", () => {
    const empty = input({ paidOn: "", amount: "", rate: "", method: "", bank: " ", account: "", responsible: "", gloss: " ", receipt: null });
    const result = validatePayment(empty, bobTicket, obligationFor(bobTicket, []), TODAY);
    assert.deepEqual(Object.keys(!result.ok ? result.errors : {}).sort(), ["account", "amount", "bank", "gloss", "method", "paidOn", "rate", "receipt", "responsible"]);
  });

  it("rechaza fechas futuras e importes o tasas no válidos", () => {
    const result = validatePayment(input({ paidOn: "2026-11-29", amount: "0", rate: "6,96555" }), bobTicket, obligationFor(bobTicket, []), TODAY);
    assert.ok(!result.ok && result.errors.paidOn && result.errors.amount && result.errors.rate);
  });

  it("no admite pagos en boletas sin aprobar o ya pagadas", () => {
    const notApproved = { ...bobTicket, approved: false };
    assert.equal(paymentBlocker(notApproved, obligationFor(notApproved, [])), "Solo se registran pagos de boletas aprobadas.");
    const result = validatePayment(input(), bobTicket, obligationFor(bobTicket, [payment("bl-1", 1_000_000n)]), TODAY);
    assert.equal(!result.ok && result.errors.form, "La boleta ya está pagada.");
  });
});

describe("un pago para varias boletas", () => {
  const older = ticket({ id: "bl-a", arrivalDate: "2026-11-10", amountCents: 3_000_000n, label: "0048100" });
  const newer = ticket({ id: "bl-b", arrivalDate: "2026-11-15", amountCents: 2_000_000n, label: "0048200" });

  it("reparte de la más antigua a la más nueva: Bs 40.000 sobre saldos de Bs 30.000 y Bs 20.000", () => {
    const result = validateBatchPayment(input({ amount: "40.000" }), [entry(newer), entry(older)], TODAY);
    assert.ok(result.ok);
    assert.deepEqual(result.allocations, [
      { ticketId: "bl-a", appliedCents: 3_000_000n },
      { ticketId: "bl-b", appliedCents: 1_000_000n },
    ]);
    const after = obligationFor(newer, [payment("x", 0n, { allocations: result.allocations })]);
    assert.equal(after?.balanceCents, 1_000_000n);
  });

  it("acepta un reparto manual que suma el importe convertido", () => {
    const result = validateBatchPayment(input({ amount: "40.000" }), [entry(older), entry(newer)], TODAY, { "bl-a": "25.000", "bl-b": "15.000" });
    assert.ok(result.ok);
    assert.deepEqual(result.allocations.map((allocation) => allocation.appliedCents), [2_500_000n, 1_500_000n]);
  });

  it("rechaza repartos que no suman el importe o superan un saldo", () => {
    const short = validateBatchPayment(input({ amount: "40.000" }), [entry(older), entry(newer)], TODAY, { "bl-a": "25.000", "bl-b": "10.000" });
    assert.match(!short.ok ? short.errors.form ?? "" : "", /suman Bs 35\.000,00; deben sumar Bs 40\.000,00/);
    const over = validateBatchPayment(input({ amount: "40.000" }), [entry(older), entry(newer)], TODAY, { "bl-a": "10.000", "bl-b": "30.000" });
    assert.ok(!over.ok && over.allocationErrors["bl-b"]);
  });

  it("rechaza un importe mayor a la suma de los saldos", () => {
    const result = validateBatchPayment(input({ amount: "50.000,01" }), [entry(older), entry(newer)], TODAY);
    assert.match(!result.ok ? result.errors.amount ?? "" : "", /de las boletas elegidas, de Bs 50\.000,00/);
  });

  it("no junta boletas de distinta unidad, proveedor o moneda", () => {
    assert.match(batchBlocker([entry(older), entry(ticket({ id: "x", unitId: "sj" }))]) ?? "", /unidades de negocio distintas/);
    assert.match(batchBlocker([entry(older), entry(ticket({ id: "x", supplierId: "s2" }))]) ?? "", /proveedores distintos/);
    assert.match(batchBlocker([entry(older), entry(ticket({ id: "x", currency: "USD" }))]) ?? "", /monedas distintas/);
    assert.equal(batchBlocker([entry(older), entry(newer)]), null);
  });

  it("deja en cero las boletas que el importe no alcanza", () => {
    assert.deepEqual(
      allocateOldestFirst(1_000_000n, [entry(newer), entry(older)]).map((allocation) => allocation.appliedCents),
      [1_000_000n, 0n],
    );
  });
});

describe("proposeGloss", () => {
  it("nombra producto, boletas, unidad, toneladas y precio promedio", () => {
    const gloss = proposeGloss({
      productName: "Soya en grano",
      unitName: "Cuatro Cañadas",
      tickets: [
        { label: "0048249", loadGrams: 28_605_000n, amountCents: 6_150_075n, currency: "BOB" },
        { label: "0048509", loadGrams: 28_958_000n, amountCents: 6_225_970n, currency: "BOB" },
      ],
    });
    assert.equal(gloss, "Compra de Soya en grano, boletas 0048249 y 0048509, Cuatro Cañadas, 57,563 t, precio promedio Bs 2.150,00/t");
  });

  it("omite toneladas y precio si falta la carga", () => {
    const gloss = proposeGloss({ productName: "Soya en grano", unitName: "San Julián", tickets: [{ label: "0048001", loadGrams: null, amountCents: 100n, currency: "BOB" }] });
    assert.equal(gloss, "Compra de Soya en grano, boleta 0048001, San Julián");
  });
});

describe("previewApplied y totales", () => {
  it("muestra el importe que se aplicaría", () => {
    assert.equal(previewApplied({ amount: "696", currency: "BOB", rate: "6,96" }, { currency: "USD" }), 10_000n);
    assert.equal(previewApplied({ amount: "", currency: "BOB", rate: "6,96" }, { currency: "USD" }), null);
  });

  it("suma por moneda sin mezclarlas", () => {
    const totals = totalsByCurrency([obligationFor(bobTicket, [payment("bl-1", 400_000n)])!, obligationFor(usdTicket, [])!]);
    assert.deepEqual(totals.BOB, { amount: 1_000_000n, paid: 400_000n, balance: 600_000n });
    assert.deepEqual(totals.USD, { amount: 1_000_000n, paid: 0n, balance: 1_000_000n });
  });
});

describe("supplierAccount", () => {
  const otherSupplier = ticket({ id: "bl-3", supplierId: "s2", amountCents: 500_000n });
  const draft = ticket({ id: "bl-4", approved: false, amountCents: 700_000n });
  const payments = [
    payment("bl-1", 1_000_000n, { paidOn: "2026-11-20" }),
    payment("bl-2", 300_000n, { paidOn: "2026-11-26" }),
    payment("bl-3", 100_000n),
  ];

  it("suma por moneda solo las boletas aprobadas del proveedor", () => {
    const account = supplierAccount("s1", [bobTicket, usdTicket, otherSupplier, draft], payments);
    assert.deepEqual(account.totals.BOB, { amount: 1_000_000n, paid: 1_000_000n, balance: 0n });
    assert.deepEqual(account.totals.USD, { amount: 1_000_000n, paid: 300_000n, balance: 700_000n });
    assert.equal(account.openCount, 1);
    assert.equal(account.paidCount, 1);
  });

  it("lista sus pagos del más reciente al más antiguo", () => {
    const account = supplierAccount("s1", [bobTicket, usdTicket, otherSupplier], payments);
    assert.deepEqual(account.payments.map((item) => item.allocations[0].ticketId), ["bl-2", "bl-1"]);
  });
});

describe("reversión de un pago", () => {
  const reversal = { reversedOn: "2026-11-28", reason: "Transferencia devuelta por el banco", reversedBy: "Lucía Méndez", recordedAt: "2026-11-28T10:00:00Z" };

  it("una boleta cerrada con un único pago revertido vuelve a quedar abierta", () => {
    const paid = payment("bl-1", 1_000_000n);
    assert.equal(obligationFor(bobTicket, [paid])?.status, "paid");
    const after = obligationFor(bobTicket, [{ ...paid, reversal }]);
    assert.equal(after?.status, "pending");
    assert.equal(after?.balanceCents, 1_000_000n);
  });

  it("revertir un pago de dos boletas devuelve a cada una lo aplicado", () => {
    const other = ticket({ id: "bl-b", amountCents: 500_000n });
    const shared = payment("bl-1", 0n, { appliedCents: 900_000n, allocations: [{ ticketId: "bl-1", appliedCents: 600_000n }, { ticketId: "bl-b", appliedCents: 300_000n }], reversal });
    assert.equal(obligationFor(bobTicket, [shared])?.balanceCents, 1_000_000n);
    assert.equal(obligationFor(other, [shared])?.balanceCents, 500_000n);
  });

  it("exige motivo y fecha entre el pago y hoy", () => {
    const paid = payment("bl-1", 1_000_000n, { paidOn: "2026-11-27" });
    assert.deepEqual(validateReversal({ reversedOn: "2026-11-28", reason: "Cargado dos veces" }, paid, TODAY), { ok: true });
    const result = validateReversal({ reversedOn: "2026-11-26", reason: " " }, paid, TODAY);
    assert.ok(!result.ok && result.errors.reversedOn && result.errors.reason);
    assert.ok(!validateReversal({ reversedOn: "2026-11-29", reason: "Cargado dos veces" }, paid, TODAY).ok);
  });

  it("no revierte un pago ya revertido", () => {
    const result = validateReversal({ reversedOn: "2026-11-28", reason: "Otra vez" }, payment("bl-1", 1n, { reversal }), TODAY);
    assert.equal(!result.ok && result.errors.form, "El pago ya está revertido.");
  });
});

describe("ajuste del líquido pagable", () => {
  // 26,970 t de carga, 27,450 t de neto, Bs 2.150,00/t: importe Bs 57.985,50.
  const base = ticket({ baseQuantity: 26_970n, netQuantity: 27_450n, unitPriceCents: 215_000n, amountCents: 5_798_550n, baseAmountCents: 5_798_550n, loadGrams: 26_970_000n });
  const adjustment = { id: "aj-1", ticketId: "bl-1", paymentId: "p-1", quantity: 27_450n, previousQuantity: 26_970n, reason: "Afinidad con el proveedor", adjustedBy: "Lucía Méndez", recordedAt: "2026-11-30T10:00:00Z" };

  it("quitar todo el descuento recalcula el importe con el precio de la boleta", () => {
    const adjusted = applyAdjustment(base, adjustment);
    assert.equal(adjusted.amountCents, 5_901_750n);
    assert.equal(adjusted.loadGrams, 27_450_000n);
    assert.equal(obligationFor(adjusted, [])!.balanceCents - obligationFor(base, [])!.balanceCents, 103_200n);
  });

  it("acepta valores entre la carga y el neto, con motivo", () => {
    assert.deepEqual(validateAdjustment({ quantity: "27,2", reason: "Buen cumplimiento" }, base), { ok: true, quantity: 27_200n });
  });

  it("rechaza valores fuera de rango, sin cambio o sin motivo", () => {
    const below = validateAdjustment({ quantity: "26,9", reason: "Motivo válido" }, base);
    assert.ok(!below.ok && below.errors.quantity?.includes("26,97 t"));
    const above = validateAdjustment({ quantity: "27,5", reason: "Motivo válido" }, base);
    assert.ok(!above.ok && above.errors.quantity?.includes("27,45 t"));
    const same = validateAdjustment({ quantity: "26,97", reason: "Motivo válido" }, base);
    assert.ok(!same.ok && same.errors.quantity);
    const noReason = validateAdjustment({ quantity: "27,45", reason: "" }, base);
    assert.ok(!noReason.ok && noReason.errors.reason);
  });

  it("deja de aplicarse si se revierte el pago que lo originó", () => {
    assert.equal(effectiveAdjustment("bl-1", [adjustment], [{ id: "p-1" }]), adjustment);
    assert.equal(effectiveAdjustment("bl-1", [adjustment], [{ id: "p-1", reversal: { reversedOn: "2026-11-30", reason: "Error", reversedBy: "x", recordedAt: "y" } }]), undefined);
  });

  it("un ajuste posterior reemplaza al anterior", () => {
    const later = { ...adjustment, id: "aj-2", paymentId: "p-2", quantity: 27_200n, recordedAt: "2026-11-30T12:00:00Z" };
    assert.equal(effectiveAdjustment("bl-1", [adjustment, later], [{ id: "p-1" }, { id: "p-2" }])?.id, "aj-2");
  });
});

describe("anticipo y cierre de precio abierto", () => {
  // 26,970 t con precio abierto estimado en Bs 2.150,00/t: Bs 57.985,50.
  const open = ticket({ priceOpen: true, baseQuantity: 26_970n, netQuantity: 27_450n, unitPriceCents: 215_000n, amountCents: 5_798_550n, baseAmountCents: 5_798_550n });
  const advance = payment("bl-1", 2_319_420n, { kind: "advance" });

  it("el importe es estimado hasta el cierre y el anticipo de referencia va del 40 al 60 %", () => {
    assert.equal(isEstimated(open), true);
    assert.deepEqual(advanceReference(open), { min: 2_319_420n, max: 3_479_130n });
  });

  it("cerrar a Bs 2.200/t con bono de Bs 20/t recalcula el importe y el saldo descuenta el anticipo", () => {
    const result = validateClosing({ finalPrice: "2.200", bonus: "20", closedOn: "2026-11-28", notes: "" }, open, advance.appliedCents, TODAY);
    assert.deepEqual(result, { ok: true, finalPriceCents: 220_000n, bonusCents: 2_000n, amountCents: 5_987_340n });
    const closed = applyClosing(open, { id: "c-1", ticketId: "bl-1", finalPriceCents: 220_000n, bonusCents: 2_000n, previousPriceCents: 215_000n, closedOn: "2026-11-28", notes: "", closedBy: "x", recordedAt: "2026-11-28T10:00:00Z" });
    assert.equal(isEstimated(closed), false);
    assert.equal(obligationFor(closed, [advance])?.balanceCents, 3_667_920n);
  });

  it("combina el cierre con un ajuste del líquido pagable", () => {
    const closing = { id: "c-1", ticketId: "bl-1", finalPriceCents: 220_000n, bonusCents: 0n, previousPriceCents: 215_000n, closedOn: "2026-11-28", notes: "", closedBy: "x", recordedAt: "2026-11-28T10:00:00Z" };
    const adjustment = { id: "aj-1", ticketId: "bl-1", paymentId: "p-1", quantity: 27_450n, previousQuantity: 26_970n, reason: "Afinidad", adjustedBy: "x", recordedAt: "2026-11-28T11:00:00Z" };
    const both = applyAdjustment(applyClosing(open, closing), adjustment);
    assert.equal(both.amountCents, 6_039_000n);
  });

  it("rechaza un cierre por debajo de lo pagado, sin precio o en boletas de precio cerrado", () => {
    const below = validateClosing({ finalPrice: "500", bonus: "", closedOn: "2026-11-28", notes: "" }, open, 2_319_420n, TODAY);
    assert.ok(!below.ok && below.errors.finalPrice?.includes("por debajo de lo pagado"));
    const empty = validateClosing({ finalPrice: "", bonus: "x", closedOn: "", notes: "" }, open, 0n, TODAY);
    assert.ok(!empty.ok && empty.errors.finalPrice && empty.errors.bonus && empty.errors.closedOn);
    const closedPrice = validateClosing({ finalPrice: "2.200", bonus: "", closedOn: "2026-11-28", notes: "" }, { ...open, priceOpen: false }, 0n, TODAY);
    assert.ok(!closedPrice.ok && closedPrice.errors.form);
  });

  it("la glosa de un anticipo lo indica", () => {
    const gloss = proposeGloss({ productName: "Soya en grano", unitName: "San Julián", kind: "advance", tickets: [{ label: "0048001", loadGrams: null, amountCents: 1n, currency: "BOB" }] });
    assert.equal(gloss, "Anticipo por compra de Soya en grano, boleta 0048001, San Julián");
  });
});
