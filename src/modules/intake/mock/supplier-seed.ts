/* Proveedores sintéticos iniciales. Las boletas de ejemplo usan estos mismos ids. */

import type { Rau, Supplier, SupplierDocument } from "../domain/supplier";

const at = "2026-11-01T12:00:00.000Z";

/** Documento de ejemplo: una imagen con el nombre del documento, para que el enlace abra algo. */
function sampleDocument(title: string, holder: string): SupplierDocument {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="595" height="842" viewBox="0 0 595 842"><rect width="595" height="842" fill="#fff"/><rect x="40" y="40" width="515" height="762" fill="none" stroke="#999"/><text x="297" y="380" font-family="sans-serif" font-size="28" text-anchor="middle" fill="#333">${title}</text><text x="297" y="420" font-family="sans-serif" font-size="18" text-anchor="middle" fill="#666">${holder}</text><text x="297" y="460" font-family="sans-serif" font-size="14" text-anchor="middle" fill="#999">Documento de ejemplo</text></svg>`;
  return {
    name: `${title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.svg`,
    kind: "image",
    url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    sha256: `doc-${title}-${holder}`.padEnd(64, "0").slice(0, 64),
    sizeBytes: svg.length,
    synthetic: true,
  };
}

type Owner = { name: string; taxId: string } | "supplier";
type RauSeed = { owner: Owner; properties: Array<[name: string, hectares: string]>; document?: boolean; power?: boolean };

const rau = (id: string, number: string, { owner, properties, document = true, power = false }: RauSeed): Rau => {
  const ownerName = owner === "supplier" ? "" : owner.name;
  return {
    id,
    number,
    ownerIsSupplier: owner === "supplier",
    ownerName,
    ownerTaxId: owner === "supplier" ? "" : owner.taxId,
    ownerIdDocument: owner === "supplier" ? null : sampleDocument("CI del dueño", ownerName),
    document: document ? sampleDocument(number, properties.map(([name]) => name).join(", ")) : null,
    powerOfAttorney: power ? sampleDocument("Poder notarial", ownerName) : null,
    properties: properties.map(([name, hectares], index) => ({ id: `${id}-p${index + 1}`, name, hectares })),
  };
};

const supplier = (id: string, name: string, taxId: string, extra: Partial<Supplier> = {}): Supplier => ({
  id,
  name,
  taxId,
  phone: "",
  origin: "",
  raus: [],
  idDocument: null,
  active: true,
  createdAt: at,
  updatedAt: at,
  ...extra,
});

/** s1 es un intermediario con RAU de dos dueños; s6 es dueño de su propio RAU. */
export const seedSuppliers: Supplier[] = [
  supplier("s1", "Agropecuaria San Julián", "NIT 1028374019", {
    phone: "721 45678",
    origin: "San Julián",
    raus: [
      rau("s1-r1", "RAU 7020-0145", {
        owner: { name: "Juan Pérez Rojas", taxId: "CI 3820194 SC" },
        properties: [
          ["Estancia Las Palmas", "40"],
          ["El Cerrito", "12,5"],
        ],
        power: true,
      }),
      rau("s1-r2", "RAU 7020-0146", { owner: { name: "María Suárez Vaca", taxId: "CI 6029381 SC" }, properties: [["Lote Santa Rosa", "12,5"]], document: false }),
    ],
    idDocument: sampleDocument("CI representante legal", "Agropecuaria San Julián"),
  }),
  supplier("s2", "Cooperativa El Porvenir", "NIT 3847201015", {
    phone: "3 342 1180",
    origin: "Guarayos",
    raus: [rau("s2-r1", "RAU 7031-0872", { owner: "supplier", properties: [["Comunidad El Porvenir", "120"]] })],
    idDocument: sampleDocument("CI representante legal", "Cooperativa El Porvenir"),
  }),
  supplier("s3", "Hnos. Quiroga Vaca", "CI 5928374 SC", { phone: "760 11223", origin: "Cuatro Cañadas" }),
  supplier("s4", "Agrícola Los Troncos S.R.L.", "NIT 2093847016", {
    origin: "Los Troncos",
    raus: [rau("s4-r1", "RAU 7044-1290", { owner: { name: "Ernesto Gutiérrez Añez", taxId: "CI 4729103 SC" }, properties: [["Parcela 14", "10"]], power: true })],
  }),
  supplier("s5", "Productores Unidos Pailón", "NIT 7738291010", { phone: "3 345 6610", origin: "Pailón" }),
  supplier("s6", "Rolando Paz Céspedes", "CI 4410293 SC", {
    phone: "715 98321",
    origin: "San Julián",
    raus: [rau("s6-r1", "RAU 7020-0391", { owner: "supplier", properties: [["Chaco Paz", "18"]] })],
    idDocument: sampleDocument("CI", "Rolando Paz Céspedes"),
  }),
  supplier("s7", "Granos del Oriente S.A.", "NIT 1203948027"),
  supplier("s8", "Menonitas Colonia Río Negro", "NIT 9928374013", {
    origin: "Colonia Río Negro",
    raus: [rau("s8-r1", "RAU 7055-0007", { owner: "supplier", properties: [["Campo 7", "40"]] })],
    idDocument: sampleDocument("CI", "Menonitas Colonia Río Negro"),
  }),
];
