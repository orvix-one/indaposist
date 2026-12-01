"use client";

import { ArrowLeft, CircleCheck, Wallet } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useCatalogs } from "@/modules/catalogs";
import { formatBusinessDate, useSuppliers } from "@/modules/intake";
import { convertCents, formatMoney, formatScaled, parseScaled, RATE_DECIMALS } from "@/shared/money";
import {
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  CellStack,
  Dialog,
  EmptyState,
  Input,
  Mono,
  PageHeader,
  TBody,
  THead,
  Table,
  Td,
  Th,
  buttonClass,
} from "@/shared/ui";
import { allocateOldestFirst, appliedTo, batchBlocker, isEstimated, previewApplied, sortForAllocation } from "../domain/payments";
import type { AdjustmentInput, Payment } from "../domain/types";
import { AdjustmentEditor, AdjustmentNote, previewAdjustedAmount } from "./adjustment";
import { PaymentFields, usePaymentForm, useProposedGloss } from "./payment-form";
import { usePayments, type AdjustmentErrors, type PayableRow } from "./payments-store";
import styles from "./purchasing.module.css";

type Row = PayableRow & { obligation: NonNullable<PayableRow["obligation"]> };

/** Un comprobante para varias boletas del mismo proveedor, unidad y moneda (IND-03.04). */
export function BatchPaymentPage({ ticketIds }: { ticketIds: string[] }) {
  const { rows } = usePayments();
  // Se fija la selección al abrir: después de pagar, las boletas siguen en pantalla aunque queden cerradas.
  const [ids] = useState(ticketIds);
  const selected = useMemo(() => ids.map((id) => rows.find((row) => row.ticket.id === id)).filter((row): row is PayableRow => Boolean(row)), [ids, rows]);
  const [done, setDone] = useState<Payment | null>(null);
  const blocker = selected.length !== ids.length ? "Alguna boleta ya no existe." : batchBlocker(selected.map((row) => ({ ticket: row.payable, obligation: row.obligation })));

  const header = (
    <PageHeader
      breadcrumbs={[{ label: "Compras" }, { label: "Pagos", href: "/pagos" }, { label: "Registrar pago" }]}
      title={`Registrar un pago de ${ids.length} ${ids.length === 1 ? "boleta" : "boletas"}`}
      description="Un comprobante que cubre varias boletas. El importe se reparte de la más antigua a la más nueva; puedes ajustarlo antes de confirmar."
    />
  );

  if (blocker && !done) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={<Wallet aria-hidden />}
            title="No se pueden pagar juntas"
            description={blocker}
            actions={
              <Link href="/pagos" className={buttonClass({ size: "sm" })}>
                Volver a pagos
              </Link>
            }
          />
        </Card>
      </>
    );
  }

  return (
    <>
      {header}
      <BatchForm rows={selected as Row[]} done={done} onDone={setDone} />
    </>
  );
}

