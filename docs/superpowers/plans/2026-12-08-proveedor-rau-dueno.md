# Proveedor, RAU y dueño: plan de implementación

> **Para agentes:** sub-skill requerido: superpowers:subagent-driven-development (recomendado) o superpowers:executing-plans, tarea por tarea. Los pasos usan casillas (`- [ ]`).

**Objetivo:** cada RAU del proveedor pasa a registrar a su dueño (nombre, CI y documentos), un poder opcional y una o varias propiedades. En la boleta se elige el RAU del proveedor y, si falta, se agrega desde ahí.

**Arquitectura:** el RAU sigue dentro de `Supplier.raus` (opción A del diseño). El dominio puro (`supplier.ts`, `rau.ts`) concentra los tipos, las validaciones, el límite y la conversión de datos guardados, con pruebas `node --test`. La UI separa el editor de RAU en un componente que usan la ficha del proveedor y un diálogo nuevo en la boleta. Todo sigue en memoria con guardado local en IndexedDB.

**Stack:** Next.js (App Router), React, TypeScript, `node --test`, `@/shared/ui`.

**Diseño:** [docs/superpowers/specs/2026-12-08-proveedor-rau-dueno-design.md](../specs/2026-12-08-proveedor-rau-dueno-design.md)

## Restricciones globales

- Rama `IND-02.17-dueno-poder-propiedades-rau` desde `main` actualizado.
- Spec primero: la tarea 1 actualiza el SDD antes que el código, en el mismo PR.
- Código en inglés; UI y documentación en español. Imports con alias `@/`, salvo en los tests de dominio, que usan rutas relativas con `.ts`.
- Pantallas solo con `@/shared/ui`, sin colores propios.
- Hectáreas en centésimas (`bigint`) y toneladas en gramos (`bigint`), como hoy. Límite: `RAU_TONNES_PER_HECTARE = "2,5"` por campaña.
- Sin datos personales reales en seeds ni pruebas: solo sintéticos.
- **Commit, push, PR e integración requieren autorización expresa** (PROJECT_WORKFLOW). Se integra con *rebase* en un único commit por tarjeta, así que no hay commits por tarea: se hace uno solo al final (tarea 7), con autorización.
- Comprobación: `npm test` en cada tarea; al final, `npm run check` y `npm run build`.

## Riesgos a revisar

1. **Proveedor restaurado con RAU sin dueño:** al guardar la ficha, el RAU exige nombre y CI del dueño. El error debe verse en ese RAU, y no solo como «no se pudo guardar». Prueba en la tarea 2 (`validateSupplier` sobre un proveedor convertido) y verificación manual en la tarea 5.
2. **Agregar un RAU desde la boleta a un proveedor con RAU antiguos incompletos:** debe guardarse igual, porque solo se valida el RAU nuevo. Prueba `validateRau` en la tarea 2 y `addRau` en la tarea 4.
3. **Elegir un RAU y cambiar de proveedor en la boleta:** el `rauId` viejo no debe contar contra el proveedor nuevo. `ticketRauId` ya lo cubre; se agrega un caso en la tarea 3.
4. **Propiedad con hectáreas vacías o en cero:** el límite del RAU es `null` ("unknown"), no una suma parcial. Prueba en la tarea 3.
5. **Casilla «El dueño es el proveedor» y cambio de nombre del proveedor:** la etiqueta del RAU muestra el nombre actual del proveedor, porque se deriva y no se copia. Prueba de `rauOwnerName` en la tarea 2.

---

### Tarea 1: SDD

**Archivos:**
- Modificar: `docs/sdd/funcional.md`, sección «Proveedores, RAU y límite de compra» (líneas 32–43 aprox.).
- Modificar: `docs/sdd/validacion.md`, párrafo de decisiones provisionales (D03).

- [ ] **Paso 1:** reescribir las viñetas de la sección según el diseño:
  - proveedor = quien figura en la boleta y cobra, a menudo un intermediario;
  - por cada RAU: número único entre proveedores, dueño (nombre y CI), casilla «El dueño es el proveedor», CI del dueño, RAU y poder en digital (el poder es opcional y solo aplica si el dueño no es el proveedor);
  - una o varias propiedades con hectáreas; límite = suma de hectáreas × 2,5 t por campaña;
  - en la boleta se elige el RAU del proveedor y se puede agregar uno desde ahí;
  - una boleta sin RAU no bloquea, muestra «Falta indicar el RAU» y **no cuenta contra el límite de ningún RAU** (reemplaza «cuenta solo contra la suma de los límites de sus RAU»);
  - aviso sin bloqueo «Falta el poder».

  Ajustar la **Aceptación** al ejemplo de 40 ha + 12 ha → 130 t, con 135 t supera por 5 t. Quitar del primer punto «si un apoderado actúa en su nombre, el poder».
