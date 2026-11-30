import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EMPTY_CUSTOMER, cleanCustomer, matchesCustomer, validateCustomer, type Customer, type CustomerInput } from "./customer.ts";

const at = "2026-11-01T12:00:00.000Z";
const existing: Customer[] = [{ ...EMPTY_CUSTOMER, id: "c1", name: "Aceitera del Oriente S.A.", taxId: "NIT 1020304025", city: "Santa Cruz", createdAt: at, updatedAt: at }];
const input = (values: Partial<CustomerInput>): CustomerInput => ({ ...EMPTY_CUSTOMER, ...values });

describe("validateCustomer", () => {
  it("acepta un cliente nuevo", () => {
    assert.deepEqual(validateCustomer(input({ name: "Molinos Norte", taxId: "NIT 99" }), existing), { ok: true });
  });

  it("exige nombre y NIT o CI", () => {
    const result = validateCustomer(input({ name: " ", taxId: "" }), existing);
    assert.ok(!result.ok);
    assert.deepEqual(Object.keys(result.errors).sort(), ["name", "taxId"]);
  });

  it("rechaza NIT duplicado aunque cambie el formato, salvo el propio", () => {
    const result = validateCustomer(input({ name: "Otro", taxId: "nit 1020.304.025" }), existing);
    assert.ok(!result.ok && result.errors.taxId?.includes("Aceitera del Oriente"));
    assert.deepEqual(validateCustomer(input({ name: "Renombrado", taxId: "NIT 1020304025" }), existing, "c1"), { ok: true });
  });

  it("valida el teléfono solo si se ingresa", () => {
    const result = validateCustomer(input({ name: "A", taxId: "CI 1", phone: "llamar" }), existing);
    assert.ok(!result.ok && result.errors.phone);
  });
});

describe("búsqueda y limpieza", () => {
  it("encuentra por nombre, NIT o ciudad", () => {
    const [customer] = existing;
    assert.ok(matchesCustomer(customer, "aceitera"));
    assert.ok(matchesCustomer(customer, "1020.304"));
    assert.ok(matchesCustomer(customer, "santa"));
    assert.equal(matchesCustomer(customer, "Cochabamba"), false);
  });

  it("limpia espacios sobrantes", () => {
    assert.equal(cleanCustomer(input({ name: "  Molinos   Norte " })).name, "Molinos Norte");
  });
});

describe("mensajes", () => {
  it("no duplica el punto final de «S.A.»", () => {
    const result = validateCustomer(input({ name: "Otro", taxId: "NIT 1020304025" }), existing);
    assert.ok(!result.ok && result.errors.taxId === "Ya está registrado para Aceitera del Oriente S.A.");
  });
});
