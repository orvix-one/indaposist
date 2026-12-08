# Decisiones y validación del MVP

[Volver al SDD](README.md) · [Especificación funcional](funcional.md)

Administración es la contraparte de validación. Andrés compartirá las boletas y el Excel vigente posteriormente. El diseño marca las decisiones que requieren ese material y permite avanzar con datos sintéticos en los flujos cuya conducta ya está descrita.

## Decisiones abiertas

| ID | Responsable de validar | Evidencia o decisión | Afecta |
| --- | --- | --- | --- |
| D01 | Orvix y Administración | Aceptación del alcance del MVP general y de los flujos históricos de ventas. | IND-04 a IND-06 |
| D02 | Andrés y Administración | Excel actual con fórmulas, boletas recientes de los tres acopios, ejemplos ilegibles, catálogos y significado de los identificadores por formato. | IND-01, IND-02 |
| D03 | Administración | Fecha que inicia el plazo, reglas por campaña y proveedor, clave documental, tratamiento de copias y reimpresiones, titular y beneficiario, agrupadores, exigencia de RAU, rendimiento por hectárea del límite del RAU, su período y si superarlo bloquea la aprobación o el pago. | IND-02, IND-03 |
| D04 | Administración y Contabilidad | Fórmulas y casos de precio abierto y cerrado, anticipos, bonos, ajustes, fecha y fuente de tasa, moneda, redondeo, liquidación por unidad, glosa y reversión. | IND-03, IND-06 |
| D05 | Administración | Responsables por rol, aprobación propia o separada, excepciones, anulaciones y acceso por unidad. | IND-01 a IND-06 |
| D06 | Administración y Contabilidad | Documento de salida, reglas de confirmación, orden FIFO con desempate, abonos excedentes y reversión. | IND-04 a IND-06 |
| D07 | Administración y Orvix | Titularidad y tratamiento de documentos, muestras autorizadas, tolerancias, mediciones de OCR y volumen a validar. | IND-02 |
| D08 | Administración y Orvix | Campaña de arranque, saldos de apertura, importación acordada y conciliación de corte. | IND-01 a IND-06 |

El 28 de noviembre Orvix definió de forma provisional dos partes de estas decisiones, a validar con Administración. Para D05, un único usuario de Administración puede hacer todo mientras se valida la matriz de permisos. Para D02, la unidad de negocio de la boleta se toma de su emisor. Para D04, el registro de pagos por boleta con tipo de cambio por pago descrito en [Pagos por boleta](funcional.md#pagos-por-boleta) y, el 30 de noviembre, [un pago para varias boletas](funcional.md#un-pago-para-varias-boletas) con reparto de la más antigua a la más nueva y glosa propuesta, la [reversión total de un pago](funcional.md#reversión-de-un-pago) con fecha y motivo, y el [anticipo y cierre de precio abierto](funcional.md#anticipo-y-cierre-de-precio-abierto). Siguen abiertos la base del anticipo y el tipo de cambio del cierre, bonos y ajustes como conceptos separados, el texto definitivo de la glosa, redondeo, y quién autoriza una reversión y si puede ser parcial. Para D01, el 30 de noviembre se empezó ventas en memoria con el alcance descrito en IND-04 e IND-05, a confirmar con INDAPO antes de la persistencia. Para D04, el 30 de noviembre, los [reportes](funcional.md#ind-06-reportes) suman por moneda sin conversión y exportan XLSX con las mismas columnas y filtros que la pantalla. Para D06, el 30 de noviembre, el [cobro FIFO](funcional.md#ind-05-cobros) ordena por fecha del despacho y número de documento, aplica solo en la misma moneda y no admite saldo a favor; la anulación deja el cobro en el historial. Para D03, el 30 de noviembre, el [límite de compra del RAU](funcional.md#proveedores-rau-y-límite-de-compra) en 2,5 t por hectárea, controlado por campaña y solo con avisos. Para D03, el 8 de diciembre, cada RAU pertenece a un solo proveedor, registra a su dueño y sus propiedades, y no es obligatorio en la boleta. Estas pantallas se construyen en memoria, como la recepción, antes de la persistencia.

Mientras se aprueba D07, la validación aritmética de pesos tolera 1 kg para absorber el redondeo de los descuentos de calidad impresos con decimales.

## Orden de construcción

| Tramo | Cambios previstos | Evidencia de revisión |
| --- | --- | --- |
| 1. Acceso y captura | Incorporar Auth, catálogos, proveedores, carga privada, borrador y revisión manual. | Recorrido con una cuenta operadora y otra de lectura. Escaneo visible solo para el ámbito autorizado. |
| 2. OCR y preparación de pagos | Procesar el lote en cola, guardar sugerencias y facilitar revisión, duplicados y aprobación. Desarrollar liquidaciones con casos sintéticos acordados. | Reintento del consumidor sin otro borrador ni otro resultado persistido. Boleta duplicada queda sin obligación adicional. |
| 3. Saldos, despachos y cobros | Cerrar reglas verificadas para pagos, completar flujos de ventas y sumar consultas y exportaciones. | Pago parcial, confirmaciones concurrentes y flujo despacho → cobro FIFO reproducibles. Reportes conciliados con las operaciones. |
| 4. Validación operativa | Ejecutar pruebas con Administración y Contabilidad cuando compartan archivos, conciliar datos iniciales y preparar la entrega. | Acta o registro de aceptación con los casos ejecutados, resultados y pendientes. |

Los tramos son incrementos internos del mismo MVP. El punto de partida para revisar con Leandro es cerrar el tramo 1 y registrar quién valida cada decisión de negocio. Las partes con reglas financieras pendientes pueden usar fixtures sintéticos y mantener explícita la condición de aprobación operativa.

## Casos para la prueba con INDAPO

- Capturar una boleta legible y una difícil por formato. Comparar el neto, folio, unidad y demás campos críticos con lectura humana. Medir correcciones y tiempo por boleta.
- Procesar una carga representativa del pico descrito de 200 boletas en un día. Medir cola, reintentos y tiempo de oficina. Acordar el criterio de aceptación al obtener la muestra y el volumen actual.
- Verificar duplicado, reimpresión, copia y un titular impreso distinto del beneficiario, con el resultado documental y financiero esperado.
- Conciliar boleta cerrada, anticipo y cierre, tipo de cambio variable, bono o ajuste y pago selectivo de varias boletas. Comparar asignaciones, saldo, comprobante y glosa con Contabilidad.
- Confirmar un despacho, registrar un cobro FIFO y revertir un movimiento autorizado. Conciliar la ficha del cliente y el reporte exportado.

## Revisión entre Claudio y Leandro

Propuesta de colaboración. Cada PR vincula el requisito del SDD, explica los cambios de comportamiento y adjunta evidencia de los casos relevantes. La otra persona revisa el flujo, sus permisos y la evidencia. Los cálculos de negocio remiten al ejemplo validado por Administración o Contabilidad. Una decisión cambiada se actualiza en el mismo PR que modifica el comportamiento.
