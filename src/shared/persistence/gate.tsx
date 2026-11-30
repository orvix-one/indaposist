"use client";

/* Espera a leer lo guardado en el navegador antes de montar los módulos, para que arranquen con esos datos. */

import { useEffect, useState, type ReactNode } from "react";
import { EmptyState, Spinner } from "../ui";
import { loadSnapshot } from "./index";

export function PersistenceGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    loadSnapshot().finally(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  return ready ? children : <EmptyState icon={<Spinner />} title="Cargando datos de prueba…" />;
}
