import { divideRounded, formatScaled, parseScaled, productToCents } from "../../../shared/money.ts";
import type { FieldPath, QualityKey, QuantityUnit, Suggestions, Ticket, TicketFields, TicketStatus } from "./types.ts";
import { QUALITY_KEYS } from "./types.ts";

export const CONFIDENCE_THRESHOLD = 0.85;

// Absorbe el redondeo de los descuentos de calidad impresos con decimales; valor provisorio hasta que Administración lo confirme.
export const WEIGHT_TOLERANCE_KG = 1;

export const SUBMIT_REQUIRED: FieldPath[] = [
  "issuerId",
  "siteId",
  "campaignId",
  "productId",
  "scaleTicket",
  "weighedAt",
  "supplierId",
  "plate",
  "grossKg",
  "tareKg",
  "netKg",
  "liquidKg",
  "officeArrivalDate",
  "documentType",
  "quantity",
  "price",
];

export const QUANTITY_DECIMALS = 3;
export const PRICE_DECIMALS = 2;

/** Importe de la boleta en centavos de su moneda: carga × precio. Null si falta alguno o no es válido. */
export function ticketAmountCents(fields: Pick<TicketFields, "quantity" | "price">): bigint | null {
  const quantity = parseScaled(fields.quantity, QUANTITY_DECIMALS);
  const price = parseScaled(fields.price, PRICE_DECIMALS);
  if (quantity === null || price === null) return null;
  return productToCents(quantity, QUANTITY_DECIMALS, price, PRICE_DECIMALS);
}

/** Carga a pagar en gramos (entero exacto), para sumar toneladas sin redondeos. Null si falta o no es válida. */
export function ticketLoadGrams(fields: Pick<TicketFields, "quantity" | "quantityUnit">): bigint | null {
  const quantity = parseScaled(fields.quantity, QUANTITY_DECIMALS);
  if (quantity === null) return null;
  return fields.quantityUnit === "kg" ? quantity : quantity * 1000n;
}

/** Peso líquido expresado en la unidad elegida, para usarlo como carga a pagar. */
export function liquidQuantity(fields: Pick<TicketFields, "liquidKg">, unit: QuantityUnit): string | null {
  const kg = parseScaled(fields.liquidKg, QUANTITY_DECIMALS);
  if (kg === null) return null;
  return formatScaled(unit === "kg" ? kg : divideRounded(kg, 1000n), QUANTITY_DECIMALS, 0);
}

const TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  draft: ["in_review"],
  in_review: ["approved", "observed", "rejected"],
  observed: ["in_review"],
  approved: [],
  rejected: [],
};

