"use client";

import { FileSpreadsheet, FileSearch } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatMoney } from "@/shared/money";
import { Button, Card, EmptyState, PageHeader, TBody, THead, Table, Tabs, Td, Th, Toolbar } from "@/shared/ui";
import { buildXlsx, XLSX_MIME } from "@/shared/xlsx";
import { formatValue, reportSheet, type Column, type TotalLine } from "../domain/report";
import styles from "./reports.module.css";

export const REPORT_TABS = [
  { href: "/reportes/compras", label: "Compras" },
  { href: "/reportes/pagos", label: "Pagos" },
  { href: "/reportes/despachos", label: "Despachos" },
  { href: "/reportes/cobros", label: "Cobros" },
];

function download(bytes: Uint8Array, fileName: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: XLSX_MIME }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const generatedAt = () =>
  new Intl.DateTimeFormat("es-BO", { dateStyle: "short", timeStyle: "short", timeZone: "America/La_Paz" }).format(new Date());

/** Vista de un reporte: filtros, tabla y totales por moneda; exporta a XLSX exactamente lo que se ve. */
export function ReportView<R>({
  current,
  title,
  description,
  filters,
  filterSummary,
  columns,
  rows,
  rowKey,
  rowHref,
  totals,
  fileName,
}: {
  current: string;
  title: string;
  description: string;
  filters: ReactNode;
  filterSummary: string[];
  columns: Column<R>[];
  rows: R[];
  rowKey: (row: R) => string;
  rowHref?: (row: R) => string;
  totals: TotalLine[];
  fileName: string;
}) {
  const exportXlsx = () => download(buildXlsx([reportSheet({ title, filters: filterSummary, generatedAt: generatedAt(), columns, rows, totals })]), fileName);

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Análisis" }, { label: "Reportes" }]}
        title="Reportes"
        description={description}
        actions={
          <Button variant="primary" leadingIcon={<FileSpreadsheet aria-hidden />} disabled={rows.length === 0} onClick={exportXlsx}>
            Exportar XLSX
          </Button>
        }
      />
      <Tabs items={REPORT_TABS} current={current} label="Reportes" />
      <Card className={styles.reportCard}>
        <Toolbar bordered label="Filtros">
          {filters}
        </Toolbar>
        {rows.length === 0 ? (
          <EmptyState icon={<FileSearch aria-hidden />} title="Sin resultados" description="Cambia los filtros para ver otros registros." />
        ) : (
          <Table compact>
            <THead>
              <tr>
                {columns.map((column) => (
                  <Th key={column.key} numeric={column.kind !== "text" && column.kind !== "date"}>
                    {column.label}
                  </Th>
                ))}
              </tr>
            </THead>
            <TBody>
              {rows.map((row) => (
                <tr key={rowKey(row)}>
                  {columns.map((column, index) => {
                    const text = formatValue(column.kind, column.value(row));
                    return (
                      <Td key={column.key} numeric={column.kind !== "text" && column.kind !== "date"} className={styles.nowrap}>
                        {index === 0 && rowHref ? <Link href={rowHref(row)}>{text}</Link> : text}
                      </Td>
                    );
                  })}
                </tr>
              ))}
            </TBody>
          </Table>
        )}
        <div className={styles.totalsBar}>
          <span>
            {rows.length} registro{rows.length === 1 ? "" : "s"}
          </span>
          {totals.map((total) => (
            <span key={`${total.label}-${total.currency}`}>
              {total.label}: <strong>{formatMoney(total.cents, total.currency)}</strong>
            </span>
          ))}
        </div>
      </Card>
      <p className={styles.reportNote}>
        {title}: los importes se suman por moneda, sin conversión. La exportación incluye las mismas filas, columnas y filtros.
      </p>
    </>
  );
}
