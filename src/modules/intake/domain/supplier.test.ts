import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EMPTY_SUPPLIER, cleanSupplier, hasRau, matchesSupplier, normalizeRau, normalizeTaxId, validateSupplier, type Rau, type Supplier, type SupplierInput } from "./supplier.ts";

const at = "2026-11-01T12:00:00.000Z";
const rau = (id: string, number: string, hectares: string, property = ""): Rau => ({ id, number, property, hectares, document: null });
const existing: Supplier[] = [
  { ...EMPTY_SUPPLIER, id: "s1", name: "Agropecuaria San Julián", taxId: "NIT 1028374019", raus: [rau("r1", "RAU-001234", "20")], createdAt: at, updatedAt: at },
];

const input = (values: Partial<SupplierInput>): SupplierInput => ({ ...EMPTY_SUPPLIER, ...values });

describe("validateSupplier", () => {
  it("acepta un proveedor nuevo", () => {
    assert.deepEqual(validateSupplier(input({ name: "Nuevo", taxId: "CI 123 SC" }), existing), { ok: true });
  });

  it("exige nombre y documento", () => {
    const result = validateSupplier(input({ name: " ", taxId: " " }), existing);
    assert.ok(!result.ok);
    assert.deepEqual(Object.keys(result.errors).sort(), ["name", "taxId"]);
  });

  it("rechaza NIT duplicado aunque cambie el formato", () => {
    const result = validateSupplier(input({ name: "Otro", taxId: "nit 1028.374.019" }), existing);
    assert.ok(!result.ok && result.errors.taxId?.includes("Agropecuaria San Julián"));
  });

  it("permite conservar el propio documento y RAU al editar", () => {
    assert.deepEqual(validateSupplier(input({ name: "Renombrado", taxId: "NIT 1028374019", raus: [rau("r1", "rau 001234", "20")], active: false }), existing, "s1"), { ok: true });
  });

  it("rechaza un RAU ya usado por otro proveedor", () => {
    const result = validateSupplier(input({ name: "Otro", taxId: "CI 9 SC", raus: [rau("x", "rau 001234", "10")] }), existing);
    assert.ok(!result.ok && result.errors["raus.x.number"]?.includes("Agropecuaria San Julián"));
  });

  it("acepta varios RAU, uno por propiedad, pero no repetidos", () => {
    const two = input({ name: "Nuevo", taxId: "CI 1", raus: [rau("a", "RAU 7020-0001", "12,5", "El Cerrito"), rau("b", "RAU 7020-0002", "40")] });
    assert.deepEqual(validateSupplier(two, existing), { ok: true });
    const repeated = validateSupplier(input({ name: "Nuevo", taxId: "CI 1", raus: [rau("a", "7020-0001", "1"), rau("b", "RAU 70200001", "2")] }), existing);
    assert.ok(!repeated.ok && repeated.errors["raus.b.number"] === "Este RAU ya está en la lista.");
  });

  it("exige número y hectáreas mayores que cero en cada RAU", () => {
    const result = validateSupplier(input({ name: "Nuevo", taxId: "CI 1", raus: [rau("a", " ", ""), rau("b", "RAU 9", "0"), rau("c", "RAU 8", "12,345")] }), existing);
    assert.ok(!result.ok);
    assert.deepEqual(Object.keys(result.errors).sort(), ["raus.a.hectares", "raus.a.number", "raus.b.hectares", "raus.c.hectares"]);
  });

  it("valida el teléfono solo si se ingresa", () => {
    assert.deepEqual(validateSupplier(input({ name: "A", taxId: "CI 1", phone: "+591 721-45678" }), existing), { ok: true });
    const result = validateSupplier(input({ name: "A", taxId: "CI 1", phone: "llamar" }), existing);
    assert.ok(!result.ok && result.errors.phone);
  });
});

describe("búsqueda y RAU", () => {
  const supplier = existing[0];

  it("encuentra por nombre, NIT o número de RAU", () => {
    assert.ok(matchesSupplier(supplier, "san julián"));
    assert.ok(matchesSupplier(supplier, "1028.374"));
    assert.ok(matchesSupplier(supplier, "001234"));
    assert.ok(matchesSupplier(supplier, ""));
    assert.equal(matchesSupplier(supplier, "Quiroga"), false);
  });

  it("indica si tiene RAU", () => {
    assert.ok(hasRau(supplier));
    assert.equal(hasRau({ raus: [rau("a", "  ", "1")] }), false);
    assert.equal(hasRau({ raus: [] }), false);
  });

  it("compara el número de RAU sin prefijo ni separadores", () => {
    assert.equal(normalizeRau("RAU 7020-0145"), "70200145");
    assert.equal(normalizeRau("rau7020.0145"), "70200145");
    assert.equal(normalizeRau("RAUX-1"), "RAUX1");
  });

  it("limpia espacios sobrantes", () => {
    assert.equal(cleanSupplier(input({ name: "  Hnos.   Quiroga ", phone: " 721 " })).name, "Hnos. Quiroga");
  });
});

describe("normalizeTaxId", () => {
  it("ignora espacios, puntos, guiones y mayúsculas", () => {
    assert.equal(normalizeTaxId("ci 5.928-374 sc"), "CI5928374SC");
  });
});
