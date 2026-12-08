# Proveedor, RAU y dueño

**Fecha:** 8 de diciembre de 2026 · **Estado:** aprobado el 8 de diciembre de 2026 · **SDD:** IND-02, [Proveedores, RAU y límite de compra](../../sdd/funcional.md#proveedores-rau-y-límite-de-compra) · **Tarjeta:** IND-02.17

## Por qué

El nombre impreso en la boleta es el del **proveedor**, la persona a la que se le paga, y casi siempre es un **intermediario**. El intermediario entrega grano de muchos productores y, con el poder que le otorgan, gestiona el cobro. El modelo actual trata al proveedor como si fuera el dueño del campo: carga una sola CI y un solo poder por proveedor, y cada RAU cubre una sola propiedad. Los documentos tienen que cargarse por cada dueño, o sea por RAU, y un RAU puede cubrir varias propiedades.

## Conceptos

- **Proveedor:** quien figura en la boleta, entrega el grano y cobra. Puede ser un intermediario o el mismo dueño. Pagos, saldos, historial y ficha siguen a su nombre.
- **RAU:** registro de un dueño, que pertenece a un solo proveedor. El proveedor puede tener muchos.
- **Dueño:** titular del RAU. Puede ser el mismo proveedor o un productor que le dio poder.
- **Propiedad:** predio que certifica el RAU, con sus hectáreas. Un RAU tiene una o varias.

## Objetivos

1. Cada RAU registra su número, el dueño (nombre y número de CI), la CI del dueño, el RAU en digital, el poder (opcional) y una o varias propiedades, cada una con nombre y hectáreas.
2. El límite del RAU es la suma de las hectáreas de sus propiedades × 2,5 t, por campaña.
3. En la boleta se elige el proveedor y luego uno de sus RAU. Desde ahí también se puede crear un proveedor o agregar un RAU a un proveedor existente.

**No objetivos:** que un RAU pase por varios proveedores; un registro de dueños aparte del proveedor; elegir la propiedad en la boleta; persistencia en base de datos (sigue en memoria y guardado local).

**Antiobjetivos:** bloquear la operación por falta de documentos o de RAU, mientras D03 siga abierta; perder datos ya cargados en el guardado local.

## Opciones consideradas

| Opción | Ventajas y costos | Decisión |
| --- | --- | --- |
| **A. El RAU sigue dentro del proveedor** (`Supplier.raus`) y se le agregan el dueño, los documentos y las propiedades | Simple. Mantiene el control del límite y la unicidad del número de RAU tal como están. No cubre a un productor que entrega por dos intermediarios. | **Elegida** («Hagamos así por el momento»). |
| B. Dueño y RAU como registros propios, compartidos entre proveedores | Cubre a un productor que entrega por varios intermediarios. Obliga a sumar el límite entre proveedores y suma pantallas y búsquedas. | Descartada por ahora. El cambio desde A es acotado mientras no haya base de datos. |

## Diseño

### Datos

**Proveedor:** conserva nombre o razón social, NIT o CI, procedencia, teléfono, su CI en digital y la marca de activo. **Se le quita el poder**, que pasa a cada RAU.

**RAU:**

| Campo | Regla |
| --- | --- |
| Número | Obligatorio. Único entre todos los proveedores, como hoy (se compara normalizado). |
| Dueño es el proveedor | Casilla. Al marcarla, el nombre y la CI del dueño se toman del proveedor y el poder se oculta. |
| Nombre del dueño | Obligatorio si la casilla está desmarcada. |
| CI del dueño | Número. Obligatorio si la casilla está desmarcada. |
| CI del dueño en digital | Opcional. Si la casilla está marcada, se usa la CI del proveedor. |
| RAU en digital | Opcional, como hoy. |
| Poder en digital | Opcional. Solo aplica si el dueño no es el proveedor. |
| Propiedades | Al menos una. Cada una con nombre (opcional) y hectáreas (obligatorias, mayores que cero, hasta 2 decimales). |

Los documentos aceptan PDF o imagen, como los actuales (`SupplierDocument`).

### Límite de compra

- El límite del RAU es la suma de las hectáreas de sus propiedades × 2,5 t por campaña (`RAU_TONNES_PER_HECTARE`, provisional por D03).
- Lo consumen, como hoy, las boletas en revisión, observadas o aprobadas cargadas a ese RAU.
- Si el proveedor tiene un solo RAU, la boleta se carga a ese automáticamente.
- **Cambia:** una boleta de un proveedor con varios RAU que no indica cuál ya no cuenta contra la suma de sus límites. Queda como «sin RAU asignado», a la vista en la ficha del proveedor y en la boleta. Esto reemplaza la regla del SDD «si tiene varios y no se indica, la boleta cuenta solo contra la suma de los límites de sus RAU».
- Los avisos de cerca del límite (90 %) y de exceso siguen igual y no bloquean.

### Ficha del proveedor

```
RAU 7020-0145                              Límite 130 t (52 ha)
Dueño   Juan Pérez · CI 4410293 SC       [CI ✓] [RAU ✓] [Poder —]
        ☐ El dueño es el proveedor
Propiedades  Estancia Las Palmas  40 ha
             El Cerrito           12 ha              [+ Propiedad]
Compras de la campaña: 98 t de 130 t                    [Cerca]
```

- El editor de RAU pasa a ser un componente propio. Lo usan la ficha del proveedor y el diálogo de la boleta.
- **Aviso sin bloqueo** «Falta el poder» si el dueño no es el proveedor y no hay poder cargado. También en el listado de proveedores, junto a las marcas de límite.
- Un RAU con boletas cargadas sigue sin poder quitarse. Se pueden agregar propiedades y editar sus hectáreas.
- La búsqueda de proveedores encuentra también por nombre o CI del dueño (además de nombre, NIT/CI y número de RAU).

### Boleta (sección «Proveedor y transporte»)

1. **Proveedor:** se elige como hoy. «Crear proveedor» sigue disponible sin salir de la boleta. El OCR lo sugiere por el nombre y el NIT/CI impresos, como hoy.
2. **RAU:** aparece al elegir el proveedor y lista sus RAU como «RAU 7020-0145 · Juan Pérez · Las Palmas, El Cerrito». Se puede buscar por número, dueño o propiedad. Si el proveedor tiene un solo RAU, queda elegido.
3. **Agregar RAU:** abre el editor de RAU en un diálogo. Al guardar, el RAU se agrega al proveedor (con las mismas validaciones que en la ficha) y queda elegido en la boleta.
4. **Sin RAU:** no bloquea guardar ni enviar a revisión. La boleta muestra «Falta indicar el RAU», también a Administración al revisarla.
5. **Titular impreso** (`owner`): se mantiene como texto opcional para anotar una discrepancia. Su ayuda pasa a decir «Nombre impreso, si no coincide con el proveedor».

### Datos ya cargados

Los datos guardados en local y los de ejemplo se convierten al restaurarlos:

- Cada RAU actual pasa a tener una sola propiedad, con su nombre y sus hectáreas.
- El dueño queda vacío, con la casilla «El dueño es el proveedor» desmarcada, así que se ve el aviso de datos incompletos y no se inventa ningún dueño.
- El poder que hoy está en el proveedor se copia a cada uno de sus RAU.

Las boletas no cambian: `rauId` sigue apuntando al mismo RAU.

### SDD

Antes del código, en el mismo PR, se actualiza [Proveedores, RAU y límite de compra](../../sdd/funcional.md#proveedores-rau-y-límite-de-compra) con:

- proveedor e intermediario;
- dueño y documentos por RAU, con el poder opcional;
- varias propiedades por RAU y el límite por la suma de sus hectáreas;
- la elección del RAU en la boleta, con su alta desde ahí;
- la boleta sin RAU, que queda sin asignar y con aviso.

También se agrega a D03 en [validacion.md](../../sdd/validacion.md) la decisión provisional del 8 de diciembre: el RAU pertenece a un solo proveedor y no es obligatorio en la boleta.

## Aceptación

- Un proveedor intermediario con dos RAU de dueños distintos muestra en cada uno el dueño, sus documentos y el aviso «Falta el poder» si no lo tiene.
- Un RAU con dos propiedades de 40 ha y 12 ha tiene un límite de 130 t. Con una boleta que lleva lo comprado a 135 t, se indica que supera el límite por 5 t.
- Un RAU marcado «El dueño es el proveedor» no pide poder ni muestra el aviso.
- Desde una boleta se agrega un RAU nuevo a un proveedor existente. El RAU queda guardado en el proveedor y elegido en la boleta.
- Una boleta de un proveedor con varios RAU, sin RAU elegido, puede enviarse a revisión, muestra «Falta indicar el RAU» y no consume el límite de ningún RAU.
- Un número de RAU ya registrado en otro proveedor se rechaza, también desde la boleta.
- Un guardado local anterior se restaura sin pérdida: cada RAU queda con una propiedad y el poder del proveedor pasa a sus RAU.

## Queda para quien construye

- La forma de la conversión de datos guardados: subir `SNAPSHOT_VERSION` o normalizar al leer el slice `suppliers`.
- Si el selector de RAU es un `Select` con búsqueda o un buscador con lista, según lo que ofrezca `@/shared/ui`.
- Los nombres de los tipos y campos en código (por ejemplo `owner`, `ownerIsSupplier`, `properties`).
- Las pruebas de dominio: validación del RAU, límite por suma de propiedades, boleta sin RAU y conversión de datos anteriores.
