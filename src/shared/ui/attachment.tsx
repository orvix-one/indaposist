"use client";

/* Adjunto de un registro (PDF o imagen). Mientras no hay almacenamiento, la URL es un enlace local del navegador. */

import { FileText, X } from "lucide-react";
import { useState } from "react";
import { Button } from "./button";
import { FileDropzone } from "./file-dropzone";
import styles from "./attachment.module.css";

export type Attachment = {
  name: string;
  kind: "pdf" | "image";
  url: string;
  sha256: string;
  sizeBytes: number;
  synthetic?: boolean;
};

const ATTACHMENT_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

async function sha256(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Lee un archivo elegido por el usuario, o devuelve el motivo por el que no se acepta. */
async function readAttachment(file: File): Promise<Attachment | string> {
  if (!ATTACHMENT_TYPES.includes(file.type)) return "Adjunta un PDF o una imagen.";
  if (file.size > MAX_ATTACHMENT_BYTES) return "Supera los 20 MB.";
  return {
    name: file.name,
    kind: file.type === "application/pdf" ? "pdf" : "image",
    url: URL.createObjectURL(file),
    sha256: await sha256(file),
    sizeBytes: file.size,
  };
}

/** Enlace para abrir un adjunto en otra pestaña. */
export function AttachmentLink({ attachment, label }: { attachment: Attachment; label?: string }) {
  return (
    <a href={attachment.url} target="_blank" rel="noreferrer" className={styles.link} title={attachment.name}>
      <FileText aria-hidden />
      {label ?? attachment.name}
    </a>
  );
}

/** Espacio para un adjunto: muestra el archivo cargado con opción de quitarlo, o la zona para adjuntarlo. */
export function AttachmentSlot({
  id,
  title,
  attachment,
  onChange,
  disabled,
}: {
  id: string;
  title: string;
  attachment: Attachment | null;
  onChange: (attachment: Attachment | null) => void;
  disabled?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);

  if (attachment) {
    return (
      <div className={styles.chosen} id={id}>
        <AttachmentLink attachment={attachment} />
        {!disabled && (
          <Button size="sm" variant="ghost" iconOnly aria-label={`Quitar: ${title.toLowerCase()}`} onClick={() => onChange(null)}>
            <X aria-hidden />
          </Button>
        )}
      </div>
    );
  }

  return (
    <div id={id}>
      <FileDropzone
        multiple={false}
        disabled={disabled}
        accept={ATTACHMENT_TYPES.join(",")}
        title={title}
        hint={error ?? "PDF o imagen, hasta 20 MB."}
        onFiles={async (files) => {
          const result = await readAttachment(files[0]);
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
