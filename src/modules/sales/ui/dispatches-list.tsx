"use client";

import { Plus, Truck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatMoney } from "@/shared/money";
import {
  Badge,
  Card,
  CellStack,
  EmptyState,
  Mono,
  PageHeader,
  SearchInput,
  SegmentedControl,
  Select,
  TBody,
  THead,
  Table,
  Td,
  Th,
  Toolbar,
  ToolbarGroup,
  ToolbarSpacer,
  Tr,
  buttonClass,
} from "@/shared/ui";
import { balancesByCurrency, dispatchTotals, normalizeDocumentNumber } from "../domain/dispatch";
import { DISPATCHES_ROUTE, dispatchStatusMeta, dispatchTitle, formatDate, formatTonnes } from "./labels";
import { useSales } from "./sales-store";
import styles from "./sales.module.css";

type StatusFilter = "all" | "draft" | "open" | "collected";

export function DispatchesList() {
  const router = useRouter();
  const { dispatches, receivables, customers } = useSales();
  const [query, setQuery] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");

  const receivableOf = (id: string) => receivables.find((row) => row.dispatchId === id);
  const customerName = (id: string) => customers.find((row) => row.id === id)?.name ?? "Cliente eliminado";

  const byStatus = (status: StatusFilter) =>
    dispatches.filter((row) => {
      if (status === "all") return true;
      if (status === "draft") return row.status === "draft";
      const receivable = receivableOf(row.id);
      return status === "collected" ? receivable?.status === "collected" : receivable !== undefined && receivable.status !== "collected";
    });

  const needle = normalizeDocumentNumber(query);
  const visible = byStatus(filter)
    .filter((row) => !customerId || row.customerId === customerId)
    .filter((row) => !query.trim() || (needle && normalizeDocumentNumber(row.documentNumber).includes(needle)) || row.destination.toLocaleLowerCase("es").includes(query.trim().toLocaleLowerCase("es")))
    .sort((a, b) => (b.dispatchedOn || b.createdAt).localeCompare(a.dispatchedOn || a.createdAt));

  const visibleBalances = balancesByCurrency(visible.map((row) => receivableOf(row.id)).filter((row) => row !== undefined));
  const newHref = `${DISPATCHES_ROUTE}/nuevo`;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Ventas" }, { label: "Despachos" }]}
        title="Despachos"
        description="Entregas a clientes. Al confirmar un despacho nace su cuenta por cobrar."
        actions={
          <Link href={newHref} className={buttonClass({ variant: "primary" })}>
            <Plus aria-hidden />
            Nuevo despacho
          </Link>
        }
      />

      <Card>
        <Toolbar bordered label="Filtros">
          <ToolbarGroup>
            <SearchInput
              controlSize="sm"
              placeholder="N° de documento o destino"
              aria-label="Buscar despachos"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <Select controlSize="sm" className={styles.filterSelect} aria-label="Cliente" value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
              <option value="">Todos los clientes</option>
              {[...customers]
                .sort((a, b) => a.name.localeCompare(b.name, "es"))
                .map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
            </Select>
          </ToolbarGroup>
          <ToolbarSpacer />
          <SegmentedControl
            name="dispatch-status"
            label="Estado"
            value={filter}
            onValueChange={(value) => setFilter(value as StatusFilter)}
            options={[
              { value: "all", label: "Todos", count: dispatches.length },
              { value: "draft", label: "Borradores", count: byStatus("draft").length },
              { value: "open", label: "Por cobrar", count: byStatus("open").length },
              { value: "collected", label: "Cobrados", count: byStatus("collected").length },
            ]}
          />
        </Toolbar>

        {visible.length === 0 ? (
          <EmptyState
            icon={<Truck aria-hidden />}
            title={query || customerId ? "Sin resultados" : "No hay despachos en esta vista"}
            actions={
              <Link href={newHref} className={buttonClass({ size: "sm" })}>
                Nuevo despacho
              </Link>
            }
          />
        ) : (
          <>
            <Table>
              <THead>
                <tr>
                  <Th>Documento</Th>
                  <Th>Cliente</Th>
                  <Th>Fecha</Th>
                  <Th>Destino</Th>
                  <Th numeric>Cantidad</Th>
                  <Th numeric>Total</Th>
                  <Th numeric>Saldo</Th>
                  <Th>Estado</Th>
                </tr>
              </THead>
              <TBody>
                {visible.map((row) => {
                  const href = `${DISPATCHES_ROUTE}/${row.id}`;
                  const totals = dispatchTotals(row.lines);
                  const receivable = receivableOf(row.id);
                  const status = dispatchStatusMeta(row, receivable);
                  return (
                    <Tr key={row.id} className={styles.clickableRow} onClick={() => router.push(href)}>
                      <Td>
                        <Link href={href} className={styles.rowLink} onClick={(event) => event.stopPropagation()}>
                          <Mono>{dispatchTitle(row)}</Mono>
                        </Link>
                      </Td>
                      <Td>{customerName(row.customerId)}</Td>
                      <Td muted>{formatDate(row.dispatchedOn)}</Td>
                      <Td muted>{row.destination || "—"}</Td>
                      <Td numeric>
                        <CellStack primary={formatTonnes(totals.grams)} secondary={`${row.lines.length} línea${row.lines.length === 1 ? "" : "s"}`} />
                      </Td>
                      <Td numeric>{formatMoney(totals.amountCents, row.currency)}</Td>
                      <Td numeric className={styles.strong}>
                        {receivable ? formatMoney(receivable.balanceCents, row.currency) : "—"}
                      </Td>
                      <Td>
                        <Badge tone={status.tone} dot>
                          {status.label}
                        </Badge>
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
            <div className={styles.totalsBar}>
              <span>
                {visible.length} despacho{visible.length === 1 ? "" : "s"}
              </span>
              <span>
                Por cobrar en bolivianos: <strong>{formatMoney(visibleBalances.BOB ?? 0n, "BOB")}</strong>
              </span>
              <span>
                Por cobrar en dólares: <strong>{formatMoney(visibleBalances.USD ?? 0n, "USD")}</strong>
              </span>
            </div>
          </>
        )}
      </Card>
    </>
  );
}
