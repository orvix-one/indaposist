"use client";

/* Alta de un RAU en un proveedor existente desde la boleta. Valida solo el RAU nuevo. */

import { useState } from "react";
import { Alert, Button, Dialog } from "@/shared/ui";
import { clearRauErrors, newRau, type Rau, type RauErrors, type Supplier } from "../domain/supplier";
import { RauEditor } from "./rau-editor";
import { useSuppliers } from "./suppliers-store";

export function AddRauDialog({ supplier, onClose, onCreated }: { supplier: Supplier; onClose: () => void; onCreated: (rauId: string) => void }) {
  const { addRau } = useSuppliers();
  const [rau, setRau] = useState<Rau>(newRau);
  const [errors, setErrors] = useState<RauErrors>({});
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    const result = await addRau(supplier.id, rau);
    setSaving(false);
    if (result.ok) onCreated(rau.id);
    else setErrors(result.errors);
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Agregar RAU"
      description={`Se agrega a ${supplier.name} y queda elegido en esta boleta.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={submit} loading={saving}>
            Agregar
          </Button>
        </>
      }
    >
      {Object.keys(errors).length > 0 && <Alert tone="danger" title="Revisa los datos marcados" />}
      <RauEditor
        rau={rau}
        supplier={supplier}
        errors={errors}
        onChange={(patch) => {
          setErrors((current) => clearRauErrors(current, patch, rau.properties));
          setRau((current) => ({ ...current, ...patch }));
        }}
      />
    </Dialog>
  );
}
