# Especificación funcional del MVP

[Volver al SDD](README.md) · [Validaciones pendientes](validacion.md)

## IND-01 Acceso y catálogos

Perfiles propuestos para revisión. Una persona puede ejercer más de una función si Administración lo aprueba. La matriz final debe establecer quién puede aprobar sus propios registros y qué unidades puede consultar o modificar.

| Función | Permisos previstos |
| --- | --- |
| Operación | Registrar proveedores y clientes según permisos, cargar documentos y preparar boletas y despachos. |
| Supervisión | Revisar, aprobar, observar o rechazar registros de su ámbito. |
| Administración | Gestionar usuarios y catálogos, ejecutar operaciones financieras autorizadas y resolver excepciones documentales con motivo. |
| Consulta | Leer y exportar los datos permitidos. |

Las cuentas se crean por invitación. El sistema valida los permisos en servidor y base de datos. Campañas, productos, emisores, acopios y unidades de negocio tienen identificadores propios. Mientras INDAPO confirma su relación (D02), cada emisor pertenece a una unidad de negocio y la boleta toma la unidad de su emisor: San Julián, Cuatro Cañadas o Proléa. Se desactivan registros referenciados para preservar el histórico. Los cambios de permisos y operaciones sensibles quedan auditados.

**Aceptación**. Un usuario dado de baja pierde el acceso operativo. Una cuenta de consulta puede leer y exportar en su ámbito. Solo las funciones autorizadas pueden mutar datos y consultar documentos de la unidad correspondiente.

## IND-02 Proveedores y boletas

1. Oficina registra la llegada del documento físico y adjunta el escaneo. La fecha de ingreso del camión y la fecha de llegada a oficina se conservan en campos distintos.
2. La carga asistida acepta PDF e imágenes. Un PDF de varias páginas se separa en un documento por página, con el supuesto de una boleta por página. Si una boleta ocupa más de una página, el operador las une y se leen como un solo documento. Cada página conserva su propia huella y la del archivo original. El OCR sugiere campos de la boleta, muestra campos pendientes y permite corregirlos con el documento a la vista. El operador puede cargar manualmente cuando el OCR está indisponible o la boleta es ilegible.
3. Se captura el emisor, la unidad, el acopio, la campaña, el producto y los identificadores impresos disponibles. Se distinguen números de ingreso, balanza, análisis y folio según el formato. Se conservan bruto, tara, neto, descuentos, neto comercial y análisis de calidad cuando estén disponibles. Los factores de calidad sin fila propia se suman en «Otros» para que el total coincida con el impreso. Al registrar la boleta se definen además la carga a pagar, su unidad de medida (toneladas o kilogramos), el precio por unidad y la moneda (BOB o USD). La carga puede tomarse del peso líquido. Como en Bolivia el punto separa miles, el sistema muestra cómo leyó la carga y avisa si supera el peso neto o 60 t por camión (provisional, D07). El importe es carga × precio, redondeado a centavos.
4. Los datos de boleta se validan con aritmética y tolerancias aprobadas. El operador identifica al proveedor aplicable y registra discrepancias entre titular impreso y beneficiario cuando corresponda. El proveedor conserva su historial y la relación de agrupación que confirme INDAPO.
5. Una boleta pasa de borrador a revisión y luego a aprobada, observada o rechazada. Observar y rechazar exigen motivo. Una observación puede corregirse y reenviarse. Mientras se valida la matriz de permisos, Administración resuelve las boletas en revisión. Anulaciones y excepciones requieren autorización y motivo. La elegibilidad de pago se evalúa aparte con la política de RAU, original, copia y reimpresión.

San Julián y Cuatro Cañadas comparten formato según la llamada. Proléa/Cargill requiere un mapeo propio. El diccionario por formato y la clave documental serán validados con los originales vigentes. Ante una coincidencia ambigua, la boleta queda en revisión.

**Aceptación**. Una boleta de cada formato puede completarse y consultarse, incluso si un campo crítico se ingresó manualmente. El sistema identifica el mismo archivo por huella y somete una posible reimpresión o captura de la misma boleta a revisión sin crear otra obligación de pago.

### Proveedores, RAU y límite de compra

