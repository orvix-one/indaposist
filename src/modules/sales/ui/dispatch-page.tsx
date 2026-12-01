"use client";

import { Banknote, CircleCheck, Plus, Trash2, Truck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCatalogs } from "@/modules/catalogs";
import { useUnsavedChanges } from "@/shared/use-unsaved-changes";
import { CURRENCIES, currencySymbol, formatMoney, parseScaled, type Currency } from "@/shared/money";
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
  DISPATCH_UNITS,
  PRICE_DECIMALS,
  dispatchTotals,
  emptyDispatch,
  emptyLine,
  lineAmountCents,
  lineErrorKey,
  type Dispatch,
  type DispatchErrors,
  type DispatchInput,
  type DispatchLine,
} from "../domain/dispatch";
import { CUSTOMERS_ROUTE } from "./customers-list";
import { COLLECTIONS_ROUTE, DISPATCHES_ROUTE, collectionMethodLabels, dispatchStatusMeta, dispatchTitle, formatDate, formatTonnes, receivableStatusMeta } from "./labels";
import { todayInLaPaz } from "@/shared/dates";
import { useSales } from "./sales-store";
import styles from "./sales.module.css";

const CURRENCY_NAMES: Record<Currency, string> = { BOB: "Bolivianos (Bs)", USD: "Dólares ($us)" };
const newLineId = () => `ln-${crypto.randomUUID().slice(0, 8)}`;

/** Ficha de un despacho: formulario mientras es borrador, detalle con su cuenta por cobrar una vez confirmado. */
export function DispatchPage({ dispatchId, customerId, confirmed }: { dispatchId?: string; customerId?: string; confirmed?: boolean }) {
  const { dispatches } = useSales();
  const record = dispatchId ? dispatches.find((row) => row.id === dispatchId) : undefined;
  const crumbs = [{ label: "Ventas" }, { label: "Despachos", href: DISPATCHES_ROUTE }];

  if (dispatchId && !record) {
    return (
      <>
        <PageHeader breadcrumbs={[...crumbs, { label: "No encontrado" }]} title="Despacho no encontrado" />
        <Card>
          <EmptyState
            icon={<Truck aria-hidden />}
            title="Este despacho no existe"
            description="Puede que se haya eliminado o que el enlace sea incorrecto."
            actions={
              <Link href={DISPATCHES_ROUTE} className={buttonClass({ size: "sm" })}>
                Volver a despachos
              </Link>
            }
          />
        </Card>
      </>
    );
  }

  if (record?.status === "confirmed") return <DispatchDetail record={record} confirmed={confirmed} />;
  return <DispatchForm key={record?.id ?? "new"} record={record} customerId={customerId} />;
}

function valuesOf(record: Dispatch): DispatchInput {
  const { customerId, dispatchedOn, documentNumber, destination, currency, lines, document, notes } = record;
  return { customerId, dispatchedOn, documentNumber, destination, currency, lines, document, notes };
}

