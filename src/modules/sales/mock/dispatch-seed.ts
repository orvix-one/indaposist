/* Despachos sintéticos iniciales. Los tres de Aceitera del Oriente reproducen el caso de cobro FIFO del relevamiento (Bs 5.000, 12.000 y 6.500). */

import type { Dispatch, DispatchLine } from "../domain/dispatch";

const line = (id: string, quantity: string, price: string): DispatchLine => ({ id, productId: "soy", quantity, unit: "t", price });

const confirmed = (id: string, values: Omit<Dispatch, "id" | "status" | "createdAt" | "updatedAt" | "document" | "notes"> & { notes?: string }): Dispatch => ({
  ...values,
  id,
  status: "confirmed",
  document: null,
  notes: values.notes ?? "",
  confirmedAt: `${values.dispatchedOn}T16:00:00-04:00`,
  confirmedBy: "Lucía Méndez",
  createdAt: `${values.dispatchedOn}T15:00:00-04:00`,
  updatedAt: `${values.dispatchedOn}T16:00:00-04:00`,
});

export const seedDispatches: Dispatch[] = [
  confirmed("dsp-001", { customerId: "c1", dispatchedOn: "2026-11-05", documentNumber: "REM-00141", destination: "Planta Parque Industrial", currency: "BOB", lines: [line("l1", "2", "2.500")] }),
  confirmed("dsp-002", { customerId: "c1", dispatchedOn: "2026-11-12", documentNumber: "REM-00157", destination: "Planta Parque Industrial", currency: "BOB", lines: [line("l1", "4,8", "2.500")] }),
  confirmed("dsp-003", { customerId: "c1", dispatchedOn: "2026-11-20", documentNumber: "REM-00172", destination: "Planta Parque Industrial", currency: "BOB", lines: [line("l1", "2,6", "2.500")] }),
  confirmed("dsp-004", {
    customerId: "c2",
    dispatchedOn: "2026-11-18",
    documentNumber: "FAC-2026-0310",
    destination: "San José de Chiquitos",
    currency: "USD",
    lines: [line("l1", "28,45", "345"), line("l2", "1,55", "330")],
    notes: "Segunda línea con descuento por humedad.",
  }),
  {
    id: "dsp-005",
    status: "draft",
    customerId: "c3",
    dispatchedOn: "2026-11-28",
    documentNumber: "",
    destination: "Granja Warnes",
    currency: "BOB",
    lines: [line("l1", "12", "2.420")],
    document: null,
    notes: "",
    createdAt: "2026-11-28T10:00:00-04:00",
    updatedAt: "2026-11-28T10:00:00-04:00",
  },
];
