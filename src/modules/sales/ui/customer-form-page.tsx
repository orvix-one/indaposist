"use client";

import { Landmark } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { RemoveDialog } from "@/modules/catalogs";
import { useUnsavedChanges } from "@/shared/use-unsaved-changes";
import { Alert, Badge, Button, Card, CardFooter, CardHeader, EmptyState, Field, FormGrid, FormSection, Input, PageHeader, Switch, buttonClass, formLayout } from "@/shared/ui";
import { EMPTY_CUSTOMER, type Customer, type CustomerErrors, type CustomerInput } from "../domain/customer";
import { CUSTOMERS_ROUTE } from "./customers-list";
import { useSales } from "./sales-store";
import styles from "./sales.module.css";

/* `children` recibe las secciones de la ficha que dependen de otros registros, como los despachos y el saldo. */
export function CustomerFormPage({ customerId, children }: { customerId?: string; children?: ReactNode }) {
  const { customers } = useSales();
  // La ficha se vuelve a montar al guardar (cambia updatedAt): el aviso «Cambios guardados» se recuerda aquí.
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const record = customerId ? customers.find((row) => row.id === customerId) : undefined;
  const crumbs = [{ label: "Ventas" }, { label: "Clientes", href: CUSTOMERS_ROUTE }];

  if (customerId && !record) {
    return (
      <>
        <PageHeader breadcrumbs={[...crumbs, { label: "No encontrado" }]} title="Cliente no encontrado" />
        <Card>
          <EmptyState
            icon={<Landmark aria-hidden />}
            title="Este cliente no existe"
            description="Puede que se haya eliminado o que el enlace sea incorrecto."
            actions={
              <Link href={CUSTOMERS_ROUTE} className={buttonClass({ size: "sm" })}>
                Volver a clientes
              </Link>
            }
          />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader breadcrumbs={[...crumbs, { label: record ? record.name : "Nuevo" }]} title={record ? record.name : "Nuevo cliente"} />
      <CustomerForm key={record?.updatedAt ?? "new"} record={record} justSaved={savedAt !== null && savedAt === record?.updatedAt} onSaved={setSavedAt} />
      {record && children}
    </>
  );
}

function valuesOf(record: Customer): CustomerInput {
  const { name, taxId, city, phone, contact, active } = record;
  return { name, taxId, city, phone, contact, active };
}

function CustomerForm({ record, justSaved = false, onSaved }: { record?: Customer; justSaved?: boolean; onSaved?: (updatedAt: string) => void }) {
  const router = useRouter();
  const { saveCustomer, removeCustomer, customerUsage } = useSales();
  const [initial] = useState<CustomerInput>(() => (record ? valuesOf(record) : EMPTY_CUSTOMER));
  const [values, setValues] = useState<CustomerInput>(initial);
  useUnsavedChanges(JSON.stringify(values) !== JSON.stringify(initial));
  const [errors, setErrors] = useState<CustomerErrors>({});
  const [saved, setSaved] = useState(justSaved);
  const [removing, setRemoving] = useState(false);

  const set = <K extends keyof CustomerInput>(key: K, value: CustomerInput[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setSaved(false);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = saveCustomer(values, record?.id);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    if (record) {
      setSaved(true);
      onSaved?.(result.row.updatedAt);
    }
    else router.push(`${CUSTOMERS_ROUTE}/${result.row.id}`);
  };

  return (
    <form onSubmit={submit} noValidate>
      <Card>
        <CardHeader
          title="Datos del cliente"
          actions={
            record && (
              <Badge tone={record.active ? "success" : "neutral"} dot>
                {record.active ? "Activo" : "Inactivo"}
              </Badge>
            )
          }
        />
        <div className={styles.formBody}>
          {saved && <Alert tone="success" title="Cambios guardados" />}
          <FormSection title="Identificación" description="Tal como figura en las facturas o remisiones.">
            <FormGrid>
              <Field label="Nombre o razón social" htmlFor="customer-name" error={errors.name} className={formLayout.spanFull}>
                <Input id="customer-name" value={values.name} autoFocus={!record} invalid={Boolean(errors.name)} onChange={(event) => set("name", event.target.value)} />
              </Field>
              <Field label="NIT o CI" htmlFor="customer-tax" error={errors.taxId} hint="Ej. NIT 1020304025">
                <Input id="customer-tax" value={values.taxId} invalid={Boolean(errors.taxId)} onChange={(event) => set("taxId", event.target.value)} />
              </Field>
              <Field label="Ciudad" htmlFor="customer-city" optional>
                <Input id="customer-city" value={values.city} onChange={(event) => set("city", event.target.value)} />
              </Field>
            </FormGrid>
          </FormSection>
          <FormSection title="Contacto">
            <FormGrid>
              <Field label="Persona de contacto" htmlFor="customer-contact" optional>
                <Input id="customer-contact" value={values.contact} onChange={(event) => set("contact", event.target.value)} />
              </Field>
              <Field label="Teléfono" htmlFor="customer-phone" optional error={errors.phone}>
                <Input id="customer-phone" type="tel" inputMode="tel" value={values.phone} invalid={Boolean(errors.phone)} onChange={(event) => set("phone", event.target.value)} />
              </Field>
            </FormGrid>
          </FormSection>
          {record && (
            <FormSection title="Estado">
              <Switch
                label="Activo"
                description="Los clientes inactivos no aparecen al registrar despachos nuevos."
                checked={values.active}
                onChange={(event) => set("active", event.target.checked)}
              />
            </FormSection>
          )}
        </div>
        <CardFooter
          start={
            record && (
              <Button variant="ghost" onClick={() => setRemoving(true)}>
                Eliminar
              </Button>
            )
          }
        >
          <Link href={CUSTOMERS_ROUTE} className={buttonClass({ variant: "ghost" })}>
            {record ? "Volver" : "Cancelar"}
          </Link>
          <Button type="submit" variant="primary">
            {record ? "Guardar cambios" : "Crear cliente"}
          </Button>
        </CardFooter>
      </Card>

      {record && removing && (
        <RemoveDialog
          name={record.name}
          usage={customerUsage(record.id)}
          retired={!record.active}
          retireLabel="Desactivar"
          newRecords="los despachos nuevos"
          onClose={() => setRemoving(false)}
          onRemove={async () => {
            router.push(CUSTOMERS_ROUTE);
            removeCustomer(record.id);
          }}
          onRetire={async () => saveCustomer({ ...valuesOf(record), active: false }, record.id)}
        />
      )}
    </form>
  );
}
