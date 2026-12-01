"use client";

import { Banknote, Ban } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CURRENCIES, currencySymbol, formatMoney, parseScaled, type Currency } from "@/shared/money";
import { useUnsavedChanges } from "@/shared/use-unsaved-changes";
import {
  Alert,
  AttachmentLink,
  AttachmentSlot,
  Badge,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  Dialog,
  EmptyState,
  Field,
  FormGrid,
  Input,
  PageHeader,
  Select,
  TBody,
  THead,
  Table,
  Td,
  Th,
  Textarea,
  buttonClass,
  formLayout,
} from "@/shared/ui";
import {
  COLLECTION_METHODS,
  allocateFifo,
  fifoQueue,
  isAnnulled,
  type AnnulmentInput,
  type AnnulmentValidation,
  type Application,
  type Collection,
  type CollectionErrors,
  type CollectionInput,
  type CollectionMethod,
} from "../domain/collection";
import { CUSTOMERS_ROUTE } from "./customers-list";
import { COLLECTIONS_ROUTE, DISPATCHES_ROUTE, collectionMethodLabels, dispatchTitle, formatDate } from "./labels";
import { todayInLaPaz } from "@/shared/dates";
import { useSales } from "./sales-store";
import styles from "./sales.module.css";

/** Registro de un cobro con la vista previa de su aplicación FIFO (IND-05.01). */
export function CollectionForm({ customerId }: { customerId?: string }) {
  const router = useRouter();
  const { customers, receivables, dispatches, registerCollection } = useSales();
  const pendingIn = (id: string, currency: Currency) => fifoQueue(receivables, id, currency).reduce((sum, row) => sum + row.balanceCents, 0n);
  const initialCustomer = customers.some((row) => row.id === customerId) ? customerId! : "";
  const [initial] = useState<CollectionInput>(() => ({
    customerId: initialCustomer,
    receivedOn: todayInLaPaz(),
    amount: "",
    currency: initialCustomer && pendingIn(initialCustomer, "BOB") === 0n && pendingIn(initialCustomer, "USD") > 0n ? "USD" : "BOB",
    method: "",
    bank: "",
    reference: "",
    receipt: null,
    notes: "",
  }));
  const [input, setInput] = useState<CollectionInput>(initial);
  useUnsavedChanges(JSON.stringify(input) !== JSON.stringify(initial));
  const [errors, setErrors] = useState<CollectionErrors>({});

  const queue = input.customerId ? fifoQueue(receivables, input.customerId, input.currency) : [];
  const pending = queue.reduce((sum, row) => sum + row.balanceCents, 0n);
  const amountCents = parseScaled(input.amount, 2);
  const preview: Application[] = amountCents !== null && amountCents > 0n ? (allocateFifo(amountCents, queue) ?? []) : [];
  const appliedTo = (dispatchId: string) => preview.find((row) => row.dispatchId === dispatchId)?.appliedCents ?? 0n;
  const excess = amountCents !== null && amountCents > pending;
  const titleOf = (dispatchId: string) => {
    const dispatch = dispatches.find((row) => row.id === dispatchId);
    return dispatch ? dispatchTitle(dispatch) : dispatchId;
  };
  const customerOptions = customers.filter((row) => row.active || row.id === input.customerId).sort((a, b) => a.name.localeCompare(b.name, "es"));

  const patch = (values: Partial<CollectionInput>) => {
    setInput((current) => ({ ...current, ...values }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(values)) delete next[key as keyof CollectionErrors];
      if ("customerId" in values || "currency" in values) delete next.amount;
      delete next.form;
      return next;
    });
  };

  const submit = () => {
    const result = registerCollection(input, preview);
    if (!result.ok) return setErrors(result.errors);
    router.replace(`${COLLECTIONS_ROUTE}/${result.collection.id}?registrado=1`);
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Ventas" }, { label: "Cobros", href: COLLECTIONS_ROUTE }, { label: "Registrar" }]}
        title="Registrar cobro"
        description="El abono se aplica a los despachos pendientes del cliente en la misma moneda, del más antiguo al más nuevo."
      />
      <div className={styles.stack}>
        {errors.form && (
          <Alert tone="danger" title="No se registró el cobro">
            {errors.form}
          </Alert>
        )}
        <Card>
          <CardHeader title="Comprobante" />
          <CardBody>
            <FormGrid>
              <Field label="Cliente" htmlFor="collection-customer" error={errors.customerId} className={formLayout.span2}>
                <Select id="collection-customer" value={input.customerId} invalid={Boolean(errors.customerId)} onChange={(event) => patch({ customerId: event.target.value })}>
                  <option value="">Seleccionar…</option>
                  {customerOptions.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name} · {row.taxId}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Fecha del cobro" htmlFor="collection-date" error={errors.receivedOn}>
                <Input id="collection-date" type="date" max={todayInLaPaz()} value={input.receivedOn} invalid={Boolean(errors.receivedOn)} onChange={(event) => patch({ receivedOn: event.target.value })} />
              </Field>
              <Field label="Moneda" htmlFor="collection-currency" hint={input.customerId ? `Pendiente: ${CURRENCIES.map((currency) => formatMoney(pendingIn(input.customerId, currency), currency)).join(" · ")}` : "Solo se aplica a despachos en esta moneda."}>
                <Select id="collection-currency" value={input.currency} onChange={(event) => patch({ currency: event.target.value as Currency })}>
                  {CURRENCIES.map((currency) => (
                    <option key={currency} value={currency}>
                      {currency === "BOB" ? "Bolivianos (Bs)" : "Dólares ($us)"}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Importe" htmlFor="collection-amount" error={errors.amount}>
                <Input id="collection-amount" numeric inputMode="decimal" autoComplete="off" leading={currencySymbol[input.currency]} value={input.amount} invalid={Boolean(errors.amount)} onChange={(event) => patch({ amount: event.target.value })} />
              </Field>
              <Field label="Método" htmlFor="collection-method" error={errors.method}>
                <Select id="collection-method" value={input.method} invalid={Boolean(errors.method)} onChange={(event) => patch({ method: event.target.value as CollectionMethod })}>
                  <option value="">Seleccionar…</option>
                  {COLLECTION_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {collectionMethodLabels[method]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Banco" htmlFor="collection-bank" optional>
                <Input id="collection-bank" value={input.bank} onChange={(event) => patch({ bank: event.target.value })} />
              </Field>
              <Field label="N° de comprobante" htmlFor="collection-reference" optional hint="Transferencia, cheque o depósito.">
                <Input id="collection-reference" value={input.reference} onChange={(event) => patch({ reference: event.target.value })} />
              </Field>
              <Field label="Comprobante" htmlFor="collection-receipt" error={errors.receipt} className={formLayout.span2}>
                <AttachmentSlot id="collection-receipt" title="Adjuntar comprobante" attachment={input.receipt} onChange={(receipt) => patch({ receipt })} />
              </Field>
              <Field label="Observaciones" htmlFor="collection-notes" optional className={formLayout.span2}>
                <Textarea id="collection-notes" value={input.notes} onChange={(event) => patch({ notes: event.target.value })} />
              </Field>
            </FormGrid>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Aplicación FIFO"
            description={input.customerId ? `Saldo pendiente en ${input.currency === "BOB" ? "bolivianos" : "dólares"}: ${formatMoney(pending, input.currency)}.` : "Elige el cliente para ver sus despachos pendientes."}
          />
          {input.customerId && queue.length === 0 ? (
            <EmptyState icon={<Banknote aria-hidden />} title="Sin despachos pendientes en esta moneda" />
          ) : (
            queue.length > 0 && (
              <Table>
                <THead>
                  <tr>
                    <Th>Despacho</Th>
                    <Th>Fecha</Th>
                    <Th numeric>Saldo</Th>
                    <Th numeric>Se aplica</Th>
                    <Th numeric>Queda</Th>
                  </tr>
                </THead>
                <TBody>
                  {queue.map((row) => {
                    const applied = appliedTo(row.dispatchId);
                    return (
                      <tr key={row.dispatchId} className={styles.previewRow} data-applied={applied > 0n}>
                        <Td>{titleOf(row.dispatchId)}</Td>
                        <Td muted>{formatDate(row.dispatchedOn)}</Td>
                        <Td numeric>{formatMoney(row.balanceCents, row.currency)}</Td>
                        <Td numeric className={styles.strong}>
                          {applied > 0n ? formatMoney(applied, row.currency) : "—"}
                        </Td>
                        <Td numeric>{formatMoney(row.balanceCents - applied, row.currency)}</Td>
                      </tr>
                    );
                  })}
                </TBody>
              </Table>
            )
          )}
          {queue.length > 0 && (
            <div className={styles.totalsBar}>
              {excess ? (
                <span>El importe supera el saldo pendiente por {formatMoney(amountCents! - pending, input.currency)}: no se acepta saldo a favor.</span>
              ) : (
                <>
                  <span>
                    Se aplica: <strong>{formatMoney(amountCents ?? 0n, input.currency)}</strong> en {preview.length} despacho{preview.length === 1 ? "" : "s"}
                  </span>
                  <span>
                    Queda pendiente: <strong>{formatMoney(pending - (amountCents ?? 0n), input.currency)}</strong>
                  </span>
                </>
              )}
            </div>
          )}
          <CardFooter>
            <Link href={COLLECTIONS_ROUTE} className={buttonClass({ variant: "ghost" })}>
              Cancelar
            </Link>
            <Button variant="primary" onClick={submit}>
              Registrar cobro
            </Button>
          </CardFooter>
        </Card>
      </div>
    </>
  );
}

/** Detalle de un cobro: comprobante, aplicaciones y anulación. */
export function CollectionDetail({ collectionId, registered }: { collectionId: string; registered?: boolean }) {
  const { collections, customers, dispatches, annulCollection } = useSales();
  const [annulling, setAnnulling] = useState(false);
  const [annulled, setAnnulled] = useState(false);
  const collection = collections.find((row) => row.id === collectionId);
  const crumbs = [{ label: "Ventas" }, { label: "Cobros", href: COLLECTIONS_ROUTE }];

  if (!collection) {
    return (
      <>
        <PageHeader breadcrumbs={[...crumbs, { label: "No encontrado" }]} title="Cobro no encontrado" />
        <Card>
          <EmptyState
            icon={<Banknote aria-hidden />}
            title="Este cobro no existe"
            actions={
              <Link href={COLLECTIONS_ROUTE} className={buttonClass({ size: "sm" })}>
                Volver a cobros
              </Link>
            }
          />
        </Card>
      </>
    );
  }

  const customer = customers.find((row) => row.id === collection.customerId);
  const dispatchOf = (id: string) => dispatches.find((row) => row.id === id);

  return (
    <>
      <PageHeader
        breadcrumbs={[...crumbs, { label: formatDate(collection.receivedOn) }]}
        title={
          <span className={styles.titleRow}>
            Cobro de {formatMoney(collection.amountCents, collection.currency)}
            {isAnnulled(collection) ? (
              <Badge tone="danger" dot>
                Anulado
              </Badge>
            ) : (
              <Badge tone="success" dot>
                Vigente
              </Badge>
            )}
          </span>
        }
        description={`${customer?.name ?? "Cliente eliminado"} · ${formatDate(collection.receivedOn)}`}
        actions={
          !isAnnulled(collection) && (
            <Button leadingIcon={<Ban aria-hidden />} onClick={() => setAnnulling(true)}>
              Anular cobro
            </Button>
          )
        }
      />
      <div className={styles.stack}>
        {registered && !annulled && (
          <Alert tone="success" title="Cobro registrado">
            Se aplicó a {collection.applications.length} despacho{collection.applications.length === 1 ? "" : "s"} del más antiguo al más nuevo.
          </Alert>
        )}
        {collection.annulment && (
          <Alert tone="warning" title={`Anulado el ${formatDate(collection.annulment.annulledOn)} por ${collection.annulment.annulledBy}`}>
            {collection.annulment.reason}. Sus aplicaciones dejaron de contar y los despachos recuperaron su saldo.
          </Alert>
        )}
        <Card>
          <CardHeader title="Aplicación" description="Lo que este cobro descontó de cada despacho." />
          <Table>
            <THead>
              <tr>
                <Th>Despacho</Th>
                <Th>Fecha del despacho</Th>
                <Th numeric>Aplicado</Th>
              </tr>
            </THead>
            <TBody>
              {collection.applications.map((row) => {
                const dispatch = dispatchOf(row.dispatchId);
                return (
                  <tr key={row.dispatchId}>
                    <Td>{dispatch ? <Link href={`${DISPATCHES_ROUTE}/${dispatch.id}`}>{dispatchTitle(dispatch)}</Link> : row.dispatchId}</Td>
                    <Td muted>{formatDate(dispatch?.dispatchedOn ?? "")}</Td>
                    <Td numeric className={isAnnulled(collection) ? styles.annulledAmount : styles.strong}>
                      {formatMoney(row.appliedCents, collection.currency)}
                    </Td>
                  </tr>
                );
              })}
            </TBody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="Comprobante" />
          <CardBody>
            <dl className={styles.summary}>
              <dt>Cliente</dt>
              <dd>{customer ? <Link href={`${CUSTOMERS_ROUTE}/${customer.id}`}>{customer.name}</Link> : "Cliente eliminado"}</dd>
              <dt>Fecha</dt>
              <dd>{formatDate(collection.receivedOn)}</dd>
              <dt>Método</dt>
              <dd>{collectionMethodLabels[collection.method]}</dd>
              <dt>Banco</dt>
              <dd>{collection.bank || "—"}</dd>
              <dt>N° de comprobante</dt>
              <dd>{collection.reference || "—"}</dd>
              <dt>Comprobante</dt>
              <dd>
                <AttachmentLink attachment={collection.receipt} />
              </dd>
              <dt>Registrado</dt>
              <dd>
                {formatDate(collection.recordedAt)} por {collection.recordedBy}
              </dd>
              {collection.notes && (
                <>
                  <dt>Observaciones</dt>
                  <dd className={styles.notes}>{collection.notes}</dd>
                </>
              )}
            </dl>
          </CardBody>
        </Card>
      </div>
      {annulling && (
        <AnnulDialog
          collection={collection}
          onClose={() => setAnnulling(false)}
          onConfirm={(input) => {
            const result = annulCollection(collection.id, input);
            if (result.ok) {
              setAnnulling(false);
              setAnnulled(true);
            }
            return result;
          }}
        />
      )}
    </>
  );
}

function AnnulDialog({
  collection,
  onClose,
  onConfirm,
}: {
  collection: Collection;
  onClose: () => void;
  onConfirm: (input: AnnulmentInput) => AnnulmentValidation;
}) {
  const [input, setInput] = useState<AnnulmentInput>(() => ({ annulledOn: todayInLaPaz(), reason: "" }));
  const [errors, setErrors] = useState<Partial<Record<keyof AnnulmentInput | "form", string>>>({});
  const patch = (values: Partial<AnnulmentInput>) => {
    setInput((current) => ({ ...current, ...values }));
    setErrors({});
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Anular cobro"
      description="El cobro no se borra: queda en el historial como anulado y los despachos recuperan el saldo que había descontado."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            leadingIcon={<Ban aria-hidden />}
            onClick={() => {
              const result = onConfirm(input);
              if (!result.ok) setErrors(result.errors);
            }}
          >
            Anular cobro
          </Button>
        </>
      }
    >
      {errors.form && (
        <Alert tone="danger" title="No se pudo anular">
          {errors.form}
        </Alert>
      )}
      <dl className={styles.summary}>
        <dt>Importe</dt>
        <dd>{formatMoney(collection.amountCents, collection.currency)}</dd>
        <dt>Aplicado a</dt>
        <dd>
          {collection.applications.length} despacho{collection.applications.length === 1 ? "" : "s"}
        </dd>
      </dl>
      <Field label="Fecha de la anulación" htmlFor="annul-date" error={errors.annulledOn}>
        <Input id="annul-date" type="date" min={collection.receivedOn} max={todayInLaPaz()} value={input.annulledOn} invalid={Boolean(errors.annulledOn)} onChange={(event) => patch({ annulledOn: event.target.value })} />
      </Field>
      <Field label="Motivo" htmlFor="annul-reason" error={errors.reason} hint="Ej. cheque rechazado, cobro cargado dos veces, cliente equivocado.">
        <Textarea id="annul-reason" autoFocus value={input.reason} invalid={Boolean(errors.reason)} onChange={(event) => patch({ reason: event.target.value })} />
      </Field>
    </Dialog>
  );
}
