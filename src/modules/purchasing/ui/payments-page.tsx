"use client";

import { Wallet, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { businessUnitIdFor, useCatalogs } from "@/modules/catalogs";
import { formatBusinessDate, useSuppliers } from "@/modules/intake";
import { formatMoney } from "@/shared/money";
import {
  Badge,
  BulkAction,
  BulkActionBar,
  Button,
  Checkbox,
  Card,
  CellStack,
  EmptyState,
  Mono,
  PageHeader,
  Pagination,
  SearchInput,
  SegmentedControl,
  Select,
  Stat,
  StatGrid,
  TBody,
  THead,
  Table,
  Td,
  Th,
  Toolbar,
  ToolbarGroup,
  ToolbarSpacer,
  Tr,
} from "@/shared/ui";
import { batchBlocker, isEstimated, totalsByCurrency } from "../domain/payments";
import type { Obligation } from "../domain/types";
import { obligationStatusMeta } from "./labels";
import { usePayments, type PayableRow } from "./payments-store";
import styles from "./purchasing.module.css";

const PAGE_SIZE = 10;

type StateFilter = "open" | "closed" | "all";

type Row = PayableRow & { obligation: Obligation };

export function PaymentsPage() {
  const router = useRouter();
  const { rows, payments } = usePayments();
  const { suppliers } = useSuppliers();
  const { issuers, units } = useCatalogs();
  const [state, setState] = useState<StateFilter>("open");
  const [supplierId, setSupplierId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);

  const payable = useMemo(
    () => rows.filter((row): row is Row => row.payable.approved && row.obligation !== null),
    [rows],
  );

  const lastPaidOn = useMemo(() => {
    const result = new Map<string, string>();
    for (const payment of payments) {
      if (payment.reversal) continue;
      for (const { ticketId } of payment.allocations) if ((result.get(ticketId) ?? "") < payment.paidOn) result.set(ticketId, payment.paidOn);
    }
    return result;
  }, [payments]);

  // Filtros de búsqueda, unidad y proveedor; el estado se aplica después para que el contador de abiertas los respete.
  const scoped = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return payable
      .filter((row) => {
        if (supplierId && row.ticket.fields.supplierId !== supplierId) return false;
        if (unitId && businessUnitIdFor(row.ticket.fields.issuerId, issuers) !== unitId) return false;
        if (!needle) return true;
        return [row.ticket.code, row.ticket.fields.scaleTicket].some((value) => value.toLowerCase().includes(needle));
      })
      .sort((a, b) => a.ticket.fields.officeArrivalDate.localeCompare(b.ticket.fields.officeArrivalDate));
  }, [payable, issuers, supplierId, unitId, query]);

  const filtered = useMemo(
    () => scoped.filter((row) => (state === "all" ? true : state === "open" ? row.obligation.status !== "paid" : row.obligation.status === "paid")),
    [scoped, state],
  );

  const totals = useMemo(() => totalsByCurrency(filtered.map((row) => row.obligation)), [filtered]);
  const openCount = scoped.filter((row) => row.obligation.status !== "paid").length;
  const filtersActive = Boolean(supplierId || unitId || query);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  const selectedRows = payable.filter((row) => selected.includes(row.ticket.id));
  const selectionBlocker = selectedRows.length > 0 ? batchBlocker(selectedRows.map((row) => ({ ticket: row.payable, obligation: row.obligation }))) : null;
  const selectedBalance = selectedRows.reduce((sum, row) => sum + row.obligation.balanceCents, 0n);
  const toggle = (id: string) => setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  const supplierOptions = suppliers.filter((supplier) => payable.some((row) => row.ticket.fields.supplierId === supplier.id));

  const reset = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(0);
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Compras" }, { label: "Pagos" }]}
        title="Pagos"
        description="Boletas aprobadas con su importe, lo pagado y el saldo. Marca varias del mismo proveedor y unidad para pagarlas con un solo comprobante."
      />

      <div className={styles.totals}>
        <StatGrid>
          <Stat label="Saldo en bolivianos" value={formatMoney(totals.BOB.balance, "BOB")} meta={`Pagado ${formatMoney(totals.BOB.paid, "BOB")}`} />
          <Stat label="Saldo en dólares" value={formatMoney(totals.USD.balance, "USD")} meta={`Pagado ${formatMoney(totals.USD.paid, "USD")}`} />
          <Stat label="Boletas abiertas" value={openCount} meta={`De ${scoped.length} aprobadas con importe${filtersActive ? " en el filtro" : ""}`} />
        </StatGrid>
      </div>

      <Card>
        <Toolbar bordered label="Filtros">
          <ToolbarGroup>
            <SearchInput controlSize="sm" placeholder="N° de boleta o tiquete" aria-label="Buscar boletas" value={query} onChange={(event) => reset(setQuery)(event.target.value)} />
            <Select controlSize="sm" aria-label="Unidad de negocio" value={unitId} onChange={(event) => reset(setUnitId)(event.target.value)} className={styles.filterSelect}>
              <option value="">Todas las unidades</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.name}
                </option>
              ))}
            </Select>
            <Select controlSize="sm" aria-label="Proveedor" value={supplierId} onChange={(event) => reset(setSupplierId)(event.target.value)} className={styles.filterSelect}>
              <option value="">Todos los proveedores</option>
              {supplierOptions.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </Select>
          </ToolbarGroup>
          <ToolbarSpacer />
          <ToolbarGroup>
            <SegmentedControl
              name="payment-state"
              label="Estado de pago"
              value={state}
              onValueChange={(value) => reset(setState)(value as StateFilter)}
              options={[
                { value: "open", label: "Abiertas" },
                { value: "closed", label: "Cerradas" },
                { value: "all", label: "Todas" },
              ]}
            />
          </ToolbarGroup>
        </Toolbar>

        {visible.length === 0 ? (
          <EmptyState
            icon={<Wallet aria-hidden />}
            title={filtersActive ? "Sin resultados" : "No hay boletas en este estado"}
            description={filtersActive ? "Prueba con otros filtros." : "Las boletas aprobadas aparecerán aquí con su saldo."}
            actions={
              filtersActive ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setQuery("");
                    setSupplierId("");
                    setUnitId("");
                    setPage(0);
                  }}
                >
                  Limpiar filtros
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th shrink>
                  <span className="sr-only">Elegir para pagar</span>
                </Th>
                <Th>N° boleta</Th>
                <Th>Proveedor</Th>
                <Th>Unidad · emisor</Th>
                <Th>Llegada oficina</Th>
                <Th numeric>Importe</Th>
                <Th numeric>Pagado</Th>
                <Th numeric>Saldo</Th>
                <Th>Último pago</Th>
                <Th>Estado</Th>
              </tr>
            </THead>
            <TBody>
              {visible.map(({ ticket, obligation, payable }) => {
                const supplier = suppliers.find((row) => row.id === ticket.fields.supplierId);
                const href = `/boletas/${ticket.id}`;
                const last = lastPaidOn.get(ticket.id);
                return (
                  <Tr key={ticket.id} className={styles.clickableRow} selected={selected.includes(ticket.id)} onClick={() => router.push(href)}>
                    <Td shrink onClick={(event) => event.stopPropagation()}>
                      {obligation.status !== "paid" && (
                        <Checkbox aria-label={`Elegir ${ticket.code} para pagar`} checked={selected.includes(ticket.id)} onChange={() => toggle(ticket.id)} />
                      )}
                    </Td>
                    <Td>
                      <CellStack
                        primary={
                          <Link href={href} className={styles.rowLink} onClick={(event) => event.stopPropagation()}>
                            <Mono>{ticket.code}</Mono>
                          </Link>
                        }
                        secondary={ticket.fields.scaleTicket ? `Tiquete ${ticket.fields.scaleTicket}` : "Sin tiquete"}
                      />
                    </Td>
                    <Td>{supplier ? <CellStack primary={supplier.name} secondary={supplier.taxId} /> : <span className={styles.muted}>Sin proveedor</span>}</Td>
                    <Td>
                      <CellStack
                        primary={units.find((unit) => unit.id === businessUnitIdFor(ticket.fields.issuerId, issuers))?.name ?? "Sin unidad"}
                        secondary={issuers.find((issuer) => issuer.id === ticket.fields.issuerId)?.name ?? "—"}
                      />
                    </Td>
                    <Td muted>{formatBusinessDate(ticket.fields.officeArrivalDate)}</Td>
                    <Td numeric>
                      <CellStack primary={formatMoney(obligation.amountCents, obligation.currency)} secondary={isEstimated(payable) ? "Estimado" : undefined} />
                    </Td>
                    <Td numeric>{formatMoney(obligation.paidCents, obligation.currency)}</Td>
                    <Td numeric className={styles.strong}>
                      {formatMoney(obligation.balanceCents, obligation.currency)}
                    </Td>
                    <Td muted>{last ? formatBusinessDate(last) : "—"}</Td>
                    <Td>
                      <Badge tone={obligationStatusMeta[obligation.status].tone} dot>
                        {obligationStatusMeta[obligation.status].label}
                      </Badge>
                    </Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        )}

        <Pagination
          from={currentPage * PAGE_SIZE + 1}
          to={Math.min((currentPage + 1) * PAGE_SIZE, filtered.length)}
          total={filtered.length}
          onPrevious={currentPage > 0 ? () => setPage(currentPage - 1) : undefined}
          onNext={currentPage < pageCount - 1 ? () => setPage(currentPage + 1) : undefined}
        />
      </Card>

      {selectedRows.length > 0 && (
        <div className={styles.bulkDock}>
          <BulkActionBar count={selectedRows.length}>
            <span className={styles.bulkNote}>
              {selectionBlocker ?? `Saldo ${formatMoney(selectedBalance, selectedRows[0].obligation.currency)}`}
            </span>
            <BulkAction
              disabled={Boolean(selectionBlocker)}
              onClick={() => router.push(`/pagos/registrar?boletas=${selectedRows.map((row) => row.ticket.id).join(",")}`)}
            >
              <Wallet aria-hidden />
              Registrar un pago
            </BulkAction>
            <BulkAction onClick={() => setSelected([])}>
              <X aria-hidden />
              Quitar
            </BulkAction>
          </BulkActionBar>
        </div>
      )}
    </>
  );
}
