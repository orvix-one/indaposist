"use client";

/* Cierre del precio de una boleta con precio abierto (IND-03.06): diálogo y nota para la boleta. */

import { Lock } from "lucide-react";
import { useState } from "react";
import { formatBusinessDate } from "@/modules/intake";
import { currencySymbol, formatMoney, parseScaled, productToCents } from "@/shared/money";
import { Alert, Button, Dialog, Field, FormGrid, Input, Textarea, formLayout } from "@/shared/ui";
import type { ClosingInput, PayableTicket } from "../domain/types";
import { todayInLaPaz } from "@/shared/dates";
import { usePayments } from "./payments-store";
import styles from "./purchasing.module.css";

const UNIT_NAMES = { t: "tonelada", kg: "kilogramo" } as const;

/** Nota del cierre vigente de una boleta, para mostrar junto al importe. */
export function ClosingNote({ ticket }: { ticket: PayableTicket }) {
  const closing = ticket.closing;
  if (!closing) return null;
  const per = `/${ticket.unit}`;
  return (
    <span className={styles.closingNote}>
      Precio cerrado el {formatBusinessDate(closing.closedOn)} por {closing.closedBy}: {formatMoney(closing.finalPriceCents, ticket.currency)}
      {per}
      {closing.bonusCents > 0n && ` + bono ${formatMoney(closing.bonusCents, ticket.currency)}${per}`} (antes {formatMoney(closing.previousPriceCents, ticket.currency)}
      {per}){closing.notes && `. ${closing.notes}`}
    </span>
  );
}

export function ClosingDialog({
  ticket,
  paidCents,
  onClose,
  onClosed,
}: {
  ticket: PayableTicket;
  paidCents: bigint;
  onClose: () => void;
  onClosed: () => void;
}) {
  const { closePrice } = usePayments();
  const [input, setInput] = useState<ClosingInput>(() => ({ finalPrice: "", bonus: "", closedOn: todayInLaPaz(), notes: "" }));
  const [errors, setErrors] = useState<Partial<Record<keyof ClosingInput | "form", string>>>({});
  const quantity = ticket.adjustment?.quantity ?? ticket.baseQuantity;
  const price = parseScaled(input.finalPrice, 2);
  const bonus = input.bonus.trim() === "" ? 0n : parseScaled(input.bonus, 2);
  const preview = quantity !== null && price !== null && bonus !== null ? productToCents(quantity, 3, price + bonus, 2) : null;
  const symbol = currencySymbol[ticket.currency];

  const patch = (values: Partial<ClosingInput>) => {
    setInput((current) => ({ ...current, ...values }));
    setErrors({});
  };

  const confirm = () => {
    const result = closePrice(ticket.id, input);
    if (result.ok) onClosed();
    else setErrors(result.errors);
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={ticket.closing ? "Corregir cierre de precio" : "Cerrar precio"}
      description={`Fija el precio final por ${UNIT_NAMES[ticket.unit]}. El importe se recalcula y el saldo descuenta lo ya pagado, incluidos los anticipos.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" leadingIcon={<Lock aria-hidden />} onClick={confirm}>
            {ticket.closing ? "Corregir cierre" : "Cerrar precio"}
          </Button>
        </>
      }
    >
      {errors.form && (
        <Alert tone="danger" title="No se pudo cerrar">
          {errors.form}
        </Alert>
      )}
      <dl className={styles.reversalSummary}>
        <dt>Precio actual</dt>
        <dd>
          {formatMoney(
            ticket.closing ? ticket.closing.finalPriceCents + ticket.closing.bonusCents : (ticket.unitPriceCents ?? 0n),
            ticket.currency,
          )}
          /{ticket.unit}
          {!ticket.closing && " (estimado)"}
        </dd>
        <dt>Importe actual</dt>
        <dd>{formatMoney(ticket.amountCents ?? 0n, ticket.currency)}</dd>
        <dt>Pagado</dt>
        <dd>{formatMoney(paidCents, ticket.currency)}</dd>
      </dl>
      <FormGrid>
        <Field label="Precio final" htmlFor="closing-price" error={errors.finalPrice} hint={`Por ${UNIT_NAMES[ticket.unit]}.`}>
          <Input
            id="closing-price"
            numeric
            inputMode="decimal"
            autoComplete="off"
            autoFocus
            leading={symbol}
            value={input.finalPrice}
            invalid={Boolean(errors.finalPrice)}
            onChange={(event) => patch({ finalPrice: event.target.value })}
          />
        </Field>
        <Field label="Bono" htmlFor="closing-bonus" optional error={errors.bonus} hint={`Por ${UNIT_NAMES[ticket.unit]}, por ejemplo por cumplimiento.`}>
          <Input
            id="closing-bonus"
            numeric
            inputMode="decimal"
            autoComplete="off"
            leading={symbol}
            placeholder="0,00"
            value={input.bonus}
            invalid={Boolean(errors.bonus)}
            onChange={(event) => patch({ bonus: event.target.value })}
          />
        </Field>
        <Field label="Fecha del cierre" htmlFor="closing-date" error={errors.closedOn}>
          <Input id="closing-date" type="date" value={input.closedOn} max={todayInLaPaz()} invalid={Boolean(errors.closedOn)} onChange={(event) => patch({ closedOn: event.target.value })} />
        </Field>
        <Field label="Observaciones" htmlFor="closing-notes" optional className={formLayout.span2}>
          <Textarea id="closing-notes" value={input.notes} onChange={(event) => patch({ notes: event.target.value })} />
        </Field>
      </FormGrid>
      <p className={preview !== null && preview < paidCents ? styles.previewWarning : styles.adjustmentFacts} aria-live="polite">
        {preview === null
          ? "Escribe el precio final para ver el nuevo importe."
          : preview < paidCents
            ? `Con este precio el importe (${formatMoney(preview, ticket.currency)}) queda por debajo de lo pagado (${formatMoney(paidCents, ticket.currency)}): no se puede cerrar así.`
            : `Nuevo importe ${formatMoney(preview, ticket.currency)}; saldo ${formatMoney(preview - paidCents, ticket.currency)}.`}
      </p>
    </Dialog>
  );
}
