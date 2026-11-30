// Ruta relativa con extensión: los tests de dominio corren con node --test, que no resuelve el alias @/.
import { parseScaled } from "../../../shared/money.ts";

/** Archivo digital de un proveedor (CI, poder o RAU). En memoria la URL es un enlace local del navegador. */
export type SupplierDocument = {
  name: string;
  kind: "pdf" | "image";
  url: string;
  sha256: string;
  sizeBytes: number;
  synthetic?: boolean;
};

/**
 * Registro agropecuario de una propiedad del proveedor. Un proveedor puede tener varios, uno por propiedad certificada.
 * Las hectáreas fijan cuánto se le puede comprar con ese RAU (IND-02.16).
 */
export type Rau = {
  id: string;
  number: string;
  /** Nombre de la propiedad o predio que certifica. */
  property: string;
  /** Hectáreas certificadas, con hasta 2 decimales en formato boliviano. */
  hectares: string;
  document: SupplierDocument | null;
};

export type SupplierInput = {
  name: string;
  taxId: string;
  phone: string;
  origin: string;
  raus: Rau[];
  /** CI del proveedor o de su representante legal, en digital. */
  idDocument: SupplierDocument | null;
  /** Poder del apoderado, cuando alguien actúa en nombre del proveedor. */
  powerOfAttorney: SupplierDocument | null;
  active: boolean;
};
export type Supplier = SupplierInput & { id: string; createdAt: string; updatedAt: string };

export type RauField = "number" | "hectares";
export type SupplierField = "name" | "taxId" | "phone" | `raus.${string}.${RauField}`;
export type SupplierErrors = Partial<Record<SupplierField, string>>;
export type SupplierValidation = { ok: true } | { ok: false; errors: SupplierErrors };

export const HECTARE_DECIMALS = 2;

export const EMPTY_SUPPLIER: SupplierInput = {
  name: "",
  taxId: "",
  phone: "",
  origin: "",
  raus: [],
  idDocument: null,
  powerOfAttorney: null,
  active: true,
};

export function rauErrorKey(rauId: string, field: RauField): SupplierField {
  return `raus.${rauId}.${field}`;
}

export function normalizeTaxId(value: string): string {
  return value.toUpperCase().replace(/[\s.\-]/g, "");
}

/** El número de RAU sin espacios, guiones ni el prefijo «RAU», para comparar. */
export function normalizeRau(value: string): string {
  return value
    .toUpperCase()
    .replace(/^\s*RAU(?![A-Z])/, "")
    .replace(/[^0-9A-Z]/g, "");
}

export function hasRau(supplier: Pick<SupplierInput, "raus">): boolean {
  return supplier.raus.some((rau) => normalizeRau(rau.number) !== "");
}

/** Hectáreas certificadas en centésimas, o null si no son válidas. */
export function parseHectares(value: string): bigint | null {
  const centi = parseScaled(value, HECTARE_DECIMALS);
  return centi === null || centi <= 0n ? null : centi;
}

export function validateSupplier(input: SupplierInput, existing: Supplier[], selfId?: string): SupplierValidation {
  const errors: SupplierErrors = {};
  const others = existing.filter((row) => row.id !== selfId);
  if (!input.name.trim()) errors.name = "Ingresa el nombre o razón social.";

  const taxId = normalizeTaxId(input.taxId);
  if (!taxId) errors.taxId = "Ingresa el NIT o CI.";
  else {
    const duplicate = others.find((row) => normalizeTaxId(row.taxId) === taxId);
    if (duplicate) errors.taxId = `Ya está registrado para ${duplicate.name.replace(/\.$/, "")}.`;
  }

  if (input.phone.trim() && !/^\+?[\d\s\-()]{6,}$/.test(input.phone.trim())) errors.phone = "Usa solo números, espacios, guiones o +.";

  const seen = new Set<string>();
  for (const rau of input.raus) {
    const number = normalizeRau(rau.number);
    if (!number) errors[rauErrorKey(rau.id, "number")] = "Ingresa el número de RAU.";
    else if (seen.has(number)) errors[rauErrorKey(rau.id, "number")] = "Este RAU ya está en la lista.";
    else {
      const duplicate = others.find((row) => row.raus.some((other) => normalizeRau(other.number) === number));
      if (duplicate) errors[rauErrorKey(rau.id, "number")] = `Ya está registrado para ${duplicate.name.replace(/\.$/, "")}.`;
    }
    seen.add(number);
    if (!rau.hectares.trim()) errors[rauErrorKey(rau.id, "hectares")] = "Ingresa las hectáreas certificadas.";
    else if (parseHectares(rau.hectares) === null) errors[rauErrorKey(rau.id, "hectares")] = "Usa un número mayor que cero, con hasta 2 decimales.";
  }

  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true };
}

/** Limpia espacios sobrantes antes de guardar. */
export function cleanSupplier(input: SupplierInput): SupplierInput {
  const tidy = (value: string) => value.trim().replace(/\s+/g, " ");
  return {
    ...input,
    name: tidy(input.name),
    taxId: tidy(input.taxId),
    phone: tidy(input.phone),
    origin: tidy(input.origin),
    raus: input.raus.map((rau) => ({ ...rau, number: tidy(rau.number), property: tidy(rau.property), hectares: rau.hectares.trim() })),
  };
}

/** Búsqueda por nombre, NIT/CI o número de RAU, sin distinguir mayúsculas, puntos ni guiones. */
export function matchesSupplier(supplier: Pick<SupplierInput, "name" | "taxId" | "raus">, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase("es");
  if (!needle) return true;
  if (supplier.name.toLocaleLowerCase("es").includes(needle)) return true;
  const taxNeedle = normalizeTaxId(query);
  if (taxNeedle && normalizeTaxId(supplier.taxId).includes(taxNeedle)) return true;
  const rauNeedle = normalizeRau(query);
  return rauNeedle !== "" && supplier.raus.some((rau) => normalizeRau(rau.number).includes(rauNeedle));
}
