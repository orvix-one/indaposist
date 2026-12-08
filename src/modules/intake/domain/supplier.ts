// Ruta relativa con extensión: los tests de dominio corren con node --test, que no resuelve el alias @/.
import { normalizeTaxId } from "../../../shared/identifiers.ts";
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

/** Predio que certifica un RAU, con sus hectáreas. */
export type RauProperty = {
  id: string;
  /** Nombre de la propiedad o predio. Opcional. */
  name: string;
  /** Hectáreas certificadas, con hasta 2 decimales en formato boliviano. */
  hectares: string;
};

/**
 * Registro agropecuario de un dueño con el que trabaja el proveedor. Pertenece a un solo proveedor.
 * Puede certificar varias propiedades; la suma de sus hectáreas fija cuánto se le puede comprar (IND-02.16).
 */
export type Rau = {
  id: string;
  number: string;
  /** El dueño es el mismo proveedor: se usan sus datos y no hace falta poder. */
  ownerIsSupplier: boolean;
  /** Nombre del dueño. Se ignora si ownerIsSupplier. */
  ownerName: string;
  /** CI del dueño. Se ignora si ownerIsSupplier. */
  ownerTaxId: string;
  /** CI del dueño en digital. Si ownerIsSupplier, vale la CI del proveedor. */
  ownerIdDocument: SupplierDocument | null;
  /** RAU en digital. */
  document: SupplierDocument | null;
  /** Poder que el dueño otorga al proveedor. Opcional; se ignora si ownerIsSupplier. */
  powerOfAttorney: SupplierDocument | null;
  properties: RauProperty[];
};

export type SupplierInput = {
  name: string;
  taxId: string;
  phone: string;
  origin: string;
  raus: Rau[];
  /** CI del proveedor o de su representante legal, en digital. */
  idDocument: SupplierDocument | null;
  /** Poder cargado al proveedor antes de registrarlo por RAU, cuando no tenía RAU al que pasarlo. Se conserva para no perderlo. */
  legacyPowerOfAttorney?: SupplierDocument | null;
  active: boolean;
};
export type Supplier = SupplierInput & { id: string; createdAt: string; updatedAt: string };

export type RauField = "number" | "ownerName" | "ownerTaxId" | "properties" | `properties.${string}.hectares`;
export type RauErrors = Partial<Record<RauField, string>>;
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
  active: true,
};

const shortId = () => crypto.randomUUID().slice(0, 8);

export function newRauProperty(): RauProperty {
  return { id: `prop-${shortId()}`, name: "", hectares: "" };
}

export function newRau(): Rau {
  return {
    id: `rau-${shortId()}`,
    number: "",
    ownerIsSupplier: false,
    ownerName: "",
    ownerTaxId: "",
    ownerIdDocument: null,
    document: null,
    powerOfAttorney: null,
    properties: [newRauProperty()],
  };
}

export function rauErrorKey(rauId: string, field: RauField): SupplierField {
  return `raus.${rauId}.${field}`;
}

export { normalizeTaxId };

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

  input.raus.forEach((rau, index) => {
    const rauErrors = validateRau(rau, others, input.raus.slice(0, index));
    for (const [field, message] of Object.entries(rauErrors)) errors[rauErrorKey(rau.id, field as RauField)] = message;
  });

  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true };
}

/**
 * Errores de un RAU. `others` son los demás proveedores; `siblings`, los RAU del mismo proveedor contra los que no puede repetirse.
 * Agregar un RAU desde la boleta valida solo el nuevo, para que RAU antiguos incompletos no lo impidan.
 */
export function validateRau(rau: Rau, others: Supplier[], siblings: Rau[]): RauErrors {
  const errors: RauErrors = {};
  const number = normalizeRau(rau.number);
  if (!number) errors.number = "Ingresa el número de RAU.";
  else if (siblings.some((other) => other.id !== rau.id && normalizeRau(other.number) === number)) errors.number = "Este RAU ya está en la lista.";
  else {
    const duplicate = others.find((row) => row.raus.some((other) => normalizeRau(other.number) === number));
    if (duplicate) errors.number = `Ya está registrado para ${duplicate.name.replace(/\.$/, "")}.`;
  }

  if (!rau.ownerIsSupplier) {
    if (!rau.ownerName.trim()) errors.ownerName = "Ingresa el nombre del dueño.";
    if (!normalizeTaxId(rau.ownerTaxId)) errors.ownerTaxId = "Ingresa la CI del dueño.";
  }

  if (rau.properties.length === 0) errors.properties = "Agrega al menos una propiedad.";
  for (const property of rau.properties) {
    const key: RauField = `properties.${property.id}.hectares`;
    if (!property.hectares.trim()) errors[key] = "Ingresa las hectáreas.";
    else if (parseHectares(property.hectares) === null) errors[key] = "Usa un número mayor que cero, con hasta 2 decimales.";
  }
  return errors;
}

/**
 * Agrega un RAU a un proveedor existente (alta desde la boleta). Valida solo el nuevo, para que RAU antiguos
 * incompletos no lo impidan, y devuelve la lista limpia para guardar.
 */
export function appendRau(supplier: Supplier, rau: Rau, others: Supplier[]): { ok: true; raus: Rau[] } | { ok: false; errors: RauErrors } {
  const errors = validateRau(rau, others, supplier.raus);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, raus: cleanSupplier({ ...supplier, raus: [...supplier.raus, rau] }).raus };
}

