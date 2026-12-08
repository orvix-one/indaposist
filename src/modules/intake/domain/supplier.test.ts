import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EMPTY_SUPPLIER,
  appendRau,
  clearRauErrors,
  cleanSupplier,
  hasRau,
  matchesRau,
  matchesSupplier,
  newRau,
  normalizeRau,
  normalizeTaxId,
  rauLabel,
  rauMissingOwner,
  rauMissingPower,
  rauOwnerName,
  upgradeSupplier,
  validateRau,
  validateSupplier,
  type Rau,
  type Supplier,
  type SupplierDocument,
  type SupplierInput,
} from "./supplier.ts";

const at = "2026-11-01T12:00:00.000Z";
const rau = (id: string, number: string, hectares: string, property = "", extra: Partial<Rau> = {}): Rau => ({
  id,
  number,
  ownerIsSupplier: false,
  ownerName: "Dueño de prueba",
  ownerTaxId: "CI 100 SC",
  ownerIdDocument: null,
  document: null,
  powerOfAttorney: null,
  properties: [{ id: `${id}-p1`, name: property, hectares }],
  ...extra,
});
const doc: SupplierDocument = { name: "poder.pdf", kind: "pdf", url: "blob:poder", sha256: "0".repeat(64), sizeBytes: 10 };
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
    assert.deepEqual(Object.keys(result.errors).sort(), ["raus.a.number", "raus.a.properties.a-p1.hectares", "raus.b.properties.b-p1.hectares", "raus.c.properties.c-p1.hectares"]);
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

describe("validateRau", () => {
  it("exige nombre y CI del dueño si no es el proveedor", () => {
    const errors = validateRau(rau("a", "RAU 1", "10", "", { ownerName: " ", ownerTaxId: "" }), existing, []);
    assert.equal(errors.ownerName, "Ingresa el nombre del dueño.");
    assert.equal(errors.ownerTaxId, "Ingresa la CI del dueño.");
  });

  it("no pide datos del dueño si el dueño es el proveedor", () => {
    assert.deepEqual(validateRau(rau("a", "RAU 1", "10", "", { ownerIsSupplier: true, ownerName: "", ownerTaxId: "" }), existing, []), {});
  });

  it("exige al menos una propiedad", () => {
    assert.equal(validateRau(rau("a", "RAU 1", "10", "", { properties: [] }), existing, []).properties, "Agrega al menos una propiedad.");
  });

  it("exige hectáreas mayores que cero en cada propiedad", () => {
    assert.ok(validateRau(rau("a", "RAU 1", "0"), existing, [])["properties.a-p1.hectares"]);
    assert.equal(validateRau(rau("a", "RAU 1", ""), existing, [])["properties.a-p1.hectares"], "Ingresa las hectáreas.");
  });

  it("rechaza un número repetido en el proveedor o usado por otro", () => {
    assert.equal(validateRau(rau("b", "RAU 9", "1"), existing, [rau("a", "rau-9", "1")]).number, "Este RAU ya está en la lista.");
    assert.ok(validateRau(rau("b", "RAU 001234", "1"), existing, []).number?.includes("Agropecuaria San Julián"));
  });

  it("valida al proveedor con un RAU sin dueño", () => {
    const result = validateSupplier(input({ name: "Nuevo", taxId: "CI 1", raus: [rau("a", "RAU 5", "1", "", { ownerName: "" })] }), existing);
    assert.ok(!result.ok && result.errors["raus.a.ownerName"]);
  });

  it("crea un RAU nuevo con una propiedad vacía", () => {
    const created = newRau();
    assert.equal(created.properties.length, 1);
    assert.equal(created.ownerIsSupplier, false);
    assert.match(created.id, /^rau-/);
  });
});

