/* Clientes de ventas (IND-04.01). Son registros independientes de los proveedores aunque compartan NIT. */

// Ruta relativa con extensión: los tests de dominio corren con node --test, que no resuelve el alias @/.
import { normalizeTaxId } from "../../../shared/identifiers.ts";

export type CustomerInput = {
  name: string;
  taxId: string;
  city: string;
  phone: string;
  /** Persona de contacto para despachos y cobros. */
  contact: string;
  active: boolean;
};
export type Customer = CustomerInput & { id: string; createdAt: string; updatedAt: string };
export type CustomerField = "name" | "taxId" | "phone";
export type CustomerErrors = Partial<Record<CustomerField, string>>;
export type CustomerValidation = { ok: true } | { ok: false; errors: CustomerErrors };

export const EMPTY_CUSTOMER: CustomerInput = { name: "", taxId: "", city: "", phone: "", contact: "", active: true };

export { normalizeTaxId };

export function validateCustomer(input: CustomerInput, existing: Customer[], selfId?: string): CustomerValidation {
  const errors: CustomerErrors = {};
  const others = existing.filter((row) => row.id !== selfId);
  if (!input.name.trim()) errors.name = "Ingresa el nombre o razón social.";

  const taxId = normalizeTaxId(input.taxId);
  if (!taxId) errors.taxId = "Ingresa el NIT o CI.";
  else {
    const duplicate = others.find((row) => normalizeTaxId(row.taxId) === taxId);
    if (duplicate) errors.taxId = `Ya está registrado para ${duplicate.name.replace(/\.$/, "")}.`;
  }

  if (input.phone.trim() && !/^\+?[\d\s\-()]{6,}$/.test(input.phone.trim())) errors.phone = "Usa solo números, espacios, guiones o +.";

  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true };
}

/** Limpia espacios sobrantes antes de guardar. */
export function cleanCustomer(input: CustomerInput): CustomerInput {
  const tidy = (value: string) => value.trim().replace(/\s+/g, " ");
  return { ...input, name: tidy(input.name), taxId: tidy(input.taxId), city: tidy(input.city), phone: tidy(input.phone), contact: tidy(input.contact) };
}

/** Búsqueda por nombre, NIT/CI o ciudad, sin distinguir mayúsculas, puntos ni guiones. */
export function matchesCustomer(customer: Pick<CustomerInput, "name" | "taxId" | "city">, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase("es");
  if (!needle) return true;
  if (customer.name.toLocaleLowerCase("es").includes(needle)) return true;
  if (customer.city.toLocaleLowerCase("es").includes(needle)) return true;
  const taxNeedle = normalizeTaxId(query);
  return taxNeedle !== "" && normalizeTaxId(customer.taxId).includes(taxNeedle);
}