- [ ] **Paso 2:** en `validacion.md`, agregar al cierre del párrafo de decisiones provisionales: «Para D03, el 8 de diciembre, cada RAU pertenece a un solo proveedor, registra a su dueño y sus propiedades, y no es obligatorio en la boleta.»

### Tarea 2: dominio del proveedor y del RAU

**Archivos:**
- Modificar: `src/modules/intake/domain/supplier.ts`
- Test: `src/modules/intake/domain/supplier.test.ts`

**Interfaces producidas:**

```ts
export type RauProperty = { id: string; name: string; hectares: string };
export type Rau = {
  id: string;
  number: string;
  ownerIsSupplier: boolean;
  ownerName: string;        // se ignora si ownerIsSupplier
  ownerTaxId: string;       // se ignora si ownerIsSupplier
  ownerIdDocument: SupplierDocument | null;
  document: SupplierDocument | null;        // RAU en digital
  powerOfAttorney: SupplierDocument | null; // se ignora si ownerIsSupplier
  properties: RauProperty[];
};
// SupplierInput pierde `powerOfAttorney`; conserva idDocument.
export type RauField = "number" | "ownerName" | "ownerTaxId" | "properties" | `properties.${string}.hectares`;
// SupplierField sigue siendo "name" | "taxId" | "phone" | `raus.${string}.${RauField}`
export type RauErrors = Partial<Record<RauField, string>>;

export function newRau(): Rau;                      // id `rau-<8 hex>`, una propiedad vacía, ownerIsSupplier false
export function newRauProperty(): RauProperty;      // id `prop-<8 hex>`
export function validateRau(rau: Rau, others: Supplier[], siblings: Rau[]): RauErrors;
export function rauOwnerName(rau: Rau, supplier: Pick<SupplierInput, "name">): string;
export function rauOwnerTaxId(rau: Rau, supplier: Pick<SupplierInput, "taxId">): string;
export function rauMissingPower(rau: Rau): boolean; // !ownerIsSupplier && !powerOfAttorney
export function rauLabel(rau: Rau, supplier: Pick<SupplierInput, "name">): string;
export function matchesRau(rau: Rau, supplier: Pick<SupplierInput, "name" | "taxId">, query: string): boolean;
export function upgradeSupplier(raw: unknown): Supplier; // convierte datos guardados con la forma anterior
```

`rauErrorKey(rauId, field)` se mantiene con el nuevo `RauField`.

- [ ] **Paso 1: tests que fallan** en `supplier.test.ts`. Reemplazar el helper `rau(...)` por uno con la forma nueva y agregar:
  - `validateRau` exige `ownerName` y `ownerTaxId` («Ingresa el nombre del dueño.», «Ingresa la CI del dueño.») si `ownerIsSupplier` es false, y no los exige si es true.
  - `validateRau` con `properties: []` da `errors.properties === "Agrega al menos una propiedad."`.
  - `validateRau` con una propiedad de hectáreas `"0"` da error en `properties.<id>.hectares`. Con `""` da «Ingresa las hectáreas.».
  - `validateRau` rechaza un número repetido en `siblings` y uno usado por otro proveedor, con los mismos textos de hoy.
  - `validateSupplier` sobre un proveedor con un RAU sin dueño devuelve `raus.<id>.ownerName`.
  - `rauOwnerName` con `ownerIsSupplier` devuelve el nombre actual del proveedor.
  - `rauLabel` devuelve `"RAU 7020-0145 · Juan Pérez · Las Palmas, El Cerrito"`. Con propiedades sin nombre las omite, y sin dueño devuelve `"RAU 7020-0145"`.
  - `rauMissingPower`: true sin poder y con dueño distinto; false con `ownerIsSupplier`.
  - `matchesSupplier` encuentra por `ownerName` (sin distinguir mayúsculas) y por `ownerTaxId` normalizado.
  - `matchesRau` encuentra por número, dueño o nombre de propiedad.
  - `upgradeSupplier` sobre `{ ..., powerOfAttorney: doc, raus: [{ id: "r1", number: "RAU 1", property: "El Cerrito", hectares: "12,5", document: null }] }` devuelve un RAU con `properties: [{ name: "El Cerrito", hectares: "12,5" }]` (con id), `ownerIsSupplier: false`, `ownerName: ""`, `powerOfAttorney: doc` y un proveedor sin la clave `powerOfAttorney`. Un proveedor que ya tiene la forma nueva vuelve igual (`deepEqual`).
