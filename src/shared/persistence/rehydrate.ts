/* Funciones puras del guardado local: buscar y reemplazar enlaces «blob:» dentro de cualquier estructura. */

/** Enlaces temporales del navegador (URL.createObjectURL) que aparecen en el valor. */
export function collectBlobUrls(value: unknown, found: Set<string> = new Set()): Set<string> {
  if (typeof value === "string") {
    if (value.startsWith("blob:")) found.add(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectBlobUrls(item, found);
  } else if (value && typeof value === "object") {
    for (const item of Object.values(value)) collectBlobUrls(item, found);
  }
  return found;
}

/** Copia del valor con los textos reemplazados según el mapa (por ejemplo, enlaces viejos por nuevos). */
export function replaceStrings<T>(value: T, replacements: Map<string, string>): T {
  if (typeof value === "string") return (replacements.get(value) ?? value) as T;
  if (Array.isArray(value)) return value.map((item) => replaceStrings(item, replacements)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceStrings(item, replacements)])) as T;
  }
  return value;
}