Reglas pedidas por Administración el 30 de noviembre de 2026. Dueño, poder y propiedades por RAU, definidos por Orvix el 8 de diciembre de 2026, a validar con Administración. El rendimiento, el período del límite y si su exceso bloquea quedan a validar (D03).

- El proveedor es quien figura en la boleta, entrega el grano y cobra. A menudo es un intermediario que entrega por varios productores con el poder que le otorgan; otras veces es el mismo dueño del campo. Pagos, saldos e historial siguen a su nombre.
- Un proveedor registra nombre o razón social, NIT o CI, procedencia, teléfono y su CI en digital. Los documentos se adjuntan como PDF o imagen.
- Un proveedor puede tener varios RAU, uno por cada dueño con el que trabaja. Cada RAU pertenece a un solo proveedor y su número no puede repetirse entre proveedores.
- Cada RAU registra su número, el dueño (nombre y CI), la CI del dueño, el RAU y el poder en digital, y una o varias propiedades con sus hectáreas certificadas. Si el dueño es el mismo proveedor, se marca así, se usan sus datos y no hace falta el poder. Si el dueño es otro y falta el poder, la ficha y el listado avisan sin bloquear.
- Cada RAU tiene un límite de compra: suma de las hectáreas de sus propiedades × 2,5 = toneladas que se le pueden comprar. El límite se controla por campaña.
- Consumen el límite las boletas del proveedor en revisión, observadas o aprobadas de esa campaña, por su carga a pagar. Borradores y rechazadas no cuentan.
- En la boleta se elige el proveedor y luego uno de sus RAU, buscando por número, dueño o propiedad. Desde ahí se puede crear el proveedor o agregarle un RAU. Si el proveedor tiene un solo RAU, se usa ese. Si tiene varios y no se indica, la boleta puede enviarse a revisión, muestra «Falta indicar el RAU» y no cuenta contra el límite de ningún RAU.
- El sistema avisa, sin bloquear, cuando una boleta deja su RAU por encima del 90 % del límite o lo supera, mientras se revisa y después. La ficha del proveedor muestra por RAU lo comprado, el límite y lo que queda en la campaña elegida, y las boletas sin RAU asignado. El listado de proveedores marca a los que superaron o están cerca del límite en la campaña actual.

**Aceptación**. Con un RAU de dos propiedades de 40 ha y 12 ha, el límite es 130 t; una boleta que lleva lo comprado en la campaña a 135 t muestra que lo supera por 5 t. Un RAU con boletas cargadas no puede quitarse del proveedor. Un RAU nuevo agregado desde la boleta queda guardado en el proveedor y elegido en la boleta.

## IND-03 Liquidaciones y pagos

### Pagos por boleta

Reglas definidas por Orvix el 28 de noviembre de 2026, a validar con Administración y Contabilidad.

- Cada boleta aprobada genera una obligación por su importe, en la moneda de la boleta. Admite pagos totales o parciales en fechas distintas. Su estado de pago es **abierta** mientras tenga saldo, sin pagos o con pago parcial, y **cerrada** cuando queda pagada. Este estado es distinto de la modalidad de precio abierta o cerrada del relevamiento.
- Un pago registra fecha, importe y moneda (BOB o USD), tipo de cambio en bolivianos por dólar vigente en la fecha del pago, método (transferencia bancaria, QR, cheque, depósito u otro), banco, cuenta bancaria, responsable y comprobante adjunto. Todos son obligatorios.
- Cada pago conserva su propio tipo de cambio. Si su moneda difiere de la de la boleta, el importe se convierte con esa tasa y se redondea a centavos. Se conservan el importe original, la tasa y el importe aplicado. Un pago no puede superar el saldo.
- La boleta muestra importe, pagado, saldo, estado e historial de pagos. El listado de boletas muestra junto al estado de cada aprobada si está pagada, con pago parcial o sin pagar. La página de pagos lista las boletas aprobadas, todas por defecto e incluidas las pagadas, con filtros por estado y proveedor y totales por moneda, sin mezclarlas. La ficha de cada proveedor muestra todas sus boletas, sus pagos y su saldo y lo pagado por moneda.