- [ ] **Paso 2:** `npm test` y comprobar que fallan.
- [ ] **Paso 3:** implementar.
  - `validateSupplier` delega en `validateRau` por cada RAU y mapea las claves con `rauErrorKey`.
  - `cleanSupplier` también limpia `ownerName`, `ownerTaxId` y el nombre y las hectáreas de las propiedades.
  - `hasRau` sin cambios.
  - `parseHectares` se queda aquí.
  - `upgradeSupplier` detecta la forma anterior por `"hectares" in rau` o por la falta de `properties`. Es idempotente.
- [ ] **Paso 4:** `npm test` en verde para `supplier.test.ts`. Los errores de tipo de otros archivos se resuelven en las tareas 3 a 6.

### Tarea 3: límite por suma de propiedades y boleta sin RAU

**Archivos:**
- Modificar: `src/modules/intake/domain/rau.ts`
- Test: `src/modules/intake/domain/rau.test.ts`

**Consume:** `Rau`, `RauProperty` y `parseHectares` de la tarea 2.

**Interfaces producidas:**

```ts
export function rauHectaresCenti(rau: Pick<Rau, "properties">): bigint | null; // null si no hay propiedades o alguna no es válida
export function rauLimitGrams(rau: Pick<Rau, "properties">): bigint | null;    // antes recibía hectares: string
export function formatRauHectares(rau: Pick<Rau, "properties">): string;       // «52 ha», «—»
export function ticketRauWarning(fields: Pick<TicketFields, "rauId">, supplier: Pick<Supplier, "raus">): string | null;
// SupplierRauUsage: igual forma; cambia el significado de total (ver abajo)
```

- [ ] **Paso 1: tests que fallan** en `rau.test.ts`. Actualizar el helper `rau(id, ...hectares)` para crear una propiedad por cada valor, y agregar:
  - `rauLimitGrams(rau("a", "40", "12"))` es `130_000_000n`.
  - `rauLimitGrams(rau("a", "40", "0"))` y `rauLimitGrams({ properties: [] })` son `null`.
  - Uso: RAU de 40 + 12 ha con boletas por 135 t → `status "exceeded"` y `usedGrams - limitGrams === 5_000_000n`.
  - Proveedor con RAU `a` (10 ha) y `b` (10 ha) y una boleta de 30 t sin `rauId`: `unassigned.usedGrams === 30_000_000n`, `total.usedGrams === 0n`, `total.status === "ok"`, y ningún RAU en `exceeded`.
  - Boleta con `rauId` de un RAU que no es del proveedor y proveedor con dos RAU: cuenta como `unassigned`.
  - `ticketRauWarning`: con 2 RAU y sin `rauId` devuelve `"Falta indicar el RAU."`; con 1 RAU devuelve `null`; con 0 RAU devuelve `"El proveedor no tiene RAU registrado."`; con `rauId` válido devuelve `null`.
- [ ] **Paso 2:** `npm test` y comprobar que fallan.
- [ ] **Paso 3:** implementar. En `supplierRauUsage`, `total.usedGrams` y `total.ticketCount` suman solo las boletas asignadas a un RAU; las demás quedan en `unassigned`. `worstRauStatus` no cambia. Ajustar los usos de `rauLimitGrams` y `formatHectares(rau.hectares)` en `rau.ts`.
- [ ] **Paso 4:** `npm test` en verde.

### Tarea 4: datos de ejemplo, conversión al restaurar y `addRau`

**Archivos:**
- Modificar: `src/modules/intake/mock/supplier-seed.ts`
- Modificar: `src/modules/intake/ui/suppliers-store.tsx`
- Modificar: `src/modules/intake/index.ts`, si la tarea 6 necesita exportar algo nuevo.

