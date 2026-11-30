"use client";

import { Landmark, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Badge,
  Card,
  EmptyState,
  Mono,
  PageHeader,
  Pagination,
  SearchInput,
  SegmentedControl,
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
import { matchesCustomer } from "../domain/customer";
import { useSales } from "./sales-store";
import styles from "./sales.module.css";

const PAGE_SIZE = 10;
export const CUSTOMERS_ROUTE = "/clientes";

type StatusFilter = "active" | "inactive" | "all";

export function CustomersList() {
  const router = useRouter();
  const { customers } = useSales();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("active");
  const [page, setPage] = useState(0);

  const filtered = useMemo(
    () =>
      customers
        .filter((row) => filter === "all" || row.active === (filter === "active"))
        .filter((row) => matchesCustomer(row, query))
        .sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" })),
    [customers, query, filter],
  );

  const activeCount = customers.filter((row) => row.active).length;
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  const newHref = `${CUSTOMERS_ROUTE}/nuevo`;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Ventas" }, { label: "Clientes" }]}
        title="Clientes"
        description="Compradores de los despachos. Son independientes de los proveedores."
        actions={
          <Link href={newHref} className={buttonClass({ variant: "primary" })}>
            <Plus aria-hidden />
            Nuevo cliente
          </Link>
        }
      />

      <Card>
        <Toolbar bordered label="Filtros">
          <ToolbarGroup>
            <SearchInput
              controlSize="sm"
              placeholder="Nombre, NIT, CI o ciudad"
              aria-label="Buscar clientes"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(0);
              }}
            />
          </ToolbarGroup>
          <ToolbarSpacer />
          <SegmentedControl
            name="customer-status"
            label="Estado"
            value={filter}
            onValueChange={(value) => {
              setFilter(value as StatusFilter);
              setPage(0);
            }}
            options={[
              { value: "active", label: "Activos", count: activeCount },
              { value: "inactive", label: "Inactivos", count: customers.length - activeCount },
              { value: "all", label: "Todos", count: customers.length },
            ]}
          />
        </Toolbar>

        {visible.length === 0 ? (
          <EmptyState
            icon={<Landmark aria-hidden />}
            title={query ? "Sin resultados" : "No hay clientes en esta vista"}
            actions={
              <Link href={newHref} className={buttonClass({ size: "sm" })}>
                Nuevo cliente
              </Link>
            }
          />
        ) : (
          <>
            <Table>
              <THead>
                <tr>
                  <Th>Nombre o razón social</Th>
                  <Th>NIT / CI</Th>
                  <Th>Ciudad</Th>
                  <Th>Contacto</Th>
                  <Th>Estado</Th>
                </tr>
              </THead>
              <TBody>
                {visible.map((row) => {
                  const href = `${CUSTOMERS_ROUTE}/${row.id}`;
                  return (
                    <Tr key={row.id} className={styles.clickableRow} onClick={() => router.push(href)}>
                      <Td>
                        <Link href={href} className={styles.rowLink} onClick={(event) => event.stopPropagation()}>
                          {row.name}
                        </Link>
                      </Td>
                      <Td muted>
                        <Mono>{row.taxId}</Mono>
                      </Td>
                      <Td muted>{row.city || "—"}</Td>
                      <Td muted>{[row.contact, row.phone].filter(Boolean).join(" · ") || "—"}</Td>
                      <Td>
                        <Badge tone={row.active ? "success" : "neutral"} dot>
                          {row.active ? "Activo" : "Inactivo"}
                        </Badge>
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
            <Pagination
              from={currentPage * PAGE_SIZE + 1}
              to={currentPage * PAGE_SIZE + visible.length}
              total={filtered.length}
              onPrevious={currentPage > 0 ? () => setPage(currentPage - 1) : undefined}
              onNext={currentPage < pageCount - 1 ? () => setPage(currentPage + 1) : undefined}
            />
          </>
        )}
      </Card>
    </>
  );
}
