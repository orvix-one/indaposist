"use client";

/* Aviso de la etapa de prueba: los datos se guardan en este navegador y se pueden restablecer (IND-00.10). */

import { FlaskConical, RotateCcw } from "lucide-react";
import { useState } from "react";
import { clearSnapshot, snapshotInfo } from "@/shared/persistence";
import { Alert, Button, Dialog } from "@/shared/ui";

export function TestModeButton() {
  const [open, setOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const { discarded } = snapshotInfo();

  const reset = async () => {
    setResetting(true);
    await clearSnapshot();
    // Recarga completa: los módulos vuelven a arrancar con los datos de ejemplo.
    window.location.reload();
  };

  return (
    <>
      <Button size="sm" variant="ghost" leadingIcon={<FlaskConical aria-hidden />} onClick={() => setOpen(true)}>
        Modo prueba · datos en este navegador
      </Button>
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
