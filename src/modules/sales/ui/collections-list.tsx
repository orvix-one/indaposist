"use client";

import { Banknote, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatMoney } from "@/shared/money";
import { Badge, Card, CellStack, EmptyState, PageHeader, SegmentedControl, Select, TBody, THead, Table, Td, Th, Toolbar, ToolbarGroup, ToolbarSpacer, Tr, buttonClass } from "@/shared/ui";
import { isAnnulled } from "../domain/collection";
import { COLLECTIONS_ROUTE, collectionMethodLabels, formatDate } from "./labels";
import { useSales } from "./sales-store";
import styles from "./sales.module.css";

type StatusFilter = "valid" | "annulled" | "all";

export function CollectionsList() {
  const router = useRouter();
  const { collections, customers } = useSales();
  const [customerId, setCustomerId] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("valid");
  const customerName = (id: string) => customers.find((row) => row.id === id)?.name ?? "Cliente eliminado";
  const annulledCount = collections.filter(isAnnulled).length;

  const visible = collections
    .filter((row) => filter === "all" || isAnnulled(row) === (filter === "annulled"))
    .filter((row) => !customerId || row.customerId === customerId)
    .sort((a, b) => b.receivedOn.localeCompare(a.receivedOn) || b.recordedAt.localeCompare(a.recordedAt));
  const total = (currency: "BOB" | "USD") => visible.filter((row) => row.currency === currency && !isAnnulled(row)).reduce((sum, row) => sum + row.amountCents, 0n);
  const newHref = `${COLLECTIONS_ROUTE}/registrar${customerId ? `?cliente=${customerId}` : ""}`;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Ventas" }, { label: "Cobros" }]}
        title="Cobros"
        description="Abonos de clientes aplicados a sus despachos pendientes, del más antiguo al más nuevo."
        actions={
          <Link href={newHref} className={buttonClass({ variant: "primary" })}>
            <Plus aria-hidden />
            Registrar cobro
          </Link>
        }
      />
      <Card>
        <Toolbar bordered label="Filtros">
          <ToolbarGroup>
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
            name="collection-status"
            label="Estado"
            value={filter}
            onValueChange={(value) => setFilter(value as StatusFilter)}
            options={[
              { value: "valid", label: "Vigentes", count: collections.length - annulledCount },
              { value: "annulled", label: "Anulados", count: annulledCount },
              { value: "all", label: "Todos", count: collections.length },
            ]}
          />
        </Toolbar>
        {visible.length === 0 ? (
          <EmptyState icon={<Banknote aria-hidden />} title="No hay cobros en esta vista" />
        ) : (
          <>
            <Table>
              <THead>
                <tr>
                  <Th>Fecha</Th>
                  <Th>Cliente</Th>
                  <Th>Método</Th>
                  <Th numeric>Importe</Th>
                  <Th>Aplicado a</Th>
                  <Th>Estado</Th>
                </tr>
              </THead>
              <TBody>
                {visible.map((row) => {
                  const href = `${COLLECTIONS_ROUTE}/${row.id}`;
                  return (
                    <Tr key={row.id} className={styles.clickableRow} onClick={() => router.push(href)}>
                      <Td>
                        <Link href={href} className={styles.rowLink} onClick={(event) => event.stopPropagation()}>
                          {formatDate(row.receivedOn)}
                        </Link>
                      </Td>
                      <Td>{customerName(row.customerId)}</Td>
                      <Td muted>
                        <CellStack primary={collectionMethodLabels[row.method]} secondary={[row.bank, row.reference].filter(Boolean).join(" · ") || undefined} />
                      </Td>
                      <Td numeric className={isAnnulled(row) ? styles.annulledAmount : styles.strong}>
                        {formatMoney(row.amountCents, row.currency)}
                      </Td>
                      <Td muted>
                        {row.applications.length} despacho{row.applications.length === 1 ? "" : "s"}
                      </Td>
                      <Td>
                        {isAnnulled(row) ? (
                          <Badge tone="danger" dot>
                            Anulado
                          </Badge>
                        ) : (
                          <Badge tone="success" dot>
                            Vigente
                          </Badge>
                        )}
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
            <div className={styles.totalsBar}>
              <span>
                {visible.length} cobro{visible.length === 1 ? "" : "s"}
              </span>
              <span>
                Cobrado en bolivianos: <strong>{formatMoney(total("BOB"), "BOB")}</strong>
              </span>
              <span>
                Cobrado en dólares: <strong>{formatMoney(total("USD"), "USD")}</strong>
              </span>
            </div>
          </>
        )}
      </Card>
    </>
  );
}
