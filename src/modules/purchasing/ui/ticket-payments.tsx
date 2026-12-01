"use client";

import { FileText, Lock, Plus, Wallet } from "lucide-react";
import { useState } from "react";
import { currentUser } from "@/modules/access";
import { formatBusinessDate } from "@/modules/intake";
import { formatMoney, formatRate, parseScaled } from "@/shared/money";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CellStack,
  Dialog,
  EmptyState,
  TBody,
  THead,
  Table,
  Td,
  Th,
} from "@/shared/ui";
import { advanceReference, appliedTo, coversTicket, isEstimated, paymentBlocker, previewApplied } from "../domain/payments";
import type { AdjustmentInput, Obligation, Payment } from "../domain/types";
import { AdjustmentEditor, AdjustmentNote, previewAdjustedAmount } from "./adjustment";
import { obligationStatusMeta, paymentMethodLabels } from "./labels";
import { PaymentFields, usePaymentForm, useProposedGloss } from "./payment-form";
import { ClosingDialog, ClosingNote } from "./closing";
import { usePayments, type PayableRow } from "./payments-store";
import { ReversalDialog, ReversalNote, ReversedBadge } from "./reversal";
import styles from "./purchasing.module.css";

/** Sección de pagos de una boleta: resumen, historial y registro. Solo aparece en boletas aprobadas. */
export function TicketPayments({ ticketId }: { ticketId: string }) {
  const { rows, payments } = usePayments();
  const [open, setOpen] = useState(false);
  const [registered, setRegistered] = useState(false);
  const [reversing, setReversing] = useState<Payment | null>(null);
  const [reversed, setReversed] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closed, setClosed] = useState(false);
  const row = rows.find((item) => item.ticket.id === ticketId);
  if (!row || !row.payable.approved) return null;

  const { obligation, payable } = row;
  const history = payments.filter((payment) => coversTicket(payment, ticketId)).sort((a, b) => b.paidOn.localeCompare(a.paidOn) || b.recordedAt.localeCompare(a.recordedAt));
  const blocker = paymentBlocker(payable, obligation);
  const canRegister = currentUser.canRegisterPayments && !blocker;

  return (
    <Card>
      <CardHeader
        title="Pagos"
        description="Pagos totales o parciales, cada uno con su tipo de cambio."
        actions={
          <>
            {payable.priceOpen && obligation && currentUser.canRegisterPayments && (
              <Button
                size="sm"
                leadingIcon={<Lock aria-hidden />}
                onClick={() => {
                  setClosing(true);
                  setClosed(false);
                }}
              >
                {payable.closing ? "Corregir cierre" : "Cerrar precio"}
              </Button>
            )}
            {canRegister && (
              <Button
                size="sm"
                variant="primary"
                leadingIcon={<Plus aria-hidden />}
                onClick={() => {
                  setOpen(true);
                  setRegistered(false);
                  setReversed(false);
                }}
              >
                Registrar pago
              </Button>
            )}
          </>
        }
      />
      <CardBody>
        {registered && (
          <Alert tone="success" title="Pago registrado">
            {obligation?.status === "paid" ? "La boleta quedó cerrada." : "El saldo se actualizó."}
          </Alert>
        )}
        {closed && (
          <Alert tone="success" title="Precio cerrado">
            El importe y el saldo se recalcularon con el precio final.
          </Alert>
        )}
        {reversed && (
          <Alert tone="warning" title="Pago revertido">
            Quedó en el historial y dejó de contar en lo pagado. Registra el pago correcto si corresponde.
          </Alert>
        )}
        {obligation ? (
          <dl className={styles.summary}>
            <dt>{isEstimated(payable) ? "Importe estimado" : "Importe"}</dt>
            <dd>
              {formatMoney(obligation.amountCents, obligation.currency)}
              {isEstimated(payable) && <span className={styles.estimateNote}>Precio abierto: se confirma al cerrar el precio.</span>}
              <ClosingNote ticket={payable} />
              <AdjustmentNote ticket={payable} />
            </dd>
            <dt>Pagado</dt>
            <dd>{formatMoney(obligation.paidCents, obligation.currency)}</dd>
            <dt>Saldo</dt>
            <dd className={styles.strong}>{formatMoney(obligation.balanceCents, obligation.currency)}</dd>
            <dt>Estado</dt>
            <dd>
              <Badge tone={obligationStatusMeta[obligation.status].tone} dot>
                {obligationStatusMeta[obligation.status].label}
              </Badge>
            </dd>
          </dl>
        ) : (
          <Alert tone="warning" title="Sin importe">
            {blocker}
          </Alert>
        )}
      </CardBody>
      {history.length === 0 ? (
        <EmptyState icon={<Wallet aria-hidden />} title="Sin pagos registrados" description="Los pagos de esta boleta aparecerán aquí." />
      ) : (
        <Table>
          <THead>
            <tr>
              <Th>Fecha</Th>
              <Th numeric>Importe</Th>
              <Th numeric>Aplicado</Th>
              <Th>Método</Th>
              <Th>Comprobante</Th>
              <Th shrink>
                <span className="sr-only">Acciones</span>
              </Th>
            </tr>
          </THead>
          <TBody>
            {history.map((payment) => (
              <tr key={payment.id}>
                <Td>
                  <CellStack primary={formatBusinessDate(payment.paidOn)} secondary={payment.responsible} />
                  {payment.kind === "advance" && <Badge tone="info">Anticipo</Badge>}
                  <ReversedBadge payment={payment} />
                </Td>
                <Td numeric className={payment.reversal ? styles.reversedAmount : undefined}>
                  <CellStack primary={formatMoney(payment.amountCents, payment.currency)} secondary={`T. c. ${formatRate(payment.rate)}`} />
                </Td>
                <Td numeric className={payment.reversal ? styles.reversedAmount : styles.strong}>
                  <CellStack
                    primary={formatMoney(appliedTo(payment, ticketId), payable.currency)}
                    secondary={payment.allocations.length > 1 ? `de un pago a ${payment.allocations.length} boletas` : undefined}
                  />
                </Td>
                <Td>
                  <CellStack primary={paymentMethodLabels[payment.method]} secondary={`${payment.bank} · ${payment.account}`} />
                  <span className={styles.gloss}>{payment.gloss}</span>
                  <ReversalNote payment={payment} />
                </Td>
                <Td>
                  <a href={payment.receipt.url} target="_blank" rel="noreferrer" className={styles.receiptLink} title={payment.receipt.name}>
                    <FileText aria-hidden />
                    Ver
                  </a>
                </Td>
                <Td shrink>
                  {!payment.reversal && currentUser.canReversePayments && (
                    <Button size="sm" variant="ghost" onClick={() => setReversing(payment)}>
                      Revertir
                    </Button>
                  )}
                </Td>
              </tr>
            ))}
          </TBody>
        </Table>
      )}
      {closing && obligation && (
        <ClosingDialog
          ticket={payable}
          paidCents={obligation.paidCents}
          onClose={() => setClosing(false)}
          onClosed={() => {
            setClosing(false);
            setClosed(true);
          }}
        />
      )}
      {reversing && (
        <ReversalDialog
          payment={reversing}
          onClose={() => setReversing(null)}
          onReversed={() => {
            setReversing(null);
            setRegistered(false);
            setReversed(true);
          }}
        />
      )}
      {open && obligation && (
        <PaymentDialog
          row={row}
          obligation={obligation}
          onClose={() => setOpen(false)}
          onRegistered={() => {
            setOpen(false);
            setRegistered(true);
          }}
        />
      )}
    </Card>
  );
}

