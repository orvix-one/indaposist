"use client";

/* Errores en el layout raíz: reemplaza la página completa, así que trae su propio html y body. */

import "./globals.css";
import { ErrorScreen } from "./error-screen";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="es-BO">
      <body>
        <ErrorScreen error={error} retry={retry} />
      </body>
    </html>
  );
}