**Consume:** `upgradeSupplier`, `validateRau` y `cleanSupplier` de la tarea 2.

**Interfaces producidas:**

```ts
// SuppliersContextValue suma:
addRau(supplierId: string, rau: Rau): Promise<{ ok: true; row: Supplier } | { ok: false; errors: RauErrors }>;
```

- [ ] **Paso 1:** reescribir el seed con la forma nueva. Todos los nombres son sintéticos.
  - `s1` (Agropecuaria San Julián) es un intermediario con dos RAU de dueños distintos. Uno tiene poder y dos propiedades (Estancia Las Palmas 40 ha, El Cerrito 12,5 ha). El otro no tiene poder, así que muestra el aviso.
  - `s6` (Rolando Paz Céspedes) tiene un RAU con `ownerIsSupplier: true`.
  - Los demás RAU tienen un dueño sintético y una propiedad.
  - Se conservan los ids de RAU actuales (`s1-r1`, `s1-r2`, `s2-r1`, `s4-r1`, `s6-r1`, `s8-r1`), porque las boletas del seed los referencian.
- [ ] **Paso 2:** en `SuppliersProvider`, restaurar con `restoredSlice<unknown[]>("suppliers")?.map(upgradeSupplier) ?? seedSuppliers`. No subir `SNAPSHOT_VERSION`, que descartaría todo lo guardado.
- [ ] **Paso 3:** implementar `addRau`.
  - Valida solo el RAU nuevo con `validateRau(rau, suppliers sin el propio, supplier.raus)`.
  - Si pasa, guarda con `repo.update(supplierId, cleanSupplier({ ...input, raus: [...raus, rau] }))` y refresca.
  - No pasa por `validateSupplier`, para que los RAU antiguos incompletos no impidan agregar uno nuevo.
- [ ] **Paso 4:** `npm test` en verde. Revisar `npm run typecheck`: solo pueden quedar errores en archivos de UI de las tareas 5 y 6.

### Tarea 5: editor de RAU y ficha del proveedor

**Archivos:**
- Crear: `src/modules/intake/ui/rau-editor.tsx`
- Modificar: `src/modules/intake/ui/supplier-form-page.tsx` (`RauSection` y adjuntos, líneas 80–110 y 190–370 aprox.)
- Modificar: `src/modules/intake/ui/suppliers-list.tsx`
- Modificar: `src/modules/intake/ui/rau.tsx`, para agregar el aviso del poder.
- Modificar: `src/modules/reports/ui/supplier-report.tsx:152`

**Consume:** las tareas 2 y 3.

**Interfaces producidas:**

```tsx
export function RauEditor(props: {
  rau: Rau;
  supplier: Pick<SupplierInput, "name" | "taxId" | "idDocument">;
  errors: RauErrors;
  locked: boolean;                       // tiene boletas: no se puede quitar
  onChange: (patch: Partial<Rau>) => void;
  onRemove?: () => void;
}): JSX.Element;
export function RauPowerBadge({ rau }: { rau: Rau }): JSX.Element | null; // «Falta el poder», tono warning
```

- [ ] **Paso 1:** `RauEditor` en `rau-editor.tsx` con:
  - número de RAU;
  - la casilla «El dueño es el proveedor». Marcada, muestra «Dueño: {nombre del proveedor} · {NIT/CI}» en solo lectura y la CI del proveedor como documento del dueño, y oculta el poder;
  - nombre y CI del dueño;
  - adjuntos con `AttachmentSlot`: «Adjuntar CI del dueño», «Adjuntar RAU» y «Adjuntar poder»;
  - la lista de propiedades (nombre opcional y hectáreas) con «+ Propiedad» y quitar (no se puede quitar la última);
  - un hint con el límite: «{formatRauHectares} permiten comprar {formatTonnes(limit)} por campaña.»;
  - `RauPowerBadge`.
- [ ] **Paso 2:** en `supplier-form-page.tsx`:
  - `RauSection` usa `RauEditor` por cada RAU y conserva el medidor de uso y el selector de campaña.
  - Quitar el adjunto de poder del proveedor y `powerOfAttorney` de `toInput`.
  - El aviso de boletas sin asignar pasa a decir: «Suman {t} y no cuentan para el límite de ningún RAU. Indica en cada boleta a qué RAU corresponde.».
  - Los errores llegan con `rauErrorKey` y se pasan a cada editor filtrados por RAU.
