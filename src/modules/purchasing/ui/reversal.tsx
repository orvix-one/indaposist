"use client";

/* Reversión de un pago (IND-03.05): diálogo para revertirlo y marca de «Revertido» para los listados. */

import { RotateCcw } from "lucide-react";
import { Fragment, useState } from "react";
import { formatBusinessDate, useTickets } from "@/modules/intake";
import { formatMoney } from "@/shared/money";
import { Alert, Badge, Button, Dialog, Field, Input, Textarea } from "@/shared/ui";
import type { Payment, ReversalInput } from "../domain/types";
import { todayInLaPaz } from "@/shared/dates";
import { usePayments } from "./payments-store";
import styles from "./purchasing.module.css";

/** Texto corto de una reversión para mostrar debajo del pago. */
export function ReversalNote({ payment }: { payment: Payment }) {
  if (!payment.reversal) return null;
  return (
    <span className={styles.reversalNote}>
      Revertido el {formatBusinessDate(payment.reversal.reversedOn)} por {payment.reversal.reversedBy}: {payment.reversal.reason}
    </span>
  );
}

export function ReversedBadge({ payment }: { payment: Payment }) {
  return payment.reversal ? (
    <Badge tone="danger" dot>
      Revertido
    </Badge>
  ) : null;
}

export function ReversalDialog({ payment, onClose, onReversed }: { payment: Payment; onClose: () => void; onReversed: () => void }) {
  const { reversePayment } = usePayments();
  const tickets = useTickets();
  const [input, setInput] = useState<ReversalInput>(() => ({ reversedOn: todayInLaPaz(), reason: "" }));
  const [errors, setErrors] = useState<Partial<Record<keyof ReversalInput | "form", string>>>({});
  const codes = payment.allocations.map(({ ticketId, appliedCents }) => ({
    code: tickets.find((ticket) => ticket.id === ticketId)?.code ?? ticketId,
    appliedCents,
  }));

  const patch = (values: Partial<ReversalInput>) => {
    setInput((current) => ({ ...current, ...values }));
    setErrors({});
  };

  const confirm = () => {
    const result = reversePayment(payment.id, input);
    if (result.ok) onReversed();
    else setErrors(result.errors);
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Revertir pago"
      description="El pago no se borra: queda en el historial marcado como revertido y deja de contar en lo pagado. Después registra el pago correcto."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="danger" leadingIcon={<RotateCcw aria-hidden />} onClick={confirm}>
            Revertir pago
          </Button>
        </>
      }
    >
      {errors.form && (
        <Alert tone="danger" title="No se pudo revertir">
          {errors.form}
        </Alert>
      )}
      {codes.length > 1 && (
        <Alert tone="warning" title={`El comprobante cubre ${codes.length} boletas`}>
          La reversión devuelve a cada una lo que se le había aplicado.
        </Alert>
      )}
      <dl className={styles.reversalSummary}>
        <dt>Pago del</dt>
        <dd>{formatBusinessDate(payment.paidOn)}</dd>
        <dt>Importe</dt>
        <dd>{formatMoney(payment.amountCents, payment.currency)}</dd>
        {codes.map(({ code, appliedCents }) => (
          <Fragment key={code}>
            <dt>{code}</dt>
            <dd>{formatMoney(appliedCents, payment.ticketCurrency)} aplicados</dd>
          </Fragment>
        ))}
      </dl>
      <Field label="Fecha de la reversión" htmlFor="reversal-date" error={errors.reversedOn}>
        <Input
          id="reversal-date"
          type="date"
          value={input.reversedOn}
          min={payment.paidOn}
          max={todayInLaPaz()}
          invalid={Boolean(errors.reversedOn)}
          onChange={(event) => patch({ reversedOn: event.target.value })}
        />
      </Field>
      <Field label="Motivo" htmlFor="reversal-reason" error={errors.reason} hint="Ej. transferencia devuelta por el banco, pago cargado dos veces, monto equivocado.">
        <Textarea id="reversal-reason" autoFocus value={input.reason} invalid={Boolean(errors.reason)} onChange={(event) => patch({ reason: event.target.value })} />
      </Field>
    </Dialog>
  );
}
