"use client";

/* Datos de un RAU: dueño, documentos y propiedades. Lo usan la ficha del proveedor y el alta desde la boleta. */

import { Plus, Trash2 } from "lucide-react";
import { AttachmentLink, AttachmentSlot, Button, Checkbox, Field, FormGrid, Input } from "@/shared/ui";
import { formatRauHectares, formatTonnes, rauLimitGrams } from "../domain/rau";
import { newRauProperty, type Rau, type RauErrors, type RauProperty, type SupplierInput } from "../domain/supplier";
import styles from "./suppliers.module.css";

export function RauEditor({
  rau,
  supplier,
  errors,
  onChange,
}: {
  rau: Rau;
  supplier: Pick<SupplierInput, "name" | "taxId" | "idDocument">;
  errors: RauErrors;
  onChange: (patch: Partial<Rau>) => void;
}) {
  const id = (field: string) => `rau-${rau.id}-${field}`;
  const limit = rauLimitGrams(rau);
  const setProperty = (propertyId: string, patch: Partial<RauProperty>) =>
    onChange({ properties: rau.properties.map((property) => (property.id === propertyId ? { ...property, ...patch } : property)) });

  return (
    <div className={styles.rauEditor}>
      <FormGrid>
        <Field label="Número de RAU" htmlFor={id("number")} error={errors.number}>
          <Input id={id("number")} value={rau.number} invalid={Boolean(errors.number)} onChange={(event) => onChange({ number: event.target.value })} />
        </Field>
        <Field label="RAU en digital" htmlFor={id("document")} optional>
          <AttachmentSlot id={id("document")} title="Adjuntar RAU" attachment={rau.document} onChange={(document) => onChange({ document })} />
        </Field>
      </FormGrid>

      <Checkbox
        label="El dueño es el proveedor"
        description="Se usan el nombre, la CI y la CI digital del proveedor. No hace falta poder."
        checked={rau.ownerIsSupplier}
        onChange={(event) => onChange({ ownerIsSupplier: event.target.checked })}
      />

      {rau.ownerIsSupplier ? (
        <p className={styles.rauOwner}>
          Dueño: {supplier.name.trim() || "el proveedor"}
          {supplier.taxId.trim() && ` · ${supplier.taxId.trim()}`}
          {supplier.idDocument ? <AttachmentLink attachment={supplier.idDocument} /> : <span className={styles.missing}>Sin CI digital del proveedor</span>}
        </p>
      ) : (
        <FormGrid>
          <Field label="Nombre del dueño" htmlFor={id("owner-name")} error={errors.ownerName}>
            <Input id={id("owner-name")} value={rau.ownerName} invalid={Boolean(errors.ownerName)} onChange={(event) => onChange({ ownerName: event.target.value })} />
          </Field>
          <Field label="CI del dueño" htmlFor={id("owner-tax")} error={errors.ownerTaxId} hint="Ej. CI 5928374 SC">
            <Input id={id("owner-tax")} value={rau.ownerTaxId} invalid={Boolean(errors.ownerTaxId)} onChange={(event) => onChange({ ownerTaxId: event.target.value })} />
          </Field>
          <Field label="CI del dueño en digital" htmlFor={id("owner-id-document")} optional>
            <AttachmentSlot id={id("owner-id-document")} title="Adjuntar CI del dueño" attachment={rau.ownerIdDocument} onChange={(ownerIdDocument) => onChange({ ownerIdDocument })} />
          </Field>
          <Field label="Poder" htmlFor={id("power")} optional hint="Poder que el dueño otorga al proveedor.">
            <AttachmentSlot id={id("power")} title="Adjuntar poder" attachment={rau.powerOfAttorney} onChange={(powerOfAttorney) => onChange({ powerOfAttorney })} />
          </Field>
        </FormGrid>
      )}

      <div className={styles.rauProperties}>
        <span className={styles.rauPropertiesTitle}>
          Propiedades
          <span className={styles.missing}>
            {limit === null ? "Hectáreas certificadas en el RAU." : `${formatRauHectares(rau)} permiten comprar ${formatTonnes(limit)} por campaña.`}
          </span>
        </span>
        {errors.properties && <p className={styles.rauError}>{errors.properties}</p>}
        {rau.properties.map((property, index) => {
          const hectaresError = errors[`properties.${property.id}.hectares`];
          return (
            <div key={property.id} className={styles.propertyRow}>
              <Field label={`Propiedad ${index + 1}`} htmlFor={id(`${property.id}-name`)} optional>
                <Input id={id(`${property.id}-name`)} value={property.name} onChange={(event) => setProperty(property.id, { name: event.target.value })} />
              </Field>
              <Field label="Hectáreas" htmlFor={id(`${property.id}-hectares`)} error={hectaresError}>
                <Input
                  id={id(`${property.id}-hectares`)}
                  numeric
                  inputMode="decimal"
                  trailing="ha"
                  value={property.hectares}
                  invalid={Boolean(hectaresError)}
                  onChange={(event) => setProperty(property.id, { hectares: event.target.value })}
                />
              </Field>
              <Button
                size="sm"
                variant="ghost"
                iconOnly
                aria-label={`Quitar propiedad ${index + 1}`}
                disabled={rau.properties.length === 1}
                onClick={() => onChange({ properties: rau.properties.filter((row) => row.id !== property.id) })}
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
          );
        })}
        <div>
          <Button size="sm" variant="ghost" leadingIcon={<Plus aria-hidden />} onClick={() => onChange({ properties: [...rau.properties, newRauProperty()] })}>
            Propiedad
          </Button>
        </div>
      </div>
    </div>
  );
}
