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
import { RAU_COUNTED_STATUSES, formatRauHectares, formatTonnes, supplierRauUsage, ticketRauId, type RauUsage } from "../domain/rau";
import { EMPTY_SUPPLIER, clearRauErrors, newRau, rauOwnerName, type Rau, type RauErrors, type RauField, type Supplier, type SupplierErrors, type SupplierInput } from "../domain/supplier";
import { useTickets } from "./intake-store";
import { RAU_RULE, RauDataBadge, RauMeter, RauStatusBadge, usageSummary } from "./rau";
import { RauEditor } from "./rau-editor";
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
  const { name, taxId, phone, origin, raus, idDocument, legacyPowerOfAttorney, active } = record;
  return { name, taxId, phone, origin, raus, idDocument, ...(legacyPowerOfAttorney ? { legacyPowerOfAttorney } : {}), active };
}

/** Errores de un RAU, sin el prefijo `raus.<id>.` con que los devuelve la validación del proveedor. */
function rauErrorsOf(errors: SupplierErrors, rauId: string): RauErrors {
  const prefix = `raus.${rauId}.`;
  const result: RauErrors = {};
  for (const [key, message] of Object.entries(errors)) if (key.startsWith(prefix)) result[key.slice(prefix.length) as RauField] = message;
  return result;
}

function SupplierForm({ record, justSaved = false, onSaved }: { record?: Supplier; justSaved?: boolean; onSaved?: (updatedAt: string) => void }) {
  const router = useRouter();
  const { save, setActive, remove, usage } = useSuppliers();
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
    const previous = values.raus.find((rau) => rau.id === id)?.properties ?? [];
    setValues((current) => ({ ...current, raus: current.raus.map((rau) => (rau.id === id ? { ...rau, ...patch } : rau)) }));
    setErrors((current) => {
      const next: SupplierErrors = {};
      for (const [key, message] of Object.entries(current)) if (!key.startsWith(`raus.${id}.`)) next[key as keyof SupplierErrors] = message;
      for (const [field, message] of Object.entries(clearRauErrors(rauErrorsOf(current, id), patch, previous))) next[`raus.${id}.${field as RauField}`] = message;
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
          <FormSection title="Documentos" description="Copia digital del CI del proveedor o de su representante legal. El poder de cada dueño se carga en su RAU.">
            <div className={styles.documentGrid}>
              <Field label="CI" htmlFor="supplier-id-document" optional>
                <AttachmentSlot id="supplier-id-document" title="Adjuntar CI" attachment={values.idDocument} onChange={(document) => set("idDocument", document)} />
              </Field>
              {values.legacyPowerOfAttorney && (
                <Field label="Poder anterior" htmlFor="supplier-legacy-power" optional hint="Se cargó al proveedor antes de registrar el poder por RAU. Adjúntalo al RAU que corresponda y quítalo de aquí.">
                  <AttachmentSlot id="supplier-legacy-power" title="Poder anterior" attachment={values.legacyPowerOfAttorney} onChange={(document) => set("legacyPowerOfAttorney", document)} />
                </Field>
              )}
            </div>
          </FormSection>
          <RauSection supplierId={record?.id} supplier={values} raus={values.raus} errors={errors} onChange={setRau} onAdd={() => set("raus", [...values.raus, newRau()])} onRemove={(id) => set("raus", values.raus.filter((rau) => rau.id !== id))} />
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
          onRetire={() => setActive(record.id, false)}
        />
      )}
    </form>
  );
}

/** RAU del proveedor con su límite y lo comprado en la campaña elegida. */
function RauSection({
  supplierId,
  supplier,
  raus,
  errors,
  onChange,
  onAdd,
  onRemove,
}: {
  supplierId?: string;
  supplier: Pick<SupplierInput, "name" | "taxId" | "idDocument">;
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
    <FormSection title="RAU" description={`Uno por cada dueño con el que trabaja el proveedor, con sus propiedades. Límite de compra: ${RAU_RULE} (provisional).`}>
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
            Suman {formatTonnes(usage.unassigned.usedGrams)} y no cuentan para el límite de ningún RAU. Indica en cada boleta a qué RAU corresponde.
          </Alert>
        )}
        {raus.length === 0 && <p className={styles.missing}>Sin RAU registrado. Sin RAU no hay límite que controlar.</p>}
        {raus.map((rau, index) => {
          const rowUsage = usageOf(rau.id);
          const locked = Boolean(supplierId) && inUse(rau.id);
          const owner = rauOwnerName(rau, supplier);
          return (
            <div key={rau.id} className={styles.rauItem} data-status={rowUsage?.status}>
              <div className={styles.rauItemHeader}>
                <span className={styles.rauTitle}>
                  {rau.number.trim() || `RAU ${index + 1}`}
                  {owner && <span className={styles.missing}>{owner}</span>}
                  <span className={styles.missing}>{formatRauHectares(rau)}</span>
                  {rowUsage && <RauStatusBadge status={rowUsage.status} />}
                  <RauDataBadge rau={rau} />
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
              <RauEditor rau={rau} supplier={supplier} errors={rauErrorsOf(errors, rau.id)} onChange={(patch) => onChange(rau.id, patch)} />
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
