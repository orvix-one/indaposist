/* Clientes sintéticos iniciales. */

import type { Customer } from "../domain/customer";

const at = "2026-11-01T12:00:00.000Z";
const customer = (id: string, name: string, taxId: string, extra: Partial<Customer> = {}): Customer => ({
  id,
  name,
  taxId,
  city: "",
  phone: "",
  contact: "",
  active: true,
  createdAt: at,
  updatedAt: at,
  ...extra,
});

export const seedCustomers: Customer[] = [
  customer("c1", "Aceitera del Oriente S.A.", "NIT 1020304025", { city: "Santa Cruz de la Sierra", phone: "3 336 4400", contact: "Mariela Rojas" }),
  customer("c2", "Molinos Chiquitanos S.R.L.", "NIT 4455667018", { city: "San José de Chiquitos", phone: "3 972 2210" }),
  customer("c3", "Avícola Las Lomas", "NIT 3344556011", { city: "Warnes", contact: "Jorge Suárez" }),
  customer("c4", "Exportadora Puerto Quijarro S.A.", "NIT 7788990016", { city: "Puerto Quijarro" }),
];