- [ ] **Paso 3:** en `suppliers-list.tsx`, mostrar «Falta el poder» si algún RAU cumple `rauMissingPower`. Tiene menos prioridad que las marcas de límite.
- [ ] **Paso 4:** en `supplier-report.tsx`, mostrar `${rau.number} (${formatRauHectares(rau)})`.
- [ ] **Paso 5: verificar en el navegador** (`npm run dev`, skill `run`) los riesgos 1 y 5 y la aceptación del diseño en la ficha:
  - el intermediario con dos dueños y el aviso «Falta el poder»;
  - el límite de 130 t con 40 + 12 ha;
  - la casilla «El dueño es el proveedor» oculta el poder;
  - un proveedor convertido muestra el error de dueño en su RAU al guardar.

### Tarea 6: RAU en la boleta

**Archivos:**
- Crear: `src/modules/intake/ui/add-rau-dialog.tsx`
- Modificar: `src/modules/intake/ui/ticket-review.tsx` (sección «Proveedor y transporte», líneas 336–385; `rauName` y `RauLimitAlert`, 576–603)

**Consume:** `RauEditor` (tarea 5), `addRau` (tarea 4), `rauLabel`, `matchesRau` y `newRau` (tarea 2), `ticketRauWarning` y `formatRauHectares` (tarea 3).

- [ ] **Paso 1:** `AddRauDialog({ supplier, onClose, onCreated(rauId) })`.
  - Título «Agregar RAU». Descripción: «Se agrega a {proveedor} y queda elegido en esta boleta.».
  - Contiene un `RauEditor` sobre `newRau()`.
  - Al guardar llama a `addRau`. Si no pasa, muestra los errores en el editor.
- [ ] **Paso 2:** en la sección «Proveedor y transporte», con el proveedor elegido:
  - Con 2 o más RAU, mostrar un `SearchInput` «Buscar RAU, dueño o propiedad» y el `ReviewField path="rauId"` con las opciones filtradas por `matchesRau` y etiquetadas con `rauLabel`. Es el mismo patrón que el buscador de proveedores.
  - Con 0 o 1 RAU, se conserva el hint actual con `rauLabel`.
  - En todos los casos, si la boleta es editable, mostrar el botón «Agregar RAU» (`ghost`, `size="sm"`).
  - Al crear un RAU, `setValue("rauId", id)`.
- [ ] **Paso 3:** mostrar `ticketRauWarning(fields, supplier)` como `Alert tone="warning"`, también con la boleta en solo lectura, para que Administración lo vea al revisarla. No se agrega a `validateForSubmit`, así que no bloquea.
- [ ] **Paso 4:** borrar `rauName` local y usar `rauLabel`. En `RauLimitAlert`, usar `formatRauHectares(rau)`. Sin RAU asignado y con 2 o más RAU, no mostrar el aviso de límite, porque ya no hay suma que controlar.
- [ ] **Paso 5:** cambiar la ayuda del campo `owner` a «Nombre impreso, si no coincide con el proveedor.».
- [ ] **Paso 6: verificar en el navegador** el riesgo 3 y la aceptación de la boleta:
  - agregar un RAU a un proveedor existente desde la boleta, también con RAU antiguos incompletos (riesgo 2);
  - el RAU nuevo queda elegido y guardado en la ficha;
  - una boleta de proveedor con varios RAU y sin RAU pasa a revisión con «Falta indicar el RAU»;
  - un número de RAU de otro proveedor se rechaza en el diálogo.

### Tarea 7: verificación final y entrega

- [ ] **Paso 1:** `npm run check` y `npm run build` en verde. Si `next dev` reescribió el bloque de `AGENTS.md`, dejarlo como está.
- [ ] **Paso 2:** recorrer la lista de aceptación del diseño y anotar el resultado de cada punto para la sección **Evidencia** del PR.
- [ ] **Paso 3:** **pedir autorización** para el commit (`feat(intake): dueño, poder y propiedades por RAU (IND-02.17)`), el push y el PR con **Qué cambia**, **Spec**, **Evidencia**, **Pendiente** (D03: RAU compartido entre intermediarios, RAU obligatorio) y **Probar**. Incluir el diseño y este plan en el commit.
