"use client";

import { Plus, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { RemoveDialog, campaignLabel, useCatalogs } from "@/modules/catalogs";
import { useUnsavedChanges } from "@/shared/use-unsaved-changes";
import {
  Alert,
  AttachmentSlot,
  Badge,
  Button,
  Card,
  CardFooter,
  CardHeader,
  EmptyState,
  Field,
  FormGrid,
  FormSection,
  Input,
  PageHeader,
  Select,
  Spinner,
  Switch,
  buttonClass,
  formLayout,
} from "@/shared/ui";
import { RAU_COUNTED_STATUSES, formatHectares, formatTonnes, rauLimitGrams, supplierRauUsage, ticketRauId, type RauUsage } from "../domain/rau";
import { EMPTY_SUPPLIER, rauErrorKey, type Rau, type Supplier, type SupplierErrors, type SupplierInput } from "../domain/supplier";
import { useTickets } from "./intake-store";
import { RAU_RULE, RauMeter, RauStatusBadge, usageSummary } from "./rau";
import { SUPPLIERS_ROUTE } from "./suppliers-list";
import { useSuppliers } from "./suppliers-store";
import styles from "./suppliers.module.css";

/* `children` permite que la ruta agregue secciones de otros módulos (por ejemplo, la cuenta del proveedor) en la ficha. */
export function SupplierFormPage({ supplierId, children }: { supplierId?: string; children?: ReactNode }) {
  const { suppliers, loading } = useSuppliers();
  // La ficha se vuelve a montar al guardar (cambia updatedAt): el aviso «Cambios guardados» se recuerda aquí.
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const record = supplierId ? suppliers.find((row) => row.id === supplierId) : undefined;
  const crumbs = [{ label: "Recepción" }, { label: "Proveedores", href: SUPPLIERS_ROUTE }];

  if (supplierId && loading) {
    return <EmptyState icon={<Spinner />} title="Cargando proveedor…" />;
  }

  if (supplierId && !record) {
    return (
      <>
        <PageHeader breadcrumbs={[...crumbs, { label: "No encontrado" }]} title="Proveedor no encontrado" />
        <Card>
          <EmptyState
            icon={<Users aria-hidden />}
            title="Este proveedor no existe"
            description="Puede que se haya eliminado o que el enlace sea incorrecto."
            actions={
              <Link href={SUPPLIERS_ROUTE} className={buttonClass({ size: "sm" })}>
                Volver a proveedores
              </Link>
            }
          />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[...crumbs, { label: record ? record.name : "Nuevo" }]}
        title={record ? record.name : "Nuevo proveedor"}
      />
      <SupplierForm key={record?.updatedAt ?? "new"} record={record} justSaved={savedAt !== null && savedAt === record?.updatedAt} onSaved={setSavedAt} />
      {record && children}
    </>
  );
}

function valuesOf(record: Supplier): SupplierInput {
  const { name, taxId, phone, origin, raus, idDocument, powerOfAttorney, active } = record;
  return { name, taxId, phone, origin, raus, idDocument, powerOfAttorney, active };
}

function newRau(): Rau {
  return { id: `rau-${crypto.randomUUID().slice(0, 8)}`, number: "", property: "", hectares: "", document: null };
}

function SupplierForm({ record, justSaved = false, onSaved }: { record?: Supplier; justSaved?: boolean; onSaved?: (updatedAt: string) => void }) {
  const router = useRouter();
  const { save, remove, usage } = useSuppliers();
  const [initial] = useState<SupplierInput>(() => (record ? valuesOf(record) : EMPTY_SUPPLIER));
  const [values, setValues] = useState<SupplierInput>(initial);
  useUnsavedChanges(JSON.stringify(values) !== JSON.stringify(initial));
  const [errors, setErrors] = useState<SupplierErrors>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(justSaved);
  const [removing, setRemoving] = useState(false);

  const set = <K extends keyof SupplierInput>(key: K, value: SupplierInput[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setSaved(false);
  };

  const setRau = (id: string, patch: Partial<Rau>) => {
    setValues((current) => ({ ...current, raus: current.raus.map((rau) => (rau.id === id ? { ...rau, ...patch } : rau)) }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[rauErrorKey(id, key as "number" | "hectares")];
      return next;
    });
    setSaved(false);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const result = await save(values, record?.id);
    setSaving(false);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    if (record) {
      setSaved(true);
      onSaved?.(result.row.updatedAt);
    }
    else router.push(SUPPLIERS_ROUTE);
  };

  return (
    <form onSubmit={submit} noValidate>
      <Card>
        <CardHeader
          title="Datos del proveedor"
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
          {Object.keys(errors).length > 0 && (
            <Alert tone="danger" title="Revisa los datos marcados">
              No se guardó ningún cambio.
            </Alert>
          )}
          <FormSection title="Identificación" description="Tal como figura el beneficiario en las boletas.">
            <FormGrid>
              <Field label="Nombre o razón social" htmlFor="supplier-name" error={errors.name} className={formLayout.spanFull}>
                <Input
                  id="supplier-name"
                  value={values.name}
                  autoFocus={!record}
                  invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? "supplier-name-error" : undefined}
                  onChange={(event) => set("name", event.target.value)}
                />
              </Field>
              <Field label="NIT o CI" htmlFor="supplier-tax" error={errors.taxId} hint="Ej. NIT 1028374019 o CI 5928374 SC">
                <Input
                  id="supplier-tax"
                  value={values.taxId}
                  invalid={Boolean(errors.taxId)}
                  aria-describedby={errors.taxId ? "supplier-tax-error" : "supplier-tax-hint"}
                  onChange={(event) => set("taxId", event.target.value)}
                />
              </Field>
              <Field label="Procedencia" htmlFor="supplier-origin" optional hint="Zona o comunidad de origen del grano.">
                <Input id="supplier-origin" value={values.origin} onChange={(event) => set("origin", event.target.value)} />
              </Field>
            </FormGrid>
          </FormSection>
          <FormSection title="Contacto">
            <FormGrid>
              <Field label="Teléfono" htmlFor="supplier-phone" optional error={errors.phone}>
                <Input
                  id="supplier-phone"
                  type="tel"
                  inputMode="tel"
                  value={values.phone}
                  invalid={Boolean(errors.phone)}
                  onChange={(event) => set("phone", event.target.value)}
                />
              </Field>
            </FormGrid>
          </FormSection>
          <FormSection title="Documentos" description="Copias digitales del CI y, si un apoderado actúa en nombre del proveedor, de su poder.">
            <div className={styles.documentGrid}>
              <Field label="CI" htmlFor="supplier-id-document" optional>
                <AttachmentSlot id="supplier-id-document" title="Adjuntar CI" attachment={values.idDocument} onChange={(document) => set("idDocument", document)} />
              </Field>
              <Field label="Poder" htmlFor="supplier-power" optional>
                <AttachmentSlot id="supplier-power" title="Adjuntar poder" attachment={values.powerOfAttorney} onChange={(document) => set("powerOfAttorney", document)} />
              </Field>
            </div>
          </FormSection>
          <RauSection supplierId={record?.id} raus={values.raus} errors={errors} onChange={setRau} onAdd={() => set("raus", [...values.raus, newRau()])} onRemove={(id) => set("raus", values.raus.filter((rau) => rau.id !== id))} />
          {record && (
            <FormSection title="Estado">
              <Switch
                label="Activo"
                description="Los proveedores inactivos no aparecen al registrar boletas nuevas."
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
          <Link href={SUPPLIERS_ROUTE} className={buttonClass({ variant: "ghost" })}>
            {record ? "Volver" : "Cancelar"}
          </Link>
          <Button type="submit" variant="primary" loading={saving}>
            {record ? "Guardar cambios" : "Crear proveedor"}
          </Button>
        </CardFooter>
      </Card>

      {record && removing && (
        <RemoveDialog
          name={record.name}
          usage={usage(record.id)}
          retired={!record.active}
          retireLabel="Desactivar"
          onClose={() => setRemoving(false)}
          onRemove={async () => {
            router.push(SUPPLIERS_ROUTE);
            await remove(record.id);
          }}
          onRetire={() => save({ ...valuesOf(record), active: false }, record.id)}
        />
      )}
    </form>
  );
}

/** RAU del proveedor con su límite y lo comprado en la campaña elegida. */
function RauSection({
  supplierId,
  raus,
  errors,
  onChange,
  onAdd,
  onRemove,
}: {
  supplierId?: string;
  raus: Rau[];
  errors: SupplierErrors;
  onChange: (id: string, patch: Partial<Rau>) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
}) {
  const tickets = useTickets();
  const { campaigns, products, currentCampaignId } = useCatalogs();
  const [chosenCampaignId, setCampaignId] = useState<string | null>(null);
  const campaignId = chosenCampaignId ?? currentCampaignId;
  const usage = useMemo(() => (supplierId ? supplierRauUsage({ id: supplierId, raus }, tickets, campaignId) : null), [supplierId, raus, tickets, campaignId]);
  const usageOf = (id: string): RauUsage | undefined => usage?.raus.find((row) => row.rauId === id);
  // Un RAU con boletas cargadas no se quita: dejarían de contar contra su límite.
  const inUse = (id: string) =>
    tickets.some((ticket) => ticket.fields.supplierId === supplierId && RAU_COUNTED_STATUSES.includes(ticket.status) && ticketRauId(ticket.fields, raus) === id);
  const exceeded = usage?.raus.filter((row) => row.status === "exceeded") ?? [];

  return (
    <FormSection title="RAU" description={`Uno por cada propiedad certificada. Límite de compra: ${RAU_RULE} (provisional).`}>
      <div className={styles.rauList}>
        {usage && raus.length > 0 && (
          <div className={styles.rauToolbar}>
            <Field label="Compras de la campaña" htmlFor="rau-campaign">
              <Select id="rau-campaign" controlSize="sm" value={campaignId} onChange={(event) => setCampaignId(event.target.value)}>
                {campaigns.map((campaign) => (
                  <option key={campaign.id} value={campaign.id}>
                    {campaignLabel(campaign, products)}
                  </option>
                ))}
              </Select>
            </Field>
            <span className={styles.rauUsage}>
              Total: {usageSummary(usage.total)}
            </span>
          </div>
        )}
        {exceeded.length > 0 && (
          <Alert tone="danger" title={exceeded.length === 1 ? "Un RAU superó su límite" : `${exceeded.length} RAU superaron su límite`}>
            Las compras de esta campaña superan lo permitido por sus hectáreas. Revisa las boletas antes de aprobar o pagar más.
          </Alert>
        )}
        {usage && usage.unassigned.ticketCount > 0 && (
          <Alert tone="warning" title={`${usage.unassigned.ticketCount} boleta${usage.unassigned.ticketCount === 1 ? "" : "s"} sin RAU asignado`}>
            Suman {formatTonnes(usage.unassigned.usedGrams)} y solo cuentan en el total. Indica en cada boleta a qué RAU corresponde.
          </Alert>
        )}
        {raus.length === 0 && <p className={styles.missing}>Sin RAU registrado. Sin RAU no hay límite que controlar.</p>}
        {raus.map((rau, index) => {
          const limit = rauLimitGrams(rau.hectares);
          const rowUsage = usageOf(rau.id);
          const locked = Boolean(supplierId) && inUse(rau.id);
          return (
            <div key={rau.id} className={styles.rauItem} data-status={rowUsage?.status}>
              <div className={styles.rauItemHeader}>
                <span className={styles.rauTitle}>
                  {rau.number.trim() || `RAU ${index + 1}`}
                  {rau.property.trim() && <span className={styles.missing}>{rau.property}</span>}
                  {rowUsage && <RauStatusBadge status={rowUsage.status} />}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  leadingIcon={<Trash2 aria-hidden />}
                  disabled={locked}
                  title={locked ? "Tiene boletas cargadas a este RAU." : undefined}
                  onClick={() => onRemove(rau.id)}
                >
                  Quitar
                </Button>
              </div>
              <FormGrid>
                <Field label="Número de RAU" htmlFor={`rau-${rau.id}-number`} error={errors[rauErrorKey(rau.id, "number")]}>
                  <Input
                    id={`rau-${rau.id}-number`}
                    value={rau.number}
                    invalid={Boolean(errors[rauErrorKey(rau.id, "number")])}
                    onChange={(event) => onChange(rau.id, { number: event.target.value })}
                  />
                </Field>
                <Field label="Propiedad" htmlFor={`rau-${rau.id}-property`} optional>
                  <Input id={`rau-${rau.id}-property`} value={rau.property} onChange={(event) => onChange(rau.id, { property: event.target.value })} />
                </Field>
                <Field
                  label="Hectáreas"
                  htmlFor={`rau-${rau.id}-hectares`}
                  error={errors[rauErrorKey(rau.id, "hectares")]}
                  hint={limit === null ? "Hectáreas certificadas en el RAU." : `${formatHectares(rau.hectares)} permiten comprar ${formatTonnes(limit)} por campaña.`}
                >
                  <Input
                    id={`rau-${rau.id}-hectares`}
                    numeric
                    inputMode="decimal"
                    trailing="ha"
                    value={rau.hectares}
                    invalid={Boolean(errors[rauErrorKey(rau.id, "hectares")])}
                    onChange={(event) => onChange(rau.id, { hectares: event.target.value })}
                  />
                </Field>
                <Field label="RAU en digital" htmlFor={`rau-${rau.id}-document`} optional>
                  <AttachmentSlot id={`rau-${rau.id}-document`} title="Adjuntar RAU" attachment={rau.document} onChange={(document) => onChange(rau.id, { document })} />
                </Field>
              </FormGrid>
              {rowUsage && rowUsage.limitGrams !== null && (
                <div className={styles.rauUsage}>
                  <RauMeter usage={rowUsage} />
                  <span>
                    Comprado: {usageSummary(rowUsage)} · {rowUsage.ticketCount} boleta{rowUsage.ticketCount === 1 ? "" : "s"}
                  </span>
                </div>
              )}
            </div>
          );
        })}
        <div>
          <Button size="sm" leadingIcon={<Plus aria-hidden />} onClick={onAdd}>
            Agregar RAU
          </Button>
        </div>
      </div>
    </FormSection>
  );
}