/** Quita los errores de los campos que cambian con `patch`. `previous` son las propiedades antes del cambio. */
export function clearRauErrors(errors: RauErrors, patch: Partial<Rau>, previous: RauProperty[] = []): RauErrors {
  const next = { ...errors };
  if ("number" in patch) delete next.number;
  if ("ownerName" in patch || "ownerIsSupplier" in patch) delete next.ownerName;
  if ("ownerTaxId" in patch || "ownerIsSupplier" in patch) delete next.ownerTaxId;
  if (patch.properties) {
    delete next.properties;
    for (const property of patch.properties) {
      const before = previous.find((row) => row.id === property.id);
      if (!before || before.hectares !== property.hectares) delete next[`properties.${property.id}.hectares`];
    }
  }
  return next;
}

export function rauOwnerName(rau: Rau, supplier: Pick<SupplierInput, "name">): string {
  return (rau.ownerIsSupplier ? supplier.name : rau.ownerName).trim();
}

export function rauOwnerTaxId(rau: Rau, supplier: Pick<SupplierInput, "taxId">): string {
  return (rau.ownerIsSupplier ? supplier.taxId : rau.ownerTaxId).trim();
}

/** El dueño es otro y falta su nombre o su CI, como en los RAU convertidos de la forma anterior. Solo avisa. */
export function rauMissingOwner(rau: Rau): boolean {
  return !rau.ownerIsSupplier && (!rau.ownerName.trim() || !normalizeTaxId(rau.ownerTaxId));
}

/** El dueño es otro y no hay poder cargado. Solo avisa. */
export function rauMissingPower(rau: Rau): boolean {
  return !rau.ownerIsSupplier && rau.powerOfAttorney === null;
}

/** «RAU 7020-0145 · Juan Pérez · Las Palmas, El Cerrito», omitiendo lo que falte. */
export function rauLabel(rau: Rau, supplier: Pick<SupplierInput, "name">): string {
  const properties = rau.properties
    .map((property) => property.name.trim())
    .filter(Boolean)
    .join(", ");
  return [rau.number.trim(), rauOwnerName(rau, supplier), properties].filter(Boolean).join(" · ");
}

/** Búsqueda de un RAU por número, nombre o CI del dueño, o nombre de propiedad. */
export function matchesRau(rau: Rau, supplier: Pick<SupplierInput, "name" | "taxId">, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase("es");
  if (!needle) return true;
  const rauNeedle = normalizeRau(query);
  if (rauNeedle !== "" && normalizeRau(rau.number).includes(rauNeedle)) return true;
  if (rauOwnerName(rau, supplier).toLocaleLowerCase("es").includes(needle)) return true;
  const taxNeedle = normalizeTaxId(query);
  if (taxNeedle && normalizeTaxId(rauOwnerTaxId(rau, supplier)).includes(taxNeedle)) return true;
  return rau.properties.some((property) => property.name.toLocaleLowerCase("es").includes(needle));
}

type LegacyRau = { id: string; number?: string; property?: string; hectares?: string; document?: SupplierDocument | null };

/**
 * Convierte un proveedor guardado con la forma anterior al 8/12/2026 (un poder por proveedor, una propiedad por RAU).
 * El dueño queda vacío para que se complete; no se inventa. Idempotente.
 */
export function upgradeSupplier(raw: unknown): Supplier {
  const { powerOfAttorney, ...rest } = raw as Supplier & { powerOfAttorney?: SupplierDocument | null };
  const raus = (rest.raus ?? []).map((item): Rau => {
    if (Array.isArray((item as Rau).properties)) return item as Rau;
    const legacy = item as LegacyRau;
    return {
      id: legacy.id,
      number: legacy.number ?? "",
      ownerIsSupplier: false,
      ownerName: "",
      ownerTaxId: "",
      ownerIdDocument: null,
      document: legacy.document ?? null,
      powerOfAttorney: powerOfAttorney ?? null,
      properties: [{ id: `${legacy.id}-p1`, name: legacy.property ?? "", hectares: legacy.hectares ?? "" }],
    };
  });
  const orphan = powerOfAttorney && (rest.raus ?? []).length === 0 ? { legacyPowerOfAttorney: powerOfAttorney } : {};
  return { ...rest, ...orphan, raus };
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
    raus: input.raus.map((rau) => ({
      ...rau,
      number: tidy(rau.number),
      ownerName: tidy(rau.ownerName),
      ownerTaxId: tidy(rau.ownerTaxId),
      properties: rau.properties.map((property) => ({ ...property, name: tidy(property.name), hectares: property.hectares.trim() })),
    })),
  };
}

/** Búsqueda por nombre, NIT/CI, número de RAU o nombre y CI de sus dueños, sin distinguir mayúsculas, puntos ni guiones. */
export function matchesSupplier(supplier: Pick<SupplierInput, "name" | "taxId" | "raus">, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase("es");
  if (!needle) return true;
  if (supplier.name.toLocaleLowerCase("es").includes(needle)) return true;
  const taxNeedle = normalizeTaxId(query);
  if (taxNeedle && normalizeTaxId(supplier.taxId).includes(taxNeedle)) return true;
  const rauNeedle = normalizeRau(query);
  if (rauNeedle !== "" && supplier.raus.some((rau) => normalizeRau(rau.number).includes(rauNeedle))) return true;
  return supplier.raus.some(
    (rau) =>
      !rau.ownerIsSupplier &&
      (rau.ownerName.toLocaleLowerCase("es").includes(needle) || (taxNeedle !== "" && normalizeTaxId(rau.ownerTaxId).includes(taxNeedle))),
  );
}