function PaymentDialog({
  row,
  obligation,
  onClose,
  onRegistered,
}: {
  row: PayableRow;
  obligation: Obligation;
  onClose: () => void;
  onRegistered: () => void;
}) {
  const { registerPayment } = usePayments();
  const propose = useProposedGloss();
  const initialKind = isEstimated(row.payable) ? "advance" : "payment";
  const { input, patch, errors, setErrors } = usePaymentForm(obligation.currency, propose([row], initialKind), initialKind);
  const reference = isEstimated(row.payable) ? advanceReference(row.payable) : null;
  const [adjust, setAdjust] = useState<AdjustmentInput | null>(null);
  const [adjustErrors, setAdjustErrors] = useState<Partial<Record<keyof AdjustmentInput, string>>>({});
  // Con un ajuste válido, el saldo y la glosa propuesta usan el importe recalculado.
  const adjustedAmount = previewAdjustedAmount(row.payable, adjust);
  const balance = adjustedAmount === null ? obligation.balanceCents : adjustedAmount - obligation.paidCents;
  const rowWith = (draft: AdjustmentInput | null): PayableRow => {
    const amount = previewAdjustedAmount(row.payable, draft);
    if (amount === null || !draft) return row;
    return { ...row, payable: { ...row.payable, amountCents: amount, loadGrams: (parseScaled(draft.quantity, 3) ?? 0n) * (row.payable.unit === "t" ? 1000n : 1n) } };
  };
  const glossRow = rowWith(adjust);

  const submit = () => {
    const result = registerPayment([row.ticket.id], input, undefined, adjust ? { [row.ticket.id]: adjust } : undefined);
    if (result.ok) onRegistered();
    else {
      setErrors(result.errors);
      setAdjustErrors(result.adjustmentErrors?.[row.ticket.id] ?? {});
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Registrar pago"
      description={`Saldo pendiente: ${formatMoney(balance, obligation.currency)}${adjustedAmount !== null ? " con el ajuste" : ""}. Todos los campos son obligatorios salvo las observaciones.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={submit}>
            Registrar pago
          </Button>
        </>
      }
    >
      {errors.form && (
        <Alert tone="danger" title="No se pudo registrar">
          {errors.form}
        </Alert>
      )}
      <AdjustmentEditor
        ticket={row.payable}
        draft={adjust}
        errors={adjustErrors}
        onChange={(draft) => {
          // La glosa sigue al ajuste mientras nadie la haya editado a mano.
          if (input.gloss === propose([glossRow], input.kind)) patch({ gloss: propose([rowWith(draft)], input.kind) });
          setAdjust(draft);
          setAdjustErrors({});
        }}
      />
      <PaymentFields
        input={input}
        patch={patch}
        errors={errors}
        applied={previewApplied(input, obligation)}
        limitCents={balance}
        targetCurrency={obligation.currency}
        target="la boleta"
        onRegenerateGloss={() => patch({ gloss: propose([glossRow], input.kind) })}
        onKindChange={(kind) => patch({ gloss: propose([glossRow], kind) })}
        advanceHint={
          reference
            ? `Referencia: 40–60 % del importe estimado, de ${formatMoney(reference.min, obligation.currency)} a ${formatMoney(reference.max, obligation.currency)}.`
            : undefined
        }
      />
    </Dialog>
  );
}
