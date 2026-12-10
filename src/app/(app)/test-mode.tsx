"use client";

/* Aviso de la etapa de prueba: los datos se guardan en este navegador y se pueden restablecer (IND-00.10). */

import { CopyX, FlaskConical, RotateCcw } from "lucide-react";
import { useState } from "react";
import { clearSnapshot, snapshotInfo } from "@/shared/persistence";
import { useOtherTabs } from "@/shared/persistence/tabs";
import { Alert, Badge, Button, Dialog } from "@/shared/ui";

export function TestModeButton() {
  const [open, setOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const { discarded } = snapshotInfo();
  const otherTabs = useOtherTabs();

  const reset = async () => {
    setResetting(true);
    await clearSnapshot();
    // Recarga completa: los módulos vuelven a arrancar con los datos de ejemplo.
    window.location.reload();
  };

  return (
    <>
      <Button size="sm" variant="ghost" leadingIcon={<FlaskConical aria-hidden />} onClick={() => setOpen(true)}>
        Modo prueba<span className="wide-only"> · datos en este navegador</span>
      </Button>
      {otherTabs > 0 && (
        <span title="Cada pestaña guarda su copia y la última que guarda gana: trabaja en una sola para no perder cambios.">
          <Badge tone="warning" dot>
            <CopyX aria-hidden width={12} height={12} /> Abierto en otra pestaña: usa una sola
          </Badge>
        </span>
      )}
      {open && (
        <Dialog
          open
          onClose={() => setOpen(false)}
          title="Modo prueba"
          description="Mientras se valida el sistema, lo que cargas se guarda solo en este navegador: no lo ven otras personas ni otros equipos, y se borra si limpias los datos del navegador."
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cerrar
              </Button>
              <Button variant="danger" leadingIcon={<RotateCcw aria-hidden />} loading={resetting} onClick={reset}>
                Restablecer datos de ejemplo
              </Button>
            </>
          }
        >
          {otherTabs > 0 && (
            <Alert tone="warning" title="El sistema está abierto en otra pestaña">
              Cada pestaña guarda su propia copia y la última que guarda gana. Cierra las demás para no perder cambios.
            </Alert>
          )}
          {discarded && (
            <Alert tone="warning" title="Se descartaron los datos guardados">
              Una actualización del sistema cambió la forma de los datos, así que se cargaron los datos de ejemplo.
            </Alert>
          )}
          <p>Restablecer borra boletas, pagos, despachos, cobros y catálogos cargados en este navegador y vuelve a los datos de ejemplo. No se puede deshacer.</p>
        </Dialog>
      )}
    </>
  );
}
