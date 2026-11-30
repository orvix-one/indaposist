import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatHectares, formatTonnes, rauLimitGrams, rauStatus, supplierRauUsage, ticketRauId, usedPercent, worstRauStatus } from "./rau.ts";
import type { Rau } from "./supplier.ts";
import type { TicketStatus } from "./types.ts";

const rau = (id: string, hectares: string): Rau => ({ id, number: `RAU ${id}`, property: "", hectares, document: null });
const ticket = (id: string, quantity: string, extra: { status?: TicketStatus; supplierId?: string; campaignId?: string; rauId?: string; unit?: "t" | "kg" } = {}) => ({
  id,
  status: extra.status ?? "approved",
  fields: {
    supplierId: extra.supplierId ?? "s1",
    campaignId: extra.campaignId ?? "i26",
    rauId: extra.rauId ?? "",
    quantity,
    quantityUnit: extra.unit ?? ("t" as const),
  },
});

describe("límite del RAU", () => {
  it("permite 2,5 t por hectárea certificada", () => {
    assert.equal(rauLimitGrams("10"), 25_000_000n);
    assert.equal(rauLimitGrams("12,75"), 31_875_000n);
    assert.equal(rauLimitGrams("0"), null);
    assert.equal(rauLimitGrams(""), null);
  });

  it("avisa desde el 90 % y marca lo que supera el límite", () => {
    assert.equal(rauStatus(20_000_000n, 25_000_000n), "ok");
    assert.equal(rauStatus(22_500_000n, 25_000_000n), "near");
    assert.equal(rauStatus(25_000_000n, 25_000_000n), "near");
    assert.equal(rauStatus(25_000_001n, 25_000_000n), "exceeded");
    assert.equal(rauStatus(1n, null), "unknown");
  });
});

describe("RAU de cada boleta", () => {
  it("usa el elegido, o el único del proveedor", () => {
    const raus = [rau("a", "10"), rau("b", "5")];
    assert.equal(ticketRauId({ rauId: "b" }, raus), "b");
    assert.equal(ticketRauId({ rauId: "" }, raus), "");
    assert.equal(ticketRauId({ rauId: "otro" }, [rau("a", "10")]), "a");
    assert.equal(ticketRauId({ rauId: "a" }, []), "");
  });
});

describe("supplierRauUsage", () => {
  const supplier = { id: "s1", raus: [rau("a", "10"), rau("b", "4")] };

  it("suma por RAU las boletas del proveedor en la campaña", () => {
    const usage = supplierRauUsage(
      supplier,
      [
        ticket("t1", "12", { rauId: "a" }),
        ticket("t2", "9.500", { rauId: "a", unit: "kg" }),
        ticket("t3", "11", { rauId: "b" }),
        ticket("t4", "3"),
        ticket("t5", "50", { campaignId: "v26", rauId: "a" }),
        ticket("t6", "50", { supplierId: "s2", rauId: "a" }),
      ],
      "i26",
    );
    assert.deepEqual(
      usage.raus.map(({ rauId, usedGrams, ticketCount, status }) => ({ rauId, usedGrams, ticketCount, status })),
      [
        { rauId: "a", usedGrams: 21_500_000n, ticketCount: 2, status: "ok" },
        { rauId: "b", usedGrams: 11_000_000n, ticketCount: 1, status: "exceeded" },
      ],
    );
    assert.deepEqual(usage.unassigned, { usedGrams: 3_000_000n, ticketCount: 1 });
    assert.equal(usage.total.limitGrams, 35_000_000n);
    assert.equal(usage.total.usedGrams, 35_500_000n);
    assert.equal(usage.total.status, "exceeded");
    assert.equal(worstRauStatus(usage), "exceeded");
  });

  it("no cuenta borradores ni rechazadas", () => {
    const usage = supplierRauUsage(supplier, [ticket("t1", "30", { status: "draft", rauId: "a" }), ticket("t2", "30", { status: "rejected", rauId: "a" }), ticket("t3", "5", { status: "in_review", rauId: "a" })], "i26");
    assert.equal(usage.raus[0].usedGrams, 5_000_000n);
  });

  it("cuenta la boleta en revisión con sus valores en edición", () => {
    const tickets = [ticket("t1", "20", { rauId: "a" }), ticket("t2", "1", { status: "draft", rauId: "a" })];
    const usage = supplierRauUsage(supplier, tickets, "i26", ticket("t2", "6", { status: "draft", rauId: "a" }));
    assert.equal(usage.raus[0].usedGrams, 26_000_000n);
    assert.equal(usage.raus[0].status, "exceeded");
    // La boleta ya aprobada no se cuenta dos veces.
    assert.equal(supplierRauUsage(supplier, tickets, "i26", ticket("t1", "20", { rauId: "a" })).raus[0].usedGrams, 20_000_000n);
  });

  it("sin RAU no hay límite", () => {
    const usage = supplierRauUsage({ id: "s1", raus: [] }, [ticket("t1", "20")], "i26");
    assert.equal(usage.total.limitGrams, null);
    assert.equal(usage.total.status, "unknown");
    assert.equal(usage.unassigned.usedGrams, 20_000_000n);
  });
});

describe("formato", () => {
  it("muestra toneladas, hectáreas y porcentaje", () => {
    assert.equal(formatTonnes(25_000_000n), "25 t");
    assert.equal(formatTonnes(31_875_400n), "31,875 t");
    assert.equal(formatHectares("12,75"), "12,75 ha");
    assert.equal(formatHectares("1.200"), "1.200 ha");
    assert.equal(usedPercent({ usedGrams: 22_500_000n, limitGrams: 25_000_000n }), 90);
    assert.equal(usedPercent({ usedGrams: 1n, limitGrams: null }), null);
  });
});
