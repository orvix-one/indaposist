"use client";

/* Campos de un comprobante de pago, compartidos por el pago de una boleta y el de varias. */

import { FileText, X } from "lucide-react";
import { useCallback, useState } from "react";
import { currentUser } from "@/modules/access";
import { useCatalogs } from "@/modules/catalogs";
import type { Ticket } from "@/modules/intake";
import { CURRENCIES, currencySymbol, formatMoney, type Currency } from "@/shared/money";
import { Button, Field, FileDropzone, FormGrid, Input, Select, Textarea, cx, formLayout } from "@/shared/ui";
import { proposeGloss } from "../domain/payments";
import { PAYMENT_METHODS, type PayableTicket, type PaymentField, type PaymentInput, type PaymentKind, type PaymentMethod, type Receipt } from "../domain/types";
import { paymentMethodLabels } from "./labels";
import { todayInLaPaz } from "./payments-store";
import styles from "./purchasing.module.css";

const RECEIPT_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const MAX_RECEIPT_BYTES = 20 * 1024 * 1024;

export type PaymentErrors = Partial<Record<PaymentField | "form", string>>;

async function sha256(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Glosa propuesta para las boletas elegidas, con los nombres de producto y unidad del catálogo. */
export function useProposedGloss() {
  const { products, units } = useCatalogs();
  return useCallback(
    (rows: Array<{ ticket: Ticket; payable: PayableTicket }>, kind: PaymentKind = "payment") =>
      proposeGloss({
        kind,
        productName: products.find((product) => product.id === rows[0]?.ticket.fields.productId)?.name ?? "",
        unitName: units.find((unit) => unit.id === rows[0]?.payable.unitId)?.name ?? "",
        tickets: rows.map((row) => row.payable),
      }),
    [products, units],
  );
}

export function usePaymentForm(currency: Currency, gloss: string, kind: PaymentKind = "payment") {
  const [input, setInput] = useState<PaymentInput>(() => ({
    kind,
    paidOn: todayInLaPaz(),
    amount: "",
    currency,
    rate: "",
    method: "",
    bank: "",
    account: "",
    responsible: currentUser.name,
    gloss,
    notes: "",
    receipt: null,
  }));
  const [errors, setErrors] = useState<PaymentErrors>({});

  const patch = useCallback((values: Partial<PaymentInput>) => {
    setInput((current) => ({ ...current, ...values }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(values)) delete next[key as PaymentField];
      delete next.form;
      return next;
    });
  }, []);

  const attach = useCallback(
    async (files: File[]) => {
      const file = files[0];
      if (!RECEIPT_TYPES.includes(file.type)) return setErrors((current) => ({ ...current, receipt: "Adjunta un PDF o una imagen." }));
      if (file.size > MAX_RECEIPT_BYTES) return setErrors((current) => ({ ...current, receipt: "Supera los 20 MB." }));
      const receipt: Receipt = {
        name: file.name,
        kind: file.type === "application/pdf" ? "pdf" : "image",
        url: URL.createObjectURL(file),
        sha256: await sha256(file),
        sizeBytes: file.size,
      };
      patch({ receipt });
    },
    [patch],
  );

  return { input, patch, errors, setErrors, attach };
}

