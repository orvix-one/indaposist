"use client";

/* Documentos digitales del proveedor (CI, poder y RAU). En memoria se guardan como enlaces locales del navegador. */

import { FileText, X } from "lucide-react";
import { useState } from "react";
import { Button, FileDropzone } from "@/shared/ui";
import type { SupplierDocument } from "../domain/supplier";
import styles from "./suppliers.module.css";

const DOCUMENT_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;

async function sha256(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Lee un archivo elegido por el usuario, o devuelve el motivo por el que no se acepta. */
async function readDocument(file: File): Promise<SupplierDocument | string> {
  if (!DOCUMENT_TYPES.includes(file.type)) return "Adjunta un PDF o una imagen.";
  if (file.size > MAX_DOCUMENT_BYTES) return "Supera los 20 MB.";
  return {
    name: file.name,
    kind: file.type === "application/pdf" ? "pdf" : "image",
    url: URL.createObjectURL(file),
    sha256: await sha256(file),
    sizeBytes: file.size,
  };
}

/** Enlace para abrir un documento ya cargado. */
export function DocumentLink({ document, label }: { document: SupplierDocument; label?: string }) {
  return (
    <a href={document.url} target="_blank" rel="noreferrer" className={styles.documentLink} title={document.name}>
      <FileText aria-hidden />
      {label ?? document.name}
    </a>
  );
}

/** Espacio para un documento: muestra el archivo cargado con opción de quitarlo, o la zona para adjuntarlo. */
export function DocumentSlot({
  id,
  title,
  document,
  onChange,
}: {
  id: string;
  title: string;
  document: SupplierDocument | null;
  onChange: (document: SupplierDocument | null) => void;
}) {
  const [error, setError] = useState<string | null>(null);

  if (document) {
    return (
      <div className={styles.documentChosen} id={id}>
        <DocumentLink document={document} />
        <Button size="sm" variant="ghost" iconOnly aria-label={`Quitar ${title.toLowerCase()}`} onClick={() => onChange(null)}>
          <X aria-hidden />
        </Button>
      </div>
    );
  }

  return (
    <div id={id}>
      <FileDropzone
        multiple={false}
        accept={DOCUMENT_TYPES.join(",")}
        title={title}
        hint={error ?? "PDF o imagen, hasta 20 MB."}
        onFiles={async (files) => {
          const result = await readDocument(files[0]);
          if (typeof result === "string") setError(result);
          else {
            setError(null);
            onChange(result);
          }
        }}
      />
    </div>
  );
}
