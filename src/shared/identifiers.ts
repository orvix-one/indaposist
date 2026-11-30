/** NIT o CI comparable: sin espacios, puntos ni guiones y en mayúsculas. Lo usan proveedores y clientes. */
export function normalizeTaxId(value: string): string {
  return value.toUpperCase().replace(/[\s.\-]/g, "");
}