**Aceptación**. Una boleta de Bs 10.000 con un pago de Bs 4.000 queda abierta con Bs 6.000 de saldo. Una boleta en USD pagada en bolivianos aplica el importe convertido con la tasa de ese pago, y dos pagos en fechas distintas conservan tasas distintas. Un pago mayor al saldo se rechaza. Al cubrir el saldo, la boleta queda cerrada.

### Un pago para varias boletas

Supuestos de Orvix del 30 de noviembre de 2026, tomados del relevamiento del 18/11 y a validar con Administración y Contabilidad (D04).

- Un comprobante puede cubrir varias boletas abiertas del mismo proveedor, la misma unidad de negocio y la misma moneda. Una selección que mezcla unidades se paga por separado.
- El importe del comprobante, convertido a la moneda de las boletas con su tipo de cambio, se reparte de la boleta más antigua a la más nueva por fecha de llegada a oficina, saldando cada una antes de pasar a la siguiente. El operador puede ajustar el monto de cada boleta antes de confirmar; la suma debe coincidir con el importe convertido y ninguna boleta puede recibir más que su saldo.
- La glosa se propone con producto, boletas, unidad, toneladas y precio promedio, y se puede editar. Las toneladas son la carga a pagar de las boletas elegidas; el precio promedio es la suma de sus importes dividida por esas toneladas. Ejemplo: «Compra de Soya en grano, boletas 0048249 y 0048509, Cuatro Cañadas, 57,563 t, precio promedio Bs 2.150,00/t».
- El pago conserva el comprobante, la glosa y el monto aplicado a cada boleta. Un pago de una sola boleta es el mismo caso con una asignación.

**Aceptación**. Dos boletas con saldos de Bs 30.000 (la más antigua) y Bs 20.000 y un comprobante de Bs 40.000 aplican Bs 30.000 y Bs 10.000; la segunda queda abierta con Bs 10.000. Una selección con boletas de dos unidades se rechaza. Asignaciones que no suman el importe convertido, o que superan el saldo de una boleta, se rechazan.

### Reversión de un pago

Supuestos de Orvix del 30 de noviembre de 2026, a validar con Administración y Contabilidad (D04 y D05).

- Un pago registrado no se edita ni se borra. Para corregirlo, Administración lo revierte completo con fecha y motivo. El pago original queda visible, marcado como revertido con su fecha, motivo y responsable, y deja de contar en lo pagado.
- Si el comprobante cubría varias boletas, la reversión alcanza a todas y cada una recupera el saldo que se le había aplicado. Después se registra el pago correcto.
- La fecha de reversión no puede ser anterior al pago ni posterior a hoy. Un pago revertido no se puede revertir otra vez.
- Quedan por definir con INDAPO quién autoriza una reversión, si se admiten reversiones parciales y cómo se registra la devolución bancaria.

**Aceptación**. Una boleta cerrada con un único pago de Bs 10.000 que se revierte vuelve a quedar abierta con Bs 10.000 de saldo, y el pago sigue en su historial marcado como revertido. Revertir un pago de dos boletas devuelve a cada una lo que se le había aplicado. Una reversión sin motivo, o de un pago ya revertido, se rechaza.

### Ajuste del líquido pagable

Pedido de Orvix del 30 de noviembre de 2026 para un caso excepcional que se define al pagar.

- Al registrar un pago, de una o varias boletas, Administración puede quitar o reducir el descuento por calidad de una boleta, por ejemplo por afinidad con el proveedor. Lo hace aumentando su líquido pagable: el valor va de la carga registrada en la boleta hasta su peso neto, en la unidad de la carga, y exige motivo.
- El importe se recalcula con el precio de la boleta y el saldo descuenta lo ya pagado. La boleta no cambia: el ajuste queda registrado aparte con el valor anterior y el nuevo, motivo, responsable y el pago que lo originó.
- Si ese pago se revierte, el ajuste deja de aplicarse. Un ajuste posterior reemplaza al anterior. Queda por definir quién autoriza el ajuste (D05).

**Aceptación**. Una boleta con carga de 26,970 t, neto de 27,450 t y precio de Bs 2.150,00/t (importe Bs 57.985,50) ajustada a 27,450 t pasa a Bs 59.017,50 y su saldo sube Bs 1.032,00. Un valor menor a la carga registrada o mayor al neto, o sin motivo, se rechaza. Al revertir el pago que lo originó, el importe vuelve a Bs 57.985,50.