describe("appendRau", () => {
  const owner = existing[0];

  it("agrega un RAU válido aunque los RAU anteriores estén incompletos", () => {
    const incomplete = { ...owner, raus: [rau("r1", "RAU-001234", "20", "", { ownerName: "", ownerTaxId: "" })] };
    const result = appendRau(incomplete, rau("n1", "RAU 555", "5"), []);
    assert.ok(result.ok);
    assert.deepEqual(
      result.raus.map((row) => row.id),
      ["r1", "n1"],
    );
  });

  it("limpia espacios del RAU agregado", () => {
    const result = appendRau(owner, rau("n1", "  RAU   555 ", "5", "", { ownerName: " Ana  Paz " }), []);
    assert.ok(result.ok && result.raus[1].number === "RAU 555" && result.raus[1].ownerName === "Ana Paz");
  });

  it("rechaza un RAU nuevo con número repetido o de otro proveedor", () => {
    const repeated = appendRau(owner, rau("n1", "rau 001234", "5"), []);
    assert.ok(!repeated.ok && repeated.errors.number === "Este RAU ya está en la lista.");
    const other = { ...EMPTY_SUPPLIER, id: "s9", name: "Otro", taxId: "CI 9", raus: [rau("x", "RAU 777", "1")], createdAt: at, updatedAt: at };
    const taken = appendRau(owner, rau("n1", "RAU 777", "5"), [other]);
    assert.ok(!taken.ok && taken.errors.number?.includes("Otro"));
  });
});

describe("clearRauErrors", () => {
  const errors = { number: "a", ownerName: "b", ownerTaxId: "c", properties: "d", "properties.p1.hectares": "e", "properties.p2.hectares": "f" };

  it("borra solo el error del campo editado", () => {
    assert.deepEqual(Object.keys(clearRauErrors(errors, { number: "1" })).sort(), ["ownerName", "ownerTaxId", "properties", "properties.p1.hectares", "properties.p2.hectares"]);
  });

  it("al marcar o desmarcar el dueño borra los errores del dueño", () => {
    assert.deepEqual(Object.keys(clearRauErrors(errors, { ownerIsSupplier: true })).sort(), ["number", "properties", "properties.p1.hectares", "properties.p2.hectares"]);
  });

  it("al cambiar las propiedades borra solo los errores de las que cambiaron", () => {
    const previous = [
      { id: "p1", name: "", hectares: "0" },
      { id: "p2", name: "", hectares: "" },
    ];
    const next = [
      { id: "p1", name: "", hectares: "10" },
      { id: "p2", name: "", hectares: "" },
    ];
    assert.deepEqual(Object.keys(clearRauErrors(errors, { properties: next }, previous)).sort(), ["number", "ownerName", "ownerTaxId", "properties.p2.hectares"]);
  });
});

