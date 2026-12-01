"use client";

/*
 * Pantalla de error común (IND-00.11). En la etapa de prueba un dato guardado en el navegador puede romper cada recarga:
 * por eso, además de reintentar, ofrece restablecer los datos de ejemplo y copiar el detalle para reportarlo.
 */

import { ClipboardCopy, RefreshCw, RotateCcw, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { SNAPSHOT_VERSION, clearSnapshot } from "@/shared/persistence";
import { Button, Card, EmptyState } from "@/shared/ui";
import styles from "./error-screen.module.css";

function describe(error: unknown): { message: string; digest?: string } {
  if (error instanceof Error) return { message: error.message, digest: (error as Error & { digest?: string }).digest };
  return { message: String(error) };
}

export function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  const [copied, setCopied] = useState(false);
  const [resetting, setResetting] = useState(false);
  const { message, digest } = describe(error);

  useEffect(() => {
    console.error(error);
  }, [error]);

  const copy = async () => {
    const detail = [
      `Fecha: ${new Date().toISOString()}`,
      `Página: ${window.location.pathname}`,
      `Error: ${message}`,
      digest ? `Código: ${digest}` : null,
      `Datos guardados: versión ${SNAPSHOT_VERSION}`,
      `Navegador: ${navigator.userAgent}`,
    ]
      .filter(Boolean)
      .join("\n");
    await navigator.clipboard.writeText(detail).catch(() => undefined);
    setCopied(true);
  };

  const reset = async () => {
    setResetting(true);
    await clearSnapshot().catch(() => undefined);
    window.location.reload();
  };

  return (
    <div className={styles.page}>
      <Card>
        <EmptyState
          icon={<TriangleAlert aria-hidden />}
          title="Algo falló en esta pantalla"
          description="Prueba primero «Reintentar». Si vuelve a fallar al recargar, restablece los datos de ejemplo. Copia el detalle y pégalo en la guía de la prueba para que lo revisemos."
          actions={
            <div className={styles.actions}>
              <Button variant="primary" leadingIcon={<RefreshCw aria-hidden />} onClick={retry}>
                Reintentar
              </Button>
              <Button leadingIcon={<ClipboardCopy aria-hidden />} onClick={copy}>
                {copied ? "Detalle copiado" : "Copiar detalle"}
              </Button>
              <Button variant="ghost" leadingIcon={<RotateCcw aria-hidden />} loading={resetting} onClick={reset}>
                Restablecer datos de ejemplo
              </Button>
            </div>
          }
        />
      </Card>
    </div>
  );
}