### Anticipo y cierre de precio abierto

Supuestos de Orvix del 30 de noviembre de 2026, tomados del relevamiento del 18/11 y a validar con Administración y Contabilidad (D04).

- Una boleta con modalidad de precio **abierta** tiene un importe **estimado** con el precio informado al registrarla. El estimado se distingue en la boleta, la lista de pagos, la ficha del proveedor y el historial en PDF.
- Un pago puede registrarse como **anticipo**. En boletas con precio abierto es el concepto propuesto y se muestra como referencia el 40–60 % del importe estimado, sin imponerlo. La glosa lo indica.
- **Cierre de precio:** Administración fija el precio final por unidad y, si corresponde, un bono por unidad, con fecha y observaciones. El importe pasa a ser la carga pagable × (precio final + bono) y el saldo descuenta lo ya pagado, incluidos los anticipos. El precio anterior queda en el historial; un cierre posterior corrige al anterior.
- No se puede cerrar con un importe menor a lo ya pagado.
- Quedan por definir con INDAPO la base del anticipo, quién lo autoriza, el tipo de cambio aplicable al cierre y si bonos y ajustes se registran como conceptos separados.

**Aceptación**. Una boleta de 26,970 t con precio abierto estimado en Bs 2.150,00/t (Bs 57.985,50) recibe un anticipo de Bs 23.194,20 (40 %). Al cerrar a Bs 2.200,00/t con bono de Bs 20,00/t, el importe pasa a Bs 59.873,40 y el saldo a Bs 36.679,20. Un cierre cuyo importe queda por debajo de lo pagado se rechaza.

### Pendiente de validar (D04)

- La modalidad comercial es abierta o cerrada. La abierta admite anticipos y cierre posterior según reglas de Administración. Bonos y ajustes se registran como conceptos explícitos. La moneda, tasa aplicada, valor, fecha y versión de la regla quedan asociados a la liquidación o pago que los usa.
- Una boleta puede recibir varios pagos y un pago puede asignarse a varias boletas del mismo beneficiario y unidad de negocio. Se registra el importe aplicado por boleta. El flujo de selección previsualiza totales, toneladas, saldos y glosa. El confirmado registra el comprobante bancario, la fecha y las asignaciones.
- La elegibilidad se comprueba al confirmar, incluyendo las restricciones de documento, RAU y beneficiario que Administración valide. El sistema distingue monto estimado, saldo exigible, pago solicitado si se aprueba ese paso y pago confirmado. Un cambio posterior en una tasa o precio de catálogo deja trazables los valores originales de operaciones ya registradas.
- La corrección de un movimiento confirmado se registra mediante una reversión o ajuste autorizado con referencia al original. Los arqueos y exportaciones reflejan la operación y su corrección.

**Aceptación**. Un anticipo y su cierre producen el saldo acordado con Contabilidad. Una selección que combina unidades requiere liquidaciones separadas. Dos confirmaciones simultáneas sobre el mismo saldo aplican únicamente lo disponible. El mismo envío con idéntica clave de reintento devuelve el resultado previo. Una clave reutilizada con otro contenido se rechaza.

## IND-04 Clientes y despachos

Cliente y proveedor son registros comerciales independientes. El cliente registra nombre o razón social, NIT o CI (único entre clientes), ciudad, persona de contacto y teléfono. Un cliente inactivo no aparece al registrar despachos nuevos. Un cliente con despachos no se elimina; se desactiva. Un despacho confirmado tiene cliente, fecha, número de documento, destino y las líneas de producto requeridas. Cada línea conserva cantidad, unidad (toneladas o kilogramos) y precio. El despacho tiene una sola moneda (BOB o USD) y conserva los totales y el respaldo que correspondan. Se guarda como borrador hasta confirmarlo: el borrador solo exige cliente, y la confirmación exige fecha no futura, número de documento único, destino y líneas completas. La confirmación genera la cuenta por cobrar por el total, y el despacho confirmado ya no se edita. La ficha del cliente muestra sus despachos y su saldo por cobrar por moneda. Las correcciones de despachos con abonos requieren una operación auditada que preserve las aplicaciones existentes o revertidas según la política aprobada.