export function canTransition(from: TicketStatus, to: TicketStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export type TicketDecision = "approved" | "observed" | "rejected";

/* Observar y rechazar exigen motivo; aprobar admite un comentario opcional. */
export function validateDecision(from: TicketStatus, decision: TicketDecision, comment: string): string | null {
  if (!canTransition(from, decision)) return "La boleta no está en revisión.";
  if (decision !== "approved" && comment.trim() === "") return "Indica el motivo.";
  return null;
}

export function isEditable(status: TicketStatus): boolean {
  return status === "draft" || status === "observed";
}

export function parseDecimal(raw: string): number | null {
  const value = raw.trim().replace(/\s/g, "");
  if (value === "") return null;
  let normalized: string;
  if (value.includes(",")) normalized = value.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(value)) normalized = value.replace(/\./g, "");
  else normalized = value;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function getFieldValue(fields: TicketFields, path: FieldPath): string {
  if (path.startsWith("quality.")) {
    const [, key, column] = path.split(".") as [string, QualityKey, "percent" | "discountKg"];
    return fields.quality[key][column];
  }
  return String(fields[path as keyof TicketFields] ?? "");
}

export function setFieldValue(fields: TicketFields, path: FieldPath, value: string): TicketFields {
  if (path.startsWith("quality.")) {
    const [, key, column] = path.split(".") as [string, QualityKey, "percent" | "discountKg"];
    return { ...fields, quality: { ...fields.quality, [key]: { ...fields.quality[key], [column]: value } } };
  }
  return { ...fields, [path]: value };
}

export type WeightCheck = { expected: number | null; actual: number | null; ok: boolean };

function check(expected: number | null, actual: number | null): WeightCheck {
  if (expected === null || actual === null) return { expected, actual, ok: true };
  return { expected, actual, ok: Math.abs(expected - actual) <= WEIGHT_TOLERANCE_KG };
}

export function qualityDiscountTotal(fields: TicketFields): number | null {
  const values = QUALITY_KEYS.map((key) => parseDecimal(fields.quality[key].discountKg));
  if (values.every((value) => value === null)) return null;
  return values.reduce<number>((sum, value) => sum + (value ?? 0), 0);
}

export function weightChecks(fields: TicketFields) {
  const gross = parseDecimal(fields.grossKg);
  const tare = parseDecimal(fields.tareKg);
  const net = parseDecimal(fields.netKg);
  const discount = parseDecimal(fields.discountKg);
  const liquid = parseDecimal(fields.liquidKg);
  const qualityTotal = qualityDiscountTotal(fields);

  return {
    net: check(gross !== null && tare !== null ? gross - tare : null, net),
    discount: check(qualityTotal, discount),
    liquid: check(net !== null && discount !== null ? net - discount : null, liquid),
  };
}

/** Carga máxima creíble de un camión, en toneladas (provisional, D07). */
export const MAX_TRUCK_TONNES = 60;

export type LoadCheck = {
  /** Cómo se leyó la carga, por ejemplo «27,256 t», o null si no es un número válido. */
  reading: string | null;
  warnings: string[];
};

/**
 * Revisa la carga a pagar: muestra cómo se leyó y avisa si es inverosímil. En Bolivia el punto separa miles,
 * así que «27.256» se lee como 27.256 t y no como 27,256 t; estos avisos lo hacen visible (IND-00.11).
 */
export function checkLoad(fields: Pick<TicketFields, "quantity" | "quantityUnit" | "netKg">): LoadCheck {
  const quantity = parseScaled(fields.quantity, QUANTITY_DECIMALS);
  if (quantity === null) return { reading: null, warnings: [] };
  const reading = `${formatScaled(quantity, QUANTITY_DECIMALS, 0)} ${fields.quantityUnit}`;
  const grams = fields.quantityUnit === "kg" ? quantity : quantity * 1000n;
  const warnings: string[] = [];
  const net = parseScaled(fields.netKg, QUANTITY_DECIMALS);
  const decimalHint = fields.quantity.includes(".") && !fields.quantity.includes(",") ? " Si quisiste escribir decimales, usa coma: 27,256." : "";
  if (grams > BigInt(MAX_TRUCK_TONNES) * 1_000_000n) {
    warnings.push(`Más de ${MAX_TRUCK_TONNES} t no entra en un camión.${decimalHint}`);
  } else if (net !== null && grams > net + 1_000n) {
    warnings.push(`La carga supera el peso neto (${formatScaled(net, QUANTITY_DECIMALS, 0)} kg).${decimalHint}`);
  }
  return { reading, warnings };
}

export function lowConfidenceFields(suggestions: Suggestions): FieldPath[] {
  return (Object.entries(suggestions) as [FieldPath, { confidence: number }][])
    .filter(([, suggestion]) => suggestion.confidence < CONFIDENCE_THRESHOLD)
    .map(([path]) => path);
}

export function pendingVerification(ticket: Pick<Ticket, "suggestions">, fields: TicketFields, verified: FieldPath[]): FieldPath[] {
  return lowConfidenceFields(ticket.suggestions).filter((path) => {
    if (verified.includes(path)) return false;
    return getFieldValue(fields, path) === ticket.suggestions[path]?.value;
  });
}

export type SubmitIssues = {
  fieldErrors: Partial<Record<FieldPath, string>>;
  pending: FieldPath[];
};

export function validateForSubmit(
  ticket: Pick<Ticket, "suggestions">,
  fields: TicketFields,
  verified: FieldPath[],
): SubmitIssues {
  const fieldErrors: Partial<Record<FieldPath, string>> = {};

  for (const path of SUBMIT_REQUIRED) {
    if (getFieldValue(fields, path).trim() === "") fieldErrors[path] = "Campo obligatorio.";
  }
  if (fields.archived && fields.archiveLocation.trim() === "") {
    fieldErrors.archiveLocation = "Indica dónde se archivó el original.";
  }

  const numeric: FieldPath[] = ["grossKg", "tareKg", "netKg", "discountKg", "liquidKg"];
  for (const path of numeric) {
    const raw = getFieldValue(fields, path);
    if (raw.trim() !== "" && parseDecimal(raw) === null) fieldErrors[path] = "Número no válido.";
  }

  const decimals: [FieldPath, number][] = [
    ["quantity", QUANTITY_DECIMALS],
    ["price", PRICE_DECIMALS],
  ];
  for (const [path, places] of decimals) {
    const raw = getFieldValue(fields, path);
    if (raw.trim() === "") continue;
    const value = parseScaled(raw, places);
    if (value === null) fieldErrors[path] = `Número no válido (hasta ${places} decimales).`;
    else if (value === 0n) fieldErrors[path] = "Debe ser mayor que cero.";
  }

  const checks = weightChecks(fields);
  if (!checks.net.ok) fieldErrors.netKg ??= "No coincide con bruto − tara.";
  if (!checks.discount.ok) fieldErrors.discountKg ??= "No coincide con la suma de la tabla de calidad.";
  if (!checks.liquid.ok) fieldErrors.liquidKg ??= "No coincide con neto − descuento.";

  return { fieldErrors, pending: pendingVerification(ticket, fields, verified) };
}

export function hasIssues(issues: SubmitIssues): boolean {
  return Object.keys(issues.fieldErrors).length > 0 || issues.pending.length > 0;
}

function identityPart(raw: string): string {
  return raw.replace(/[\s.\-]/g, "").replace(/^0+/, "").toUpperCase();
}

export function findDuplicateTicket(
  tickets: Pick<Ticket, "id" | "fields">[],
  fields: Pick<TicketFields, "issuerId" | "scaleTicket" | "folio">,
): string | undefined {
  if (!fields.issuerId) return undefined;
  const keys = (["scaleTicket", "folio"] as const)
    .map((name) => [name, identityPart(fields[name])] as const)
    .filter(([, value]) => value !== "");
  if (keys.length === 0) return undefined;
  const [name, value] = keys[0];
  return tickets.find((ticket) => ticket.fields.issuerId === fields.issuerId && identityPart(ticket.fields[name]) === value)?.id;
}