function DispatchForm({ record, customerId }: { record?: Dispatch; customerId?: string }) {
  const router = useRouter();
  const { customers, saveDispatch, confirmDispatch, removeDispatch, checkDispatch } = useSales();
  const { products } = useCatalogs();
  const [baseline, setBaseline] = useState<DispatchInput>(() =>
    record ? valuesOf(record) : { ...emptyDispatch(newLineId()), customerId: customers.some((row) => row.id === customerId && row.active) ? customerId! : "", dispatchedOn: todayInLaPaz() },
  );
  const [values, setValues] = useState<DispatchInput>(baseline);
  useUnsavedChanges(JSON.stringify(values) !== JSON.stringify(baseline));
  const [errors, setErrors] = useState<DispatchErrors>({});
  const [saved, setSaved] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const totals = dispatchTotals(values.lines);
  const symbol = currencySymbol[values.currency];
  const customerOptions = customers.filter((row) => row.active || row.id === values.customerId).sort((a, b) => a.name.localeCompare(b.name, "es"));
  const productOptions = products.filter((row) => row.active || values.lines.some((line) => line.productId === row.id));
  const customerName = customers.find((row) => row.id === values.customerId)?.name;

  const clearErrors = (keys: string[]) =>
    setErrors((current) => {
      const next = { ...current };
      for (const key of keys) delete next[key as keyof DispatchErrors];
      delete next.form;
      return next;
    });

  const set = <K extends keyof DispatchInput>(key: K, value: DispatchInput[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    clearErrors([key]);
    setSaved(false);
  };

  const setLine = (id: string, patch: Partial<DispatchLine>) => {
    setValues((current) => ({ ...current, lines: current.lines.map((line) => (line.id === id ? { ...line, ...patch } : line)) }));
    clearErrors([...Object.keys(patch).map((key) => lineErrorKey(id, key as "productId")), "lines"]);
    setSaved(false);
  };

  const saveDraft = () => {
    const result = saveDispatch(values, record?.id);
    if (!result.ok) return setErrors(result.errors);
    setErrors({});
    setBaseline(values);
    if (record) setSaved(true);
    else router.replace(`${DISPATCHES_ROUTE}/${result.row.id}`);
  };

  const confirm = () => {
    const result = confirmDispatch(values, record?.id);
    setConfirming(false);
    if (!result.ok) return setErrors(result.errors);
    router.replace(`${DISPATCHES_ROUTE}/${result.row.id}?confirmado=1`);
  };

  const errorCount = Object.keys(errors).filter((key) => key !== "form").length;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Ventas" }, { label: "Despachos", href: DISPATCHES_ROUTE }, { label: record ? dispatchTitle(record) : "Nuevo" }]}
        title={record ? `Despacho ${dispatchTitle(record)}` : "Nuevo despacho"}
        description="Se guarda como borrador hasta confirmarlo. Al confirmar nace la cuenta por cobrar y el despacho ya no se edita."
      />
      <div className={styles.stack}>
        {saved && <Alert tone="success" title="Borrador guardado" />}
        {errors.form && (
          <Alert tone="danger" title="No se pudo guardar">
            {errors.form}
          </Alert>
        )}
        {!errors.form && errorCount > 0 && (
          <Alert tone="danger" title="Revisa los datos marcados">
            {errorCount === 1 ? "Hay un dato" : `Hay ${errorCount} datos`} por completar o corregir.
          </Alert>
        )}

        <Card>
          <CardHeader title="Datos del despacho" />
          <CardBody>
            <FormGrid>
              <Field label="Cliente" htmlFor="dispatch-customer" error={errors.customerId} className={formLayout.span2}>
                <Select id="dispatch-customer" value={values.customerId} invalid={Boolean(errors.customerId)} onChange={(event) => set("customerId", event.target.value)}>
                  <option value="">Seleccionar…</option>
                  {customerOptions.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.active ? `${row.name} · ${row.taxId}` : `${row.name} (inactivo)`}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Fecha del despacho" htmlFor="dispatch-date" error={errors.dispatchedOn}>
                <Input id="dispatch-date" type="date" max={todayInLaPaz()} value={values.dispatchedOn} invalid={Boolean(errors.dispatchedOn)} onChange={(event) => set("dispatchedOn", event.target.value)} />
              </Field>
              <Field label="N° de documento" htmlFor="dispatch-number" error={errors.documentNumber} hint="Remisión, factura o nota de entrega.">
                <Input id="dispatch-number" value={values.documentNumber} invalid={Boolean(errors.documentNumber)} onChange={(event) => set("documentNumber", event.target.value)} />
              </Field>
              <Field label="Destino" htmlFor="dispatch-destination" error={errors.destination}>
                <Input id="dispatch-destination" value={values.destination} invalid={Boolean(errors.destination)} onChange={(event) => set("destination", event.target.value)} />
              </Field>
              <Field label="Moneda" htmlFor="dispatch-currency" hint="Todas las líneas usan la misma moneda.">
                <Select id="dispatch-currency" value={values.currency} onChange={(event) => set("currency", event.target.value as Currency)}>
                  {CURRENCIES.map((currency) => (
                    <option key={currency} value={currency}>
                      {CURRENCY_NAMES[currency]}
                    </option>
                  ))}
                </Select>
              </Field>
            </FormGrid>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Líneas"
            description="Cada línea conserva su cantidad, unidad y precio."
            actions={
              <Button size="sm" leadingIcon={<Plus aria-hidden />} onClick={() => set("lines", [...values.lines, emptyLine(newLineId())])}>
                Agregar línea
              </Button>
            }
          />
          {errors.lines && (
            <CardBody>
              <Alert tone="danger" title={errors.lines} />
            </CardBody>
          )}
          <Table className={styles.lineTable}>
            <THead>
              <tr>
                <Th>Producto</Th>
                <Th numeric>Cantidad</Th>
                <Th>Unidad</Th>
                <Th numeric>Precio por unidad</Th>
                <Th numeric>Importe</Th>
                <Th shrink>
                  <span className="sr-only">Acciones</span>
                </Th>
              </tr>
            </THead>
            <TBody>
              {values.lines.map((line, index) => {
                const amount = lineAmountCents(line);
                return (
                  <tr key={line.id}>
                    <Td>
                      <Select aria-label={`Producto de la línea ${index + 1}`} controlSize="sm" value={line.productId} invalid={Boolean(errors[lineErrorKey(line.id, "productId")])} onChange={(event) => setLine(line.id, { productId: event.target.value })}>
                        <option value="">Seleccionar…</option>
                        {productOptions.map((row) => (
                          <option key={row.id} value={row.id}>
                            {row.name}
                          </option>
                        ))}
                      </Select>
                      <LineError message={errors[lineErrorKey(line.id, "productId")]} />
                    </Td>
                    <Td numeric>
                      <Input aria-label={`Cantidad de la línea ${index + 1}`} controlSize="sm" numeric inputMode="decimal" autoComplete="off" value={line.quantity} invalid={Boolean(errors[lineErrorKey(line.id, "quantity")])} onChange={(event) => setLine(line.id, { quantity: event.target.value })} />
                      <LineError message={errors[lineErrorKey(line.id, "quantity")]} />
                    </Td>
                    <Td>
                      <Select aria-label={`Unidad de la línea ${index + 1}`} controlSize="sm" value={line.unit} onChange={(event) => setLine(line.id, { unit: event.target.value as DispatchLine["unit"] })}>
                        {DISPATCH_UNITS.map((unit) => (
                          <option key={unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </Select>
                    </Td>
                    <Td numeric>
                      <Input aria-label={`Precio de la línea ${index + 1}`} controlSize="sm" numeric inputMode="decimal" autoComplete="off" leading={symbol} value={line.price} invalid={Boolean(errors[lineErrorKey(line.id, "price")])} onChange={(event) => setLine(line.id, { price: event.target.value })} />
                      <LineError message={errors[lineErrorKey(line.id, "price")]} />
                    </Td>
                    <Td numeric className={styles.lineTotal}>
                      {amount === null ? "—" : formatMoney(amount, values.currency)}
                    </Td>
                    <Td shrink>
                      <Button size="sm" variant="ghost" iconOnly aria-label={`Quitar la línea ${index + 1}`} disabled={values.lines.length === 1} onClick={() => set("lines", values.lines.filter((item) => item.id !== line.id))}>
                        <Trash2 aria-hidden />
                      </Button>
                    </Td>
                  </tr>
                );
              })}
            </TBody>
          </Table>
          <div className={styles.totalsBar}>
            <span>
              Cantidad: <strong>{formatTonnes(totals.grams)}</strong>
            </span>
            <span>
              Total: <strong>{formatMoney(totals.amountCents, values.currency)}</strong>
              {!totals.complete && " (faltan líneas por completar)"}
            </span>
          </div>
        </Card>

        <Card>
          <CardHeader title="Respaldo y observaciones" />
          <CardBody>
            <FormGrid>
              <Field label="Documento de respaldo" htmlFor="dispatch-document" optional hint="Remisión o factura firmada.">
                <AttachmentSlot id="dispatch-document" title="Adjuntar respaldo" attachment={values.document} onChange={(document) => set("document", document)} />
              </Field>
              <Field label="Observaciones" htmlFor="dispatch-notes" optional>
                <Textarea id="dispatch-notes" value={values.notes} onChange={(event) => set("notes", event.target.value)} />
              </Field>
            </FormGrid>
          </CardBody>
          <CardFooter
            start={
              record && (
                <Button variant="ghost" onClick={() => setRemoving(true)}>
                  Eliminar borrador
                </Button>
              )
            }
          >
            <Link href={DISPATCHES_ROUTE} className={buttonClass({ variant: "ghost" })}>
              {record ? "Volver" : "Cancelar"}
            </Link>
            <Button onClick={saveDraft}>Guardar borrador</Button>
            <Button
              variant="primary"
              leadingIcon={<CircleCheck aria-hidden />}
              onClick={() => {
                // Se revisa antes de abrir el diálogo: el diálogo solo resume un despacho que se puede confirmar.
                const issues = checkDispatch(values, record?.id);
                if (issues) setErrors(issues);
                else setConfirming(true);
              }}
            >
              Confirmar despacho
            </Button>
          </CardFooter>
        </Card>
      </div>

      {confirming && (
        <Dialog
          open
          onClose={() => setConfirming(false)}
          title="Confirmar despacho"
          description="Nace la cuenta por cobrar del cliente y el despacho ya no se puede editar."
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirming(false)}>
                Cancelar
              </Button>
              <Button variant="primary" leadingIcon={<CircleCheck aria-hidden />} onClick={confirm}>
                Confirmar
              </Button>
            </>
          }
        >
          <dl className={styles.summary}>
            <dt>Cliente</dt>
            <dd>{customerName ?? "Sin elegir"}</dd>
            <dt>Documento</dt>
            <dd>{values.documentNumber || "Sin número"}</dd>
            <dt>Cantidad</dt>
            <dd>{formatTonnes(totals.grams)}</dd>
            <dt>Por cobrar</dt>
            <dd className={styles.strong}>{formatMoney(totals.amountCents, values.currency)}</dd>
          </dl>
        </Dialog>
      )}

      {removing && record && (
        <Dialog
          open
          onClose={() => setRemoving(false)}
          title="Eliminar borrador"
          description="El borrador se borra por completo. No afecta cuentas por cobrar."
          footer={
            <>
              <Button variant="ghost" onClick={() => setRemoving(false)}>
                Cancelar
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  router.push(DISPATCHES_ROUTE);
                  removeDispatch(record.id);
                }}
              >
                Eliminar
              </Button>
            </>
          }
        />
      )}
    </>
  );
}

