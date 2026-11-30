/* Fechas de negocio de INDAPO: siempre en hora de Bolivia (America/La_Paz), sin importar la zona del equipo. */

const TIME_ZONE = "America/La_Paz";

/** Fecha de hoy en Bolivia, AAAA-MM-DD. */
export function todayInLaPaz(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now);
}

const dateFormat = new Intl.DateTimeFormat("es-BO", { day: "2-digit", month: "short", year: "numeric", timeZone: TIME_ZONE });

/** «05 nov 2026» a partir de AAAA-MM-DD (o de una fecha y hora que empiece así). «—» si está vacía. */
export function formatDate(value: string): string {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return "—";
  return dateFormat.format(new Date(Date.UTC(year, month - 1, day, 12)));
}
