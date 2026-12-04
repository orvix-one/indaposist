import type { Tone } from "@/shared/ui";
import type { ObligationStatus, PaymentMethod } from "../domain/types";

/** `short` es la etiqueta del listado de boletas, junto al estado de la boleta. */
export const obligationStatusMeta: Record<ObligationStatus, { label: string; short: string; tone: Tone }> = {
  pending: { label: "Abierta · sin pagos", short: "Sin pagar", tone: "warning" },
  partial: { label: "Abierta · pago parcial", short: "Pago parcial", tone: "info" },
  paid: { label: "Cerrada · pagada", short: "Pagada", tone: "success" },
};

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  transfer: "Transferencia bancaria",
  qr: "QR",
  check: "Cheque",
  deposit: "Depósito bancario",
  other: "Otro",
};
