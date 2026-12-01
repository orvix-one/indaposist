/*
 * Guardado local para la etapa de prueba (IND-00.10): el estado en memoria de cada módulo se copia a IndexedDB
 * de este navegador y se restaura al recargar. No se comparte entre equipos. Se retira al pasar a Supabase.
 * IndexedDB guarda bigint y Blob tal cual; los archivos adjuntos se guardan aparte y se les da un enlace nuevo al cargar.
 */

import { collectBlobUrls, replaceStrings } from "./rehydrate";

/** Subir al cambiar la forma o los datos de ejemplo: lo guardado con otra versión se descarta. 2: campaña de ejemplo hasta diciembre. */
export const SNAPSHOT_VERSION = 2;

const DB_NAME = "indapo-prueba";
const SLICES = "slices";
const FILES = "files";
const META_KEY = "__meta__";

type Meta = { version: number; savedAt: string };

let restored = new Map<string, unknown>();
let restoredAt: string | null = null;
let discarded = false;
const pending = new Map<string, unknown>();
let timer: ReturnType<typeof setTimeout> | null = null;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(SLICES);
      request.result.createObjectStore(FILES);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function done(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

function readAll(db: IDBDatabase, store: string): Promise<Map<string, unknown>> {
  return new Promise((resolve, reject) => {
    const entries = new Map<string, unknown>();
    const request = db.transaction(store).objectStore(store).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return resolve(entries);
      entries.set(String(cursor.key), cursor.value);
      cursor.continue();
    };
    request.onerror = () => reject(request.error);
  });
}

let loading: Promise<void> | null = null;

/**
 * Lee lo guardado antes de montar los módulos. Si la versión no coincide, lo descarta y arranca con los datos de ejemplo.
 * Los archivos reciben enlaces nuevos; archivos y datos se reescriben juntos con esos enlaces. Se ejecuta una sola vez.
 */
export function loadSnapshot(): Promise<void> {
  loading ??= restore();
  return loading;
}

async function restore(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  try {
    const db = await openDb();
    const slices = await readAll(db, SLICES);
    const meta = slices.get(META_KEY) as Meta | undefined;
    slices.delete(META_KEY);
    if (!meta) return;
    if (meta.version !== SNAPSHOT_VERSION) {
      discarded = true;
      await clearSnapshot();
      return;
    }
    const files = await readAll(db, FILES);
    const renamed = new Map<string, string>();
    for (const [oldUrl, blob] of files) renamed.set(oldUrl, URL.createObjectURL(blob as Blob));
    restored = new Map([...slices].map(([key, value]) => [key, replaceStrings(value, renamed)]));
    const write = db.transaction([SLICES, FILES], "readwrite");
    write.objectStore(FILES).clear();
    for (const [oldUrl, newUrl] of renamed) write.objectStore(FILES).put(files.get(oldUrl), newUrl);
    for (const [key, value] of restored) write.objectStore(SLICES).put(value, key);
    await done(write);
    restoredAt = meta.savedAt;
  } catch (error) {
    console.error("persistencia: no se pudo restaurar", error);
    restored = new Map();
  }
}

/** Valor guardado de un módulo, o undefined para arrancar con los datos de ejemplo. */
export function restoredSlice<T>(key: string): T | undefined {
  return restored.get(key) as T | undefined;
}

export function snapshotInfo(): { restoredAt: string | null; discarded: boolean } {
  return { restoredAt, discarded };
}

async function flush() {
  timer = null;
  const batch = new Map(pending);
  pending.clear();
  try {
    const db = await openDb();
    const known = await readAll(db, FILES);
    // Los archivos se copian mientras su enlace temporal sigue vivo en esta pestaña.
    const blobs = new Map<string, Blob>();
    for (const value of batch.values()) {
      for (const url of collectBlobUrls(value)) {
        if (known.has(url) || blobs.has(url)) continue;
        const blob = await fetch(url)
          .then((response) => response.blob())
          .catch(() => null);
        if (blob) blobs.set(url, blob);
      }
    }
    const write = db.transaction([SLICES, FILES], "readwrite");
    for (const [key, value] of batch) write.objectStore(SLICES).put(value, key);
    for (const [url, blob] of blobs) write.objectStore(FILES).put(blob, url);
    write.objectStore(SLICES).put({ version: SNAPSHOT_VERSION, savedAt: new Date().toISOString() } satisfies Meta, META_KEY);
    await done(write);
  } catch (error) {
    console.error("persistencia: no se pudo guardar", error);
  }
}

/** Programa el guardado del estado de un módulo. Agrupa los cambios de medio segundo. */
export function saveSlice(key: string, value: unknown): void {
  if (typeof indexedDB === "undefined") return;
  pending.set(key, value);
  if (!timer) timer = setTimeout(flush, 500);
}

/** Borra todo lo guardado en este navegador. */
export async function clearSnapshot(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  if (timer) clearTimeout(timer);
  timer = null;
  pending.clear();
  const db = await openDb();
  const write = db.transaction([SLICES, FILES], "readwrite");
  write.objectStore(SLICES).clear();
  write.objectStore(FILES).clear();
  await done(write);
}