describe("dueño y etiqueta del RAU", () => {
  const owned = rau("a", "RAU 7020-0145", "40", "Las Palmas", {
    ownerName: "Juan Pérez",
    properties: [
      { id: "p1", name: "Las Palmas", hectares: "40" },
      { id: "p2", name: "El Cerrito", hectares: "12" },
    ],
  });

  it("toma el nombre actual del proveedor si el dueño es el proveedor", () => {
    assert.equal(rauOwnerName(rau("a", "RAU 1", "1", "", { ownerIsSupplier: true, ownerName: "Viejo" }), { name: "Nombre nuevo" }), "Nombre nuevo");
    assert.equal(rauOwnerName(owned, { name: "Intermediario" }), "Juan Pérez");
  });

  it("arma la etiqueta con número, dueño y propiedades", () => {
    assert.equal(rauLabel(owned, { name: "Intermediario" }), "RAU 7020-0145 · Juan Pérez · Las Palmas, El Cerrito");
    assert.equal(rauLabel(rau("a", "RAU 7020-0145", "1", "", { ownerName: "" }), { name: "X" }), "RAU 7020-0145");
  });

  it("marca la falta de dueño si el dueño es otro y falta su nombre o CI", () => {
    assert.equal(rauMissingOwner(owned), false);
    assert.equal(rauMissingOwner({ ...owned, ownerName: " " }), true);
    assert.equal(rauMissingOwner({ ...owned, ownerTaxId: "" }), true);
    assert.equal(rauMissingOwner({ ...owned, ownerName: "", ownerIsSupplier: true }), false);
  });

  it("marca la falta de poder solo si el dueño es otro", () => {
    assert.equal(rauMissingPower(owned), true);
    assert.equal(rauMissingPower({ ...owned, powerOfAttorney: doc }), false);
    assert.equal(rauMissingPower({ ...owned, ownerIsSupplier: true }), false);
  });

  it("busca proveedores por nombre o CI del dueño", () => {
    const supplier = { ...existing[0], raus: [owned] };
    assert.ok(matchesSupplier(supplier, "juan pérez"));
    assert.ok(matchesSupplier(supplier, "ci 100"));
    assert.equal(matchesSupplier(supplier, "María"), false);
  });

  it("busca RAU por número, dueño o propiedad", () => {
    const supplier = { name: "Intermediario", taxId: "NIT 1" };
    assert.ok(matchesRau(owned, supplier, "0145"));
    assert.ok(matchesRau(owned, supplier, "pérez"));
    assert.ok(matchesRau(owned, supplier, "cerrito"));
    assert.equal(matchesRau(owned, supplier, "porvenir"), false);
  });
});

describe("upgradeSupplier", () => {
  it("convierte un proveedor guardado con la forma anterior", () => {
    const legacy = {
      ...EMPTY_SUPPLIER,
      id: "s1",
      name: "A",
      taxId: "CI 1",
      createdAt: at,
      updatedAt: at,
      powerOfAttorney: doc,
      raus: [{ id: "r1", number: "RAU 1", property: "El Cerrito", hectares: "12,5", document: null }],
    };
    const upgraded = upgradeSupplier(legacy);
    assert.equal("powerOfAttorney" in upgraded, false);
    const [only] = upgraded.raus;
    assert.equal(only.id, "r1");
    assert.equal(only.ownerIsSupplier, false);
    assert.equal(only.ownerName, "");
    assert.deepEqual(only.powerOfAttorney, doc);
    assert.equal(only.properties.length, 1);
    assert.equal(only.properties[0].name, "El Cerrito");
    assert.equal(only.properties[0].hectares, "12,5");
  });

  it("conserva el poder de un proveedor sin RAU", () => {
    const legacy = { ...EMPTY_SUPPLIER, id: "s2", name: "B", taxId: "CI 2", createdAt: at, updatedAt: at, powerOfAttorney: doc, raus: [] };
    const upgraded = upgradeSupplier(legacy);
    assert.deepEqual(upgraded.legacyPowerOfAttorney, doc);
    assert.equal("powerOfAttorney" in upgraded, false);
    assert.deepEqual(upgradeSupplier(upgraded), upgraded);
  });

  it("no deja poder suelto si lo pasó a sus RAU", () => {
    const legacy = { ...EMPTY_SUPPLIER, id: "s1", name: "A", taxId: "CI 1", createdAt: at, updatedAt: at, powerOfAttorney: doc, raus: [{ id: "r1", number: "RAU 1", property: "", hectares: "1", document: null }] };
    const upgraded = upgradeSupplier(legacy);
    assert.equal("legacyPowerOfAttorney" in upgraded, false);
    assert.deepEqual(upgradeSupplier(upgraded), upgraded);
  });

  it("deja igual un proveedor con la forma nueva", () => {
    const current = { ...existing[0] };
    assert.deepEqual(upgradeSupplier(current), current);
  });
});

describe("normalizeTaxId", () => {
  it("ignora espacios, puntos, guiones y mayúsculas", () => {
    assert.equal(normalizeTaxId("ci 5.928-374 sc"), "CI5928374SC");
  });
});