export function PaymentFields({
  input,
  patch,
  errors,
  attach,
  applied,
  limitCents,
  targetCurrency,
  target,
  onRegenerateGloss,
  onKindChange,
  advanceHint,
}: {
  input: PaymentInput;
  patch: (values: Partial<PaymentInput>) => void;
  errors: PaymentErrors;
  attach: (files: File[]) => void;
  /** Importe convertido a la moneda de las boletas, o null si faltan datos. */
  applied: bigint | null;
  /** Saldo máximo que puede cubrir el pago. */
  limitCents: bigint;
  targetCurrency: Currency;
  /** «la boleta» o «las boletas», para los textos. */
  target: string;
  onRegenerateGloss?: () => void;
  /** Al cambiar el concepto, por ejemplo para volver a proponer la glosa. */
  onKindChange?: (kind: PaymentKind) => void;
  /** Referencia del anticipo, si la boleta tiene precio abierto. */
  advanceHint?: string;
}) {
  const converts = input.currency !== targetCurrency;
  return (
    <FormGrid>
      <Field
        label="Concepto"
        htmlFor="pay-kind"
        className={formLayout.span2}
        hint={input.kind === "advance" ? (advanceHint ?? "Pago a cuenta antes de cerrar el precio.") : undefined}
      >
        <Select
          id="pay-kind"
          value={input.kind}
          onChange={(event) => {
            const kind = event.target.value as PaymentKind;
            patch({ kind });
            onKindChange?.(kind);
          }}
        >
          <option value="payment">Pago</option>
          <option value="advance">Anticipo</option>
        </Select>
      </Field>
      <Field label="Fecha del pago" htmlFor="pay-date" error={errors.paidOn}>
        <Input id="pay-date" type="date" value={input.paidOn} max={todayInLaPaz()} invalid={Boolean(errors.paidOn)} onChange={(event) => patch({ paidOn: event.target.value })} />
      </Field>
      <Field label="Método" htmlFor="pay-method" error={errors.method}>
        <Select id="pay-method" value={input.method} invalid={Boolean(errors.method)} onChange={(event) => patch({ method: event.target.value as PaymentMethod })}>
          <option value="">Seleccionar…</option>
          {PAYMENT_METHODS.map((method) => (
            <option key={method} value={method}>
              {paymentMethodLabels[method]}
            </option>
          ))}
        </Select>
      </Field>
      <div className={styles.amountRow}>
        <Field label="Importe" htmlFor="pay-amount" error={errors.amount}>
          <Input
            id="pay-amount"
            numeric
            inputMode="decimal"
            autoComplete="off"
            leading={currencySymbol[input.currency]}
            placeholder="0,00"
            value={input.amount}
            invalid={Boolean(errors.amount)}
            onChange={(event) => patch({ amount: event.target.value })}
          />
        </Field>
        <Field label="Moneda" htmlFor="pay-currency">
          <Select id="pay-currency" value={input.currency} onChange={(event) => patch({ currency: event.target.value as Currency })}>
            {CURRENCIES.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Tipo de cambio" htmlFor="pay-rate" error={errors.rate} hint="Bs por dólar vigente en la fecha del pago.">
        <Input id="pay-rate" numeric inputMode="decimal" autoComplete="off" placeholder="6,96" value={input.rate} invalid={Boolean(errors.rate)} onChange={(event) => patch({ rate: event.target.value })} />
      </Field>
      <p className={cx(styles.appliedHint, applied !== null && applied > limitCents && styles.appliedOver)} aria-live="polite">
        {applied === null
          ? `Completa importe y tipo de cambio para ver cuánto se aplica a ${target}.`
          : `Se aplican ${formatMoney(applied, targetCurrency)} a ${target}${converts ? ", convertidos con este tipo de cambio" : ""}.`}
      </p>
      <Field label="Banco" htmlFor="pay-bank" error={errors.bank}>
        <Input id="pay-bank" value={input.bank} autoComplete="off" invalid={Boolean(errors.bank)} onChange={(event) => patch({ bank: event.target.value })} />
      </Field>
      <Field label="Cuenta bancaria" htmlFor="pay-account" error={errors.account}>
        <Input id="pay-account" value={input.account} autoComplete="off" invalid={Boolean(errors.account)} onChange={(event) => patch({ account: event.target.value })} />
      </Field>
      <Field label="Responsable del pago" htmlFor="pay-responsible" error={errors.responsible} className={formLayout.span2}>
        <Input id="pay-responsible" value={input.responsible} invalid={Boolean(errors.responsible)} onChange={(event) => patch({ responsible: event.target.value })} />
      </Field>
      <Field
        label="Glosa"
        htmlFor="pay-gloss"
        error={errors.gloss}
        className={formLayout.span2}
        hint="Texto para Contabilidad. Formato provisional hasta que Administración lo confirme."
        aside={
          onRegenerateGloss ? (
            <Button size="sm" variant="ghost" onClick={onRegenerateGloss}>
              Volver a proponer
            </Button>
          ) : undefined
        }
      >
        <Textarea id="pay-gloss" value={input.gloss} invalid={Boolean(errors.gloss)} onChange={(event) => patch({ gloss: event.target.value })} />
      </Field>
      <Field label="Comprobante" htmlFor="pay-receipt" error={errors.receipt} className={formLayout.span2}>
        {input.receipt ? (
          <div className={styles.receiptChosen} id="pay-receipt">
            <FileText aria-hidden />
            <span>{input.receipt.name}</span>
            <Button size="sm" variant="ghost" iconOnly aria-label="Quitar comprobante" onClick={() => patch({ receipt: null })}>
              <X aria-hidden />
            </Button>
          </div>
        ) : (
          <FileDropzone multiple={false} accept={RECEIPT_TYPES.join(",")} title="Adjuntar comprobante" hint="PDF o imagen, hasta 20 MB." onFiles={attach} />
        )}
      </Field>
      <Field label="Observaciones" htmlFor="pay-notes" optional className={formLayout.span2}>
        <Textarea id="pay-notes" value={input.notes} onChange={(event) => patch({ notes: event.target.value })} />
      </Field>
    </FormGrid>
  );
}