function LineError({ message }: { message?: string }) {
  return message ? <p className={styles.lineError}>{message}</p> : null;
}

function DispatchDetail({ record, confirmed }: { record: Dispatch; confirmed?: boolean }) {
  const { customers, receivables, collections } = useSales();
  const applied = collections
    .flatMap((collection) => collection.applications.filter((row) => row.dispatchId === record.id).map((row) => ({ collection, appliedCents: row.appliedCents })))
    .sort((a, b) => a.collection.receivedOn.localeCompare(b.collection.receivedOn));
  const { products } = useCatalogs();
  const customer = customers.find((row) => row.id === record.customerId);
  const receivable = receivables.find((row) => row.dispatchId === record.id);
  const totals = dispatchTotals(record.lines);
  const status = dispatchStatusMeta(record, receivable);
  const productName = (id: string) => products.find((row) => row.id === id)?.name ?? "Producto eliminado";

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Ventas" }, { label: "Despachos", href: DISPATCHES_ROUTE }, { label: dispatchTitle(record) }]}
        title={
          <span className={styles.titleRow}>
            Despacho {dispatchTitle(record)}
            <Badge tone={status.tone} dot>
              {status.label}
            </Badge>
          </span>
        }
        description={[customer?.name ?? "Cliente eliminado", formatDate(record.dispatchedOn), record.destination].join(" · ")}
      />
      <div className={styles.stack}>
        {confirmed && (
          <Alert tone="success" title="Despacho confirmado">
            Nació la cuenta por cobrar por {formatMoney(totals.amountCents, record.currency)}.
          </Alert>
        )}

        <Card>
          <CardHeader title="Cuenta por cobrar" description="Los cobros se aplican a los despachos pendientes del cliente, del más antiguo al más nuevo." />
          <CardBody>
            {receivable && (
              <dl className={styles.summary}>
                <dt>Importe</dt>
                <dd>{formatMoney(receivable.amountCents, receivable.currency)}</dd>
                <dt>Cobrado</dt>
                <dd>{formatMoney(receivable.collectedCents, receivable.currency)}</dd>
                <dt>Saldo</dt>
                <dd className={styles.strong}>{formatMoney(receivable.balanceCents, receivable.currency)}</dd>
                <dt>Estado</dt>
                <dd>
                  <Badge tone={receivableStatusMeta[receivable.status].tone} dot>
                    {receivableStatusMeta[receivable.status].label}
                  </Badge>
                </dd>
              </dl>
            )}
          </CardBody>
          {applied.length > 0 && (
            <Table>
              <THead>
                <tr>
                  <Th>Cobro</Th>
                  <Th>Método</Th>
                  <Th numeric>Aplicado a este despacho</Th>
                </tr>
              </THead>
              <TBody>
                {applied.map(({ collection, appliedCents }) => (
                  <tr key={collection.id}>
                    <Td>
                      <Link href={`${COLLECTIONS_ROUTE}/${collection.id}`}>{formatDate(collection.receivedOn)}</Link>
                      {collection.annulment && <span className={styles.annulNote}>Anulado: {collection.annulment.reason}</span>}
                    </Td>
                    <Td muted>{collectionMethodLabels[collection.method]}</Td>
                    <Td numeric className={collection.annulment ? styles.annulledAmount : styles.strong}>
                      {formatMoney(appliedCents, record.currency)}
                    </Td>
                  </tr>
                ))}
              </TBody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader title="Datos del despacho" />
          <CardBody>
            <dl className={styles.summary}>
              <dt>Cliente</dt>
              <dd>{customer ? <Link href={`${CUSTOMERS_ROUTE}/${customer.id}`}>{customer.name}</Link> : "Cliente eliminado"}</dd>
              <dt>N° de documento</dt>
              <dd>{record.documentNumber}</dd>
              <dt>Fecha</dt>
              <dd>{formatDate(record.dispatchedOn)}</dd>
              <dt>Destino</dt>
              <dd>{record.destination}</dd>
              <dt>Respaldo</dt>
              <dd>{record.document ? <AttachmentLink attachment={record.document} /> : "Sin documento adjunto"}</dd>
              <dt>Confirmado</dt>
              <dd>{record.confirmedAt ? `${formatDate(record.confirmedAt)} por ${record.confirmedBy}` : "—"}</dd>
              {record.notes && (
                <>
                  <dt>Observaciones</dt>
                  <dd className={styles.notes}>{record.notes}</dd>
                </>
              )}
            </dl>
          </CardBody>
          <Table>
            <THead>
              <tr>
                <Th>Producto</Th>
                <Th numeric>Cantidad</Th>
                <Th numeric>Precio por unidad</Th>
                <Th numeric>Importe</Th>
              </tr>
            </THead>
            <TBody>
              {record.lines.map((line) => (
                <tr key={line.id}>
                  <Td>{productName(line.productId)}</Td>
                  <Td numeric>
                    {line.quantity} {line.unit}
                  </Td>
                  <Td numeric>
                    {formatMoney(parseScaled(line.price, PRICE_DECIMALS) ?? 0n, record.currency)}/{line.unit}
                  </Td>
                  <Td numeric className={styles.lineTotal}>
                    {formatMoney(lineAmountCents(line) ?? 0n, record.currency)}
                  </Td>
                </tr>
              ))}
            </TBody>
          </Table>
          <div className={styles.totalsBar}>
            <span>
              Cantidad: <strong>{formatTonnes(totals.grams)}</strong>
            </span>
            <span>
              Total: <strong>{formatMoney(totals.amountCents, record.currency)}</strong>
            </span>
          </div>
        </Card>
      </div>
    </>
  );
}

/** Sección de la ficha del cliente: saldo por moneda y sus despachos. */
export function CustomerDispatches({ customerId }: { customerId: string }) {
  const router = useRouter();
  const { dispatches, receivables, collections } = useSales();
  const ownCollections = collections.filter((row) => row.customerId === customerId).sort((a, b) => b.receivedOn.localeCompare(a.receivedOn) || b.recordedAt.localeCompare(a.recordedAt));
  const titleOf = (dispatchId: string) => {
    const dispatch = dispatches.find((row) => row.id === dispatchId);
    return dispatch ? dispatchTitle(dispatch) : dispatchId;
  };
  const own = dispatches.filter((row) => row.customerId === customerId).sort((a, b) => (b.dispatchedOn || b.createdAt).localeCompare(a.dispatchedOn || a.createdAt));
  const open = receivables.filter((row) => row.customerId === customerId && row.status !== "collected");
  const balance = (currency: Currency) => open.filter((row) => row.currency === currency).reduce((sum, row) => sum + row.balanceCents, 0n);

  return (
    <div className={styles.stack}>
      <Card>
        <CardHeader
          title="Despachos y saldo"
          description={`Por cobrar: ${formatMoney(balance("BOB"), "BOB")} · ${formatMoney(balance("USD"), "USD")} en ${open.length} despacho${open.length === 1 ? "" : "s"}.`}
          actions={
            <>
              <Link href={`${COLLECTIONS_ROUTE}/registrar?cliente=${customerId}`} className={buttonClass({ size: "sm" })}>
                <Banknote aria-hidden />
                Registrar cobro
              </Link>
              <Link href={`${DISPATCHES_ROUTE}/nuevo?cliente=${customerId}`} className={buttonClass({ size: "sm" })}>
                <Plus aria-hidden />
                Nuevo despacho
              </Link>
            </>
          }
        />
        {own.length === 0 ? (
          <EmptyState icon={<Truck aria-hidden />} title="Sin despachos" description="Los despachos de este cliente aparecerán aquí." />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Documento</Th>
                <Th>Fecha</Th>
                <Th>Destino</Th>
                <Th numeric>Total</Th>
                <Th numeric>Saldo</Th>
                <Th>Estado</Th>
              </tr>
            </THead>
            <TBody>
              {own.map((row) => {
                const receivable = receivables.find((item) => item.dispatchId === row.id);
                const status = dispatchStatusMeta(row, receivable);
                const href = `${DISPATCHES_ROUTE}/${row.id}`;
                return (
                  <tr key={row.id} className={styles.clickableRow} onClick={() => router.push(href)}>
                    <Td>
                      <Link href={href} className={styles.rowLink} onClick={(event) => event.stopPropagation()}>
                        {dispatchTitle(row)}
                      </Link>
                    </Td>
                    <Td muted>{formatDate(row.dispatchedOn)}</Td>
                    <Td muted>{row.destination || "—"}</Td>
                    <Td numeric>{formatMoney(dispatchTotals(row.lines).amountCents, row.currency)}</Td>
                    <Td numeric className={styles.strong}>
                      {receivable ? formatMoney(receivable.balanceCents, row.currency) : "—"}
                    </Td>
                    <Td>
                      <Badge tone={status.tone} dot>
                        {status.label}
                      </Badge>
                    </Td>
                  </tr>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>
      {ownCollections.length > 0 && (
        <Card>
          <CardHeader title="Cobros" description="Abonos del cliente, del más reciente al más antiguo." />
          <Table>
            <THead>
              <tr>
                <Th>Fecha</Th>
                <Th>Método</Th>
                <Th numeric>Importe</Th>
                <Th>Aplicado a</Th>
              </tr>
            </THead>
            <TBody>
              {ownCollections.map((collection) => (
                <tr key={collection.id}>
                  <Td>
                    <Link href={`${COLLECTIONS_ROUTE}/${collection.id}`} className={styles.rowLink}>
                      {formatDate(collection.receivedOn)}
                    </Link>
                    {collection.annulment && <span className={styles.annulNote}>Anulado: {collection.annulment.reason}</span>}
                  </Td>
                  <Td muted>{collectionMethodLabels[collection.method]}</Td>
                  <Td numeric className={collection.annulment ? styles.annulledAmount : styles.strong}>
                    {formatMoney(collection.amountCents, collection.currency)}
                  </Td>
                  <Td muted>{collection.applications.map((row) => titleOf(row.dispatchId)).join(", ")}</Td>
                </tr>
              ))}
            </TBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
