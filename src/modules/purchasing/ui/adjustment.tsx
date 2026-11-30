"use client";

/* Ajuste excepcional del líquido pagable al pagar (IND-03.07): editor y nota para los listados. */

import { ArrowUpToLine } from "lucide-react";
import { formatBusinessDate } from "@/modules/intake";
import { formatMoney, formatScaled, parseScaled, productToCents } from "@/shared/money";
import { Button, Field, Input, Switch, Textarea, cx } from "@/shared/ui";
import { effectivePrice } from "../domain/payments";
import type { AdjustmentInput, PayableTicket } from "../domain/types";
import styles from "./purchasing.module.css";

const quantityText = (value: bigint | null, unit: string) => (value === null ? "—" : `${formatScaled(value, 3, 0)} ${unit}`);

/** Importe que quedaría con el ajuste escrito, si el valor es válido y está en rango. */
export function previewAdjustedAmount(ticket: PayableTicket, draft: AdjustmentInput | null): bigint | null {
  const price = effectivePrice(ticket);
  if (!draft || price === null || ticket.baseQuantity === null || ticket.netQuantity === null) return null;
  const quantity = parseScaled(draft.quantity, 3);
  if (quantity === null || quantity < ticket.baseQuantity || quantity > ticket.netQuantity) return null;
  return productToCents(quantity, 3, price, 2);
}

/** Nota del ajuste vigente de una boleta, para mostrar junto al importe. */
export function AdjustmentNote({ ticket }: { ticket: PayableTicket }) {
  const adjustment = ticket.adjustment;
  if (!adjustment) return null;
  return (
    <span className={styles.adjustmentNote}>
      Líquido pagable ajustado a {quantityText(adjustment.quantity, ticket.unit)} (boleta: {quantityText(ticket.baseQuantity, ticket.unit)}) por {adjustment.adjustedBy} el{" "}
      {formatBusinessDate(adjustment.recordedAt.slice(0, 10))}: {adjustment.reason}
    </span>
  );
}

export function AdjustmentEditor({
  ticket,
  draft,
  onChange,
  errors = {},
  toggle = true,
}: {
  /** La boleta con su ajuste vigente. */
  ticket: PayableTicket;
  draft: AdjustmentInput | null;
  onChange: (draft: AdjustmentInput | null) => void;
  errors?: Partial<Record<keyof AdjustmentInput, string>>;
  /** Si muestra el interruptor para activar el ajuste. */
  toggle?: boolean;
}) {
  const current = ticket.adjustment?.quantity ?? ticket.baseQuantity;
  const discount = ticket.netQuantity !== null && ticket.baseQuantity !== null ? ticket.netQuantity - ticket.baseQuantity : null;
  const preview = previewAdjustedAmount(ticket, draft);
  const unavailable = ticket.unitPriceCents === null || ticket.baseQuantity === null || ticket.netQuantity === null || discount === null || discount <= 0n;

  return (
    <div className={styles.adjustmentBox}>
      {toggle && (
        <Switch
          label="Ajustar el líquido pagable"
          description="Excepción: quita o reduce el descuento por calidad de esta boleta al pagarla."
          checked={draft !== null}
          disabled={unavailable}
          onChange={(event) => onChange(event.target.checked ? { quantity: formatScaled(current ?? 0n, 3, 0), reason: "" } : null)}
        />
      )}
      {unavailable && <p className={styles.adjustmentFacts}>Esta boleta no tiene descuento que ajustar.</p>}
      {draft && !unavailable && (
        <>
          <p className={styles.adjustmentFacts}>
            Carga registrada {quantityText(ticket.baseQuantity, ticket.unit)} · Neto {quantityText(ticket.netQuantity, ticket.unit)} · Descuento{" "}
            {quantityText(discount, ticket.unit)}
            {ticket.adjustment && ` · Ajustado hoy a ${quantityText(ticket.adjustment.quantity, ticket.unit)}`}
          </p>
          <div className={styles.adjustmentGrid}>
            <Field
              label="Líquido pagable"
              htmlFor={`adjust-${ticket.id}`}
              error={errors.quantity}
              hint={
                <Button size="sm" variant="ghost" leadingIcon={<ArrowUpToLine aria-hidden />} onClick={() => onChange({ ...draft, quantity: formatScaled(ticket.netQuantity!, 3, 0) })}>
                  Quitar todo el descuento
                </Button>
              }
            >
              <Input
                id={`adjust-${ticket.id}`}
                numeric
                inputMode="decimal"
                autoComplete="off"
                trailing={ticket.unit}
                value={draft.quantity}
                invalid={Boolean(errors.quantity)}
                onChange={(event) => onChange({ ...draft, quantity: event.target.value })}
              />
            </Field>
            <Field label="Motivo" htmlFor={`adjust-reason-${ticket.id}`} error={errors.reason}>
              <Textarea
                id={`adjust-reason-${ticket.id}`}
                placeholder="Ej. afinidad con el proveedor, cumplimiento de entregas."
                value={draft.reason}
                invalid={Boolean(errors.reason)}
                onChange={(event) => onChange({ ...draft, reason: event.target.value })}
              />
            </Field>
          </div>
          <p className={cx(styles.adjustmentFacts, styles.strong)} aria-live="polite">
            {preview === null
              ? `Escribe un valor entre ${quantityText(ticket.baseQuantity, ticket.unit)} y ${quantityText(ticket.netQuantity, ticket.unit)}.`
              : `Nuevo importe ${formatMoney(preview, ticket.currency)} (según boleta ${formatMoney(ticket.baseAmountCents ?? 0n, ticket.currency)}).`}
          </p>
        </>
      )}
    </div>
  );
}