**Aceptación**. Un despacho con varias líneas cambia a pendiente de cobro al confirmar. El saldo de la ficha del cliente y el documento de respaldo corresponden a ese despacho. Repetir la confirmación conserva una sola cuenta por cobrar.

## IND-05 Cobros

Se registra el comprobante de un abono y se previsualiza su distribución a los despachos pendientes del cliente, empezando por el de mayor antigüedad. La fecha que ordena el FIFO, el desempate y el tratamiento de excedentes se validan con Administración. La confirmación recalcula la distribución con saldos vigentes. Si la vista previa quedó desactualizada, se devuelve la nueva distribución para revisión. El historial conserva cobros, aplicaciones y anulaciones.

Reglas provisionales de D06, definidas por Orvix el 30 de noviembre de 2026 y a validar con Administración:

- Un cobro registra cliente, fecha (no futura), importe, moneda, método (transferencia, QR, cheque, depósito, efectivo u otro) y comprobante adjunto. El banco y el número de comprobante son opcionales.
- El FIFO ordena los despachos pendientes por fecha del despacho y, a igual fecha, por número de documento.
- Un cobro solo se aplica a despachos de su misma moneda, sin conversión.
- No se acepta un cobro mayor que el saldo pendiente del cliente en esa moneda: no hay saldo a favor hasta que Administración lo defina.
- Anular un cobro exige fecha y motivo. El cobro queda en el historial como anulado y sus aplicaciones dejan de contar, así que los despachos recuperan su saldo.

**Aceptación**. Con saldos de Bs 5.000, Bs 12.000 y Bs 6.500 en orden de antigüedad, un abono de Bs 10.000 aplica Bs 5.000 a cada uno de los dos primeros y deja Bs 13.500 pendientes. El ejemplo reproduce el relevamiento histórico. Se validará con un caso operativo de INDAPO.

## IND-06 Reportes

Consultas internas de boletas recibidas, reportes por proveedor, pagos y saldos, despachos y cuentas por cobrar. Las vistas diferencian fecha de camión, llegada y operación financiera cuando sean aplicables. Los importes se agregan en su moneda o mediante una conversión aprobada visible. Las exportaciones XLSX usan los mismos filtros, permisos y definiciones que la vista. Desde la ficha del proveedor se genera su historial en PDF para enviárselo: boletas aprobadas con pesos y descuentos por calidad, pagos, y saldo por moneda, filtrable por campaña y fechas de pesaje. El portal de autoservicio para proveedores queda fuera del MVP.

Reglas provisionales de los reportes, definidas por Orvix el 30 de noviembre de 2026 y a validar con Administración y Contabilidad (D04):

- Cada reporte define sus columnas una sola vez: la tabla en pantalla y la exportación XLSX usan las mismas filas, columnas y filtros. La hoja empieza con el título, los filtros aplicados y la fecha de generación, y termina con los totales.
- Los importes se suman por moneda, sin conversión. Los números se exportan como números (importes con 2 decimales, pesos con 3 y tipo de cambio con 4) y las fechas como texto AAAA-MM-DD.
- **Compras:** boletas aprobadas, o todas las recibidas, filtrables por campaña, unidad de negocio, proveedor y rango de fechas de pesaje o de llegada a oficina. Muestra pesos, carga, precio vigente, importe (marcado si es estimado), pagado, saldo y estado de pago. Solo las aprobadas tienen obligación y suman en los totales.
- **Pagos:** comprobantes por fecha de pago, filtrables por proveedor, moneda y estado, con boletas, concepto, método, banco, cuenta, responsable, importe, tipo de cambio, lo aplicado, glosa y reversión. Los revertidos se listan pero no suman.
- **Despachos:** por cliente, moneda, rango de fechas de despacho y alcance (confirmados, por cobrar, cobrados o con borradores), con importe, cobrado, saldo y estado. Los borradores se listan pero no suman.
- **Cobros:** por cliente, moneda, rango de fechas de cobro y estado, con método, banco, comprobante, despachos aplicados y anulación. Los anulados se listan pero no suman.

**Aceptación**. Un reporte filtrado reconcilia con sus registros operativos, muestra qué saldos son estimados o exigibles, diferencia monedas y conserva en la exportación el mismo ámbito de datos que en pantalla.