function BatchForm({ rows, done, onDone }: { rows: Row[]; done: Payment | null; onDone: (payment: Payment) => void }) {
  const { registerPayment } = usePayments();
  const { suppliers } = useSuppliers();
  const { units } = useCatalogs();
  const propose = useProposedGloss();
  const sorted = useMemo(() => sortForAllocation(rows.map((row) => ({ ...row, ticket: row.payable, row }))).map((item) => item.row), [rows]);
  const currency = sorted[0].payable.currency;
  const initialKind = sorted.every((row) => isEstimated(row.payable)) ? "advance" : "payment";
  const { input, patch, errors, setErrors } = usePaymentForm(currency, propose(sorted, initialKind), initialKind);
  const [manual, setManual] = useState<Record<string, string> | null>(null);
  const [allocationErrors, setAllocationErrors] = useState<Record<string, string>>({});
  // Ajustes del líquido pagable que se registran junto con el pago (IND-03.07).
  const [drafts, setDrafts] = useState<Record<string, AdjustmentInput>>({});
  const [adjustErrors, setAdjustErrors] = useState<AdjustmentErrors>({});
  const [editing, setEditing] = useState<Row | null>(null);
  // Vista previa con los ajustes escritos: importe y saldo recalculados.
  const orderedWith = (pending: Record<string, AdjustmentInput>): Row[] => sorted.map((row) => {
    const draft = done ? null : (pending[row.ticket.id] ?? null);
    const amount = previewAdjustedAmount(row.payable, draft);
    if (amount === null || !draft) return row;
    return {
      ...row,
      payable: { ...row.payable, amountCents: amount, loadGrams: (parseScaled(draft.quantity, 3) ?? 0n) * (row.payable.unit === "t" ? 1000n : 1n) },
      obligation: { ...row.obligation, amountCents: amount, balanceCents: amount - row.obligation.paidCents },
    };
  });
  const ordered = orderedWith(drafts);

  const entries = ordered.map((row) => ({ ticket: row.payable, obligation: row.obligation }));
  // Ya registrado, los saldos vivos incluyen el pago: se muestra el saldo previo y lo aplicado de verdad.
  const balanceBefore = (row: Row) => row.obligation.balanceCents + (done ? appliedTo(done, row.ticket.id) : 0n);
  const totalBalance = ordered.reduce((sum, row) => sum + balanceBefore(row), 0n);
  const applied = previewApplied(input, { currency });
  const auto = allocateOldestFirst(applied ?? 0n, entries);
  const assignedOf = (ticketId: string): bigint | null => {
    if (done) return appliedTo(done, ticketId);
    if (!manual) return auto.find((item) => item.ticketId === ticketId)?.appliedCents ?? 0n;
    const raw = manual[ticketId] ?? "";
    return raw.trim() === "" ? 0n : parseScaled(raw, 2);
  };
  const assignedTotal = ordered.reduce((sum, row) => sum + (assignedOf(row.ticket.id) ?? 0n), 0n);
  const supplier = suppliers.find((row) => row.id === ordered[0].ticket.fields.supplierId);
  const unit = units.find((row) => row.id === ordered[0].payable.unitId);

  const startManual = () => setManual(Object.fromEntries(auto.map((item) => [item.ticketId, formatScaled(item.appliedCents, 2)])));

  const fillFullBalance = () => {
    if (input.currency === currency) return patch({ amount: formatScaled(totalBalance, 2) });
    const rate = parseScaled(input.rate, RATE_DECIMALS);
    if (!rate) return setErrors((current) => ({ ...current, rate: "Indica primero el tipo de cambio." }));
    patch({ amount: formatScaled(convertCents(totalBalance, currency, input.currency, rate), 2) });
  };

  const submit = () => {
    const result = registerPayment(
      ordered.map((row) => row.ticket.id),
      input,
      manual ?? undefined,
      Object.keys(drafts).length > 0 ? drafts : undefined,
    );
    if (result.ok) {
      setDrafts({});
      onDone(result.payment);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setErrors(result.errors);
    setAllocationErrors(result.allocationErrors);
    setAdjustErrors(result.adjustmentErrors ?? {});
  };

  return (
    <div className={styles.batchLayout}>
      {done && (
        <Alert
          tone="success"
          title="Pago registrado"
          actions={
            <Link href="/pagos" className={buttonClass({ size: "sm" })}>
              Volver a pagos
            </Link>
          }
        >
          Se aplicaron {formatMoney(done.appliedCents, currency)} a {done.allocations.length} {done.allocations.length === 1 ? "boleta" : "boletas"}.
        </Alert>
      )}
      {errors.form && (
        <Alert tone="danger" title="No se pudo registrar">
          {errors.form}
        </Alert>
      )}

      <Card>
        <CardHeader
          title="Boletas"
          description={[supplier?.name, unit?.name, currency === "BOB" ? "Bolivianos" : "Dólares"].filter(Boolean).join(" · ")}
          actions={
            !done &&
            (manual ? (
              <Button size="sm" variant="ghost" onClick={() => setManual(null)}>
                Repartir de la más antigua
              </Button>
            ) : (
              <Button size="sm" variant="ghost" onClick={startManual} disabled={applied === null}>
                Ajustar montos a mano
              </Button>
            ))
          }
        />
        <Table>
          <THead>
            <tr>
              <Th>N° boleta</Th>
              <Th>Llegada</Th>
              <Th numeric>Importe</Th>
              <Th numeric>{done ? "Saldo previo" : "Saldo"}</Th>
              <Th numeric>{done ? "Aplicado" : "A aplicar"}</Th>
              <Th numeric>Queda</Th>
            </tr>
          </THead>
          <TBody>
            {ordered.map((row) => {
              const assigned = assignedOf(row.ticket.id);
              const error = allocationErrors[row.ticket.id];
              return (
                <tr key={row.ticket.id}>
                  <Td>
                    <CellStack
                      primary={
                        <Link href={`/boletas/${row.ticket.id}`} className={styles.rowLink}>
                          <Mono>{row.ticket.code}</Mono>
                        </Link>
                      }
                      secondary={row.ticket.fields.scaleTicket ? `Tiquete ${row.ticket.fields.scaleTicket}` : undefined}
                    />
                    {drafts[row.ticket.id] && !done ? (
                      <span className={styles.adjustmentNote}>
                        Líquido pagable a {drafts[row.ticket.id].quantity} {row.payable.unit}: {drafts[row.ticket.id].reason || "falta el motivo"}
                      </span>
                    ) : (
                      <AdjustmentNote ticket={row.payable} />
                    )}
                    {Object.keys(adjustErrors[row.ticket.id] ?? {}).length > 0 && <span className={styles.allocationError}>Revisa el ajuste de esta boleta.</span>}
                    {!done && (
                      <Button size="sm" variant="ghost" onClick={() => setEditing(row)}>
                        {drafts[row.ticket.id] ? "Editar ajuste" : "Ajustar líquido"}
                      </Button>
                    )}
                  </Td>
                  <Td muted>{formatBusinessDate(row.ticket.fields.officeArrivalDate)}</Td>
                  <Td numeric>{formatMoney(row.obligation.amountCents, currency)}</Td>
                  <Td numeric>{formatMoney(balanceBefore(row), currency)}</Td>
                  <Td numeric>
                    {manual && !done ? (
                      <Input
                        controlSize="sm"
                        numeric
                        inputMode="decimal"
                        aria-label={`Monto para ${row.ticket.code}`}
                        className={styles.allocationInput}
                        value={manual[row.ticket.id] ?? ""}
                        invalid={Boolean(error)}
                        title={error}
                        onChange={(event) => {
                          setManual((current) => ({ ...current, [row.ticket.id]: event.target.value }));
                          setAllocationErrors((current) => ({ ...current, [row.ticket.id]: "" }));
                          setErrors((current) => ({ ...current, form: undefined }));
                        }}
                      />
                    ) : (
                      <span className={styles.strong}>{assigned === null ? "—" : formatMoney(assigned, currency)}</span>
                    )}
                    {error && <span className={styles.allocationError}>{error}</span>}
                  </Td>
                  <Td numeric muted>
                    {assigned === null ? "—" : formatMoney(balanceBefore(row) - assigned, currency)}
                  </Td>
                </tr>
              );
            })}
            <tr className={styles.totalRow}>
              <Td>Total</Td>
              <Td />
              <Td numeric>{formatMoney(ordered.reduce((sum, row) => sum + row.obligation.amountCents, 0n), currency)}</Td>
              <Td numeric>{formatMoney(totalBalance, currency)}</Td>
              <Td numeric className={styles.strong}>
                {formatMoney(assignedTotal, currency)}
                {!done && applied !== null && assignedTotal !== applied && <span className={styles.allocationError}>Debe sumar {formatMoney(applied, currency)}</span>}
              </Td>
              <Td numeric muted>
                {formatMoney(totalBalance - assignedTotal, currency)}
              </Td>
            </tr>
          </TBody>
        </Table>
      </Card>

      {!done && (
        <Card>
          <CardHeader
            title="Comprobante"
            description="Todos los campos son obligatorios salvo las observaciones."
            actions={
              <Button size="sm" variant="ghost" onClick={fillFullBalance}>
                Pagar el saldo completo
              </Button>
            }
          />
          <CardBody>
            <PaymentFields
              input={input}
              patch={patch}
              errors={errors}
              applied={applied}
              limitCents={totalBalance}
              targetCurrency={currency}
              target={`las ${ordered.length} boletas`}
              onRegenerateGloss={() => patch({ gloss: propose(ordered, input.kind) })}
              onKindChange={(kind) => patch({ gloss: propose(ordered, kind) })}
            />
          </CardBody>
        </Card>
      )}

      {editing && (
        <AdjustmentDialog
          row={sorted.find((row) => row.ticket.id === editing.ticket.id) ?? editing}
          initial={drafts[editing.ticket.id] ?? null}
          errors={adjustErrors[editing.ticket.id]}
          onClose={() => setEditing(null)}
          onSave={(draft) => {
            const next = { ...drafts };
            if (draft) next[editing.ticket.id] = draft;
            else delete next[editing.ticket.id];
            // La glosa sigue al ajuste mientras nadie la haya editado a mano.
            if (input.gloss === propose(ordered, input.kind)) patch({ gloss: propose(orderedWith(next), input.kind) });
            setDrafts(next);
            setAdjustErrors((current) => {
              const next = { ...current };
              delete next[editing.ticket.id];
              return next;
            });
            setManual(null);
            setEditing(null);
          }}
        />
      )}

      <div className={styles.batchActions}>
        <Link href="/pagos" className={buttonClass({ variant: "ghost" })}>
          <ArrowLeft aria-hidden />
          {done ? "Volver a pagos" : "Cancelar"}
        </Link>
        {!done && (
          <Button variant="primary" leadingIcon={<CircleCheck aria-hidden />} onClick={submit}>
            Registrar pago
          </Button>
        )}
      </div>
    </div>
  );
}

function AdjustmentDialog({
  row,
  initial,
  errors,
  onClose,
  onSave,
}: {
  row: Row;
  initial: AdjustmentInput | null;
  errors?: Partial<Record<keyof AdjustmentInput, string>>;
  onClose: () => void;
  onSave: (draft: AdjustmentInput | null) => void;
}) {
  const [draft, setDraft] = useState<AdjustmentInput | null>(
    () => initial ?? { quantity: formatScaled(row.payable.adjustment?.quantity ?? row.payable.baseQuantity ?? 0n, 3, 0), reason: "" },
  );
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Ajustar líquido pagable · ${row.ticket.code}`}
      description="Excepción que se registra con el pago: quita o reduce el descuento por calidad de esta boleta."
      footer={
        <>
          {initial && (
            <Button variant="ghost" onClick={() => onSave(null)}>
              Quitar ajuste
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => onSave(draft)} disabled={!draft}>
            Usar este ajuste
          </Button>
        </>
      }
    >
      <AdjustmentEditor ticket={row.payable} draft={draft} onChange={setDraft} errors={errors} toggle={false} />
    </Dialog>
  );
}
