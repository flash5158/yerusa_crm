# Investigación DGII — Facturación electrónica (e-CF) para CRM con facturación

**Proyecto:** CRM con facturación para cliente en República Dominicana
**Cliente / emisor de los ejemplos:** **Yerusa Traveler's** — agencia de viajes
**Fecha de consulta de las fuentes:** **30 de noviembre de 2026** (12:46 EST / 17:46 UTC)
**Idioma:** español
**Alcance:** solo investigación. No se construyó código. Este informe es la base técnica para que otro agente construya el módulo de facturación.

> **Regla de ejemplos:** todos los ejemplos de emisor usan **Yerusa Traveler's** como razón social y servicios de viaje (paquetes, destinos, reservas, pasajeros). **Todo RNC de emisor en los ejemplos es FICTICIO y va marcado como DEMO.** No usar esos RNC en producción. El RNC real del cliente debe obtenerse de su registro en la DGII (ver §7 y §11).

> **Regla de veracidad de este informe:** cada afirmación lleva su fuente. Las fuentes marcadas **[OFICIAL DGII]** fueron leídas directamente en `dgii.gov.do` o `ayuda.dgii.gov.do` el 30-nov-2026. Las marcadas **[SECUNDARIA]** son guías de terceros que citan normativa DGII; se usan solo donde la fuente oficial no era accesible en texto o no detallaba el punto, y se marcan como tales. Donde no se pudo verificar un dato (por ejemplo, una URL exacta de endpoint), se escribe literalmente **no verificado**. No se inventaron URLs, códigos ni endpoints.

---

## Índice

1. [Comprobantes fiscales electrónicos (e-CF)](#1-comprobantes-fiscales-electrónicos-e-cf)
2. [Tipos de NCF y e-CF](#2-tipos-de-ncf-y-e-cf)
3. [Estructura del XML e-CF](#3-estructura-del-xml-e-cf)
4. [Firma digital con certificado](#4-firma-digital-con-certificado)
5. [Servicio web de recepción de la DGII](#5-servicio-web-de-recepción-de-la-dgii)
6. [Secuencias de NCF / e-NCF](#6-secuencias-de-ncf--e-ncf)
7. [Validación de RNC](#7-validación-de-rnc)
8. [ITBIS](#8-itbis)
9. [Notas de crédito (B04 / E34) y anulación](#9-notas-de-crédito-b04--e34-y-anulación)
10. [Factura física / Representación Impresa (RI)](#10-factura-física--representación-impresa-ri)
11. [LO QUE FALTA PARA IR EN VIVO](#11-lo-que-falta-para-ir-en-vivo)
12. [Fuentes consultadas](#12-fuentes-consultadas)

---

## 1. Comprobantes fiscales electrónicos (e-CF)

### 1.1 Qué es un e-CF

> «El comprobante Fiscal Electrónico es un documento que se emite, valida y se almacena en forma electrónica, acreditando la transferencia de bienes, entrega en uso o la prestación de servicios, y que cumple con los mismos propósitos que una factura de papel, tanto para los emisores y receptores como para terceros interesados.» **[OFICIAL DGII]**

Características oficiales **[OFICIAL DGII]**:

- Tiene validez y efectos legales iguales que las facturas en papel.
- Se emite electrónicamente.
- Posee un formato estándar de factura (`.xml`).
- Está firmado digitalmente.
- Ofrece mayor seguridad e integridad de la información.

El Informe Técnico de la DGII añade que el e-CF tiene igual validez y efectos legales que el comprobante no electrónico, pero difiere en que se emite electrónicamente, mantiene un formato estándar XML y está firmado electrónicamente **[OFICIAL DGII]**.

**Consecuencia práctica para el CRM:** un e-CF que la DGII nunca recibió **no es una factura válida**, por más oficial que parezca la impresión. La validez nace de la emisión + firma + envío + aceptación por la DGII (ver §5). El CRM debe tratar «emitido en el sistema» y «aceptado por DGII» como dos estados distintos, nunca como uno solo.

### 1.2 Marco legal

| Norma | Qué regula |
|---|---|
| **Ley núm. 32-23 de Facturación Electrónica** (16-may-2023) | Obligatoriedad, plazos por segmento, infracciones y sanciones. Art. 37 fija los plazos escalonados. |
| **Decreto 587-24** | Reglamento para la aplicación de la Ley 32-23. |
| **Norma General 01-2020** | Regula la emisión y el uso de los e-CF. |
| **Norma General 06-18** | Comprobantes fiscales (serie B y asignación de secuencias). |
| **Norma General 05-19** | Creó los tipos B16 y B17. |
| **Decreto 254-06** | Reglamento para la regulación de la impresión, emisión y entrega de comprobantes fiscales. |
| **Ley 11-92 (Código Tributario)** | Marco tributario general; arts. 343–344 (ITBIS exento / tasa reducida), art. 338 (notas de crédito e ITBIS). |

Fuentes: base legal citada en la página de ayuda CA3992 de la DGII **[OFICIAL DGII]**; descripción de la Ley 32-23 y el Decreto 587-24 **[SECUNDARIA]** — https://blog.alegra.com/republica-dominicana/habilitarse-como-facturador-electronico/ y https://jdm.com.do/guia-facturacion-electronica/ (consultadas 30-nov-2026).

### 1.3 Quiénes están obligados

La obligación cubre a las personas físicas y jurídicas, públicas o privadas, y a las entidades sin personalidad jurídica que operen en el país y transfieran bienes, entreguen en uso o presten servicios. Lo que cambia por contribuyente no es el «si», es el «cuándo» (calendario del art. 37 de la Ley 32-23 y avisos DGII) **[SECUNDARIA]**.

Calendario vigente según las fuentes consultadas el 30-nov-2026 **[SECUNDARIA — verificar en dgii.gov.do antes de comunicar una fecha al cliente, porque el calendario cambió en noviembre de 2026]**:

| Segmento | Fecha aplicable | Estado al 30-nov-2026 |
|---|---|---|
| Grandes Contribuyentes Nacionales | 15-ene / 15-mar / 15-may 2024 (tres subgrupos) | Vencido; emisión exclusiva e-CF. Secuencias B vencidas el 31-dic-2025 (Aviso 25-25). |
| Grandes Contribuyentes Locales y Medianos | Emisión exclusiva e-CF desde **1-nov-2026** (Aviso 17-26 / 14-26) | En vigor; serie B solo en contingencia. |
| Pequeños, Micros y No Clasificados | Plazo escrito **15-nov-2026** (Aviso 06-26, prórroga automática de 6 meses) | **Plazo escrito vencido el 15-nov-2026.** El 16-nov-2026 la DGII informó que por el momento no aplicará multas, penalidades ni bloqueos. El 17-nov-2026 anunció que ampliará el plazo para micro y pequeños y que comunicaría la nueva fecha y los criterios **a más tardar el 30-nov-2026**. Al 27-nov-2026 no se había publicado ningún aviso nuevo con la fecha nueva (último aviso listado: 18-26, del 13-nov-2026). |
| Contribuyentes nuevos (inscritos en RNC) | 120 días desde la inscripción en el RNC (art. 7, Reglamento 587-24) | Regla individual, independiente del calendario general. |

Fuentes: https://siemprealdia.co/republica-dominicana/impuestos/calendario-de-implementacion-de-facturacion-electronica/ y https://siemprealdia.co/republica-dominicana/impuestos/pasos-practicos-para-cumplir-con-la-facturacion-electronica-obligatoria/ (consultadas 30-nov-2026) **[SECUNDARIA]**; https://blog.alegra.com/republica-dominicana/habilitarse-como-facturador-electronico/ (consultada 30-nov-2026) **[SECUNDARIA]**.

**Implicación para Yerusa Traveler's:** la clasificación del cliente en la DGII (grande local / mediano / pequeño / micro / no clasificado) determina si hoy ya debe emitir solo e-CF o si sigue en el periodo de ampliación anunciada. **El CRM no debe asumir la clasificación: debe leerse del RNC del cliente en la DGII.** Si el cliente es pequeño/micro, puede seguir emitiendo serie B hasta que la DGII publique la nueva fecha, pero el módulo e-CF debe estar listo igualmente, porque la obligación de fondo no desapareció.

### 1.4 Proceso de registro / certificación como emisor electrónico

Requisitos para solicitar ser autorizado como emisor electrónico **[OFICIAL DGII]** (documento «Proceso de Certificación para ser Emisor Electrónico», DGII):

1. Estar inscrito en el Registro Nacional de Contribuyentes (RNC).
2. Poseer clave de acceso a la Oficina Virtual (OFV).
3. Tener autorización para emitir comprobantes fiscales (Alta NCF).
4. Disponer de un certificado digital para Procedimiento Tributario, emitido por una prestadora de servicios de confianza (entidad de certificación), que corresponda a la persona que actuará como Usuario Administrador e-CF. El representante debe estar vinculado al RNC del contribuyente solicitante.
5. Disponer de un software para la emisión de e-CF.
6. Estar al día en el cumplimiento de sus obligaciones tributarias.

Pasos (resumen oficial) **[OFICIAL DGII]**:

1. **Solicitud (1.ª etapa):** completar el **Formulario de Solicitud para ser Emisor Electrónico (FI-GDF-016)** en la OFV. Si cumple las especificaciones, el contribuyente recibe por el Buzón de la OFV un mensaje con las instrucciones para acceder al **Portal de Certificación**.
2. **Set de pruebas (2.ª etapa):** en el Portal de Certificación, con usuario y clave, el contribuyente puede practicar en el ambiente de **pre-certificación** antes de iniciar la certificación, para confirmar la adecuación e integración de su sistema. Luego inicia la certificación seleccionando «Crear Postulación» en la opción «Emisor Electrónico» y completando el formulario de postulación.
3. **Certificación (3.ª etapa):** la DGII valida la capacidad técnica del sistema (emisión, recepción, representación impresa, acuses, aprobación comercial, etc.). Al completar las etapas y la **Declaración Jurada**, la DGII habilita al contribuyente como emisor electrónico y habilita el menú de Facturación Electrónica en la OFV para solicitar e-NCF e iniciar la emisión.

Detalle de las pruebas según fuentes secundarias que resumen el documento DGII **[SECUNDARIA — el documento oficial completo es el PDF citado abajo; el CRM debe seguir ese PDF, no este resumen]**: la postulación incluye los datos del software y las URL de recepción, aprobación comercial y autenticación; se genera un XML, se firma y se sube; las pruebas de datos usan un Excel de casos que el sistema debe reproducir en XML en el mismo orden y con los mismos campos; hay pruebas de recepción (la DGII envía e-CF y el sistema devuelve el acuse), de anulación y de declaración jurada firmada. Fuente: https://transaduanas.com/como-ser-emisor-electronico/ (consultada 30-nov-2026).

**Vía alternativa — Facturador Gratuito de la DGII:** quienes solicitan el Facturador Gratuito **no pasan por el proceso de certificación técnica**. Se pide en la OFV, menú Solicitudes, «Solicitud de Uso del Facturador Gratuito». La DGII ofrece además un certificado digital sin costo por un año, de uso exclusivo en el Facturador Gratuito (ver §4). Fuente **[SECUNDARIA]**: https://escuela-emprendedores.alegra.com/republica-dominicana/dominicana-pasos-para-ser-emisor-electronico/ y https://transaduanas.com/como-ser-emisor-electronico/ (consultadas 30-nov-2026). **Esto es relevante para el CRM:** si Yerusa Traveler's es pequeña y opta por el Facturador Gratuito, no necesita certificación de software propio; si emite con software propio o de un proveedor (PSFE), sí necesita certificación.

**Tres vías de emisión reconocidas** **[SECUNDARIA]**: (a) desarrollo propio certificado, (b) Proveedor de Software de Facturación Electrónica (PSFE / proveedor homologado), (c) Facturador Gratuito de la DGII.

Fuente oficial principal de esta sección:
- https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Documentacin%20sobre%20eCF/Documentaciones%20Proceso%20de%20Certificaci%C3%B3n%20FE/Proceso%20de%20Certificacion%20para%20ser%20Emisor%20Electronico.pdf — «Proceso de Certificación para ser Emisor Electrónico», DGII (consultado 30-nov-2026 vía resultado de búsqueda; el texto citado arriba procede de ese documento) **[OFICIAL DGII]**.

---

## 2. Tipos de NCF y e-CF

### 2.1 Cómo se lee un NCF

**Serie B (no electrónico): 11 caracteres** — letra `B` + 2 dígitos de tipo + 8 dígitos de secuencia. Ejemplo: `B0100000001` **[SECUNDARIA verificada contra varias fuentes]**.

**Serie E (electrónico, e-NCF): 13 caracteres** — letra `E` + 2 dígitos de tipo + 10 dígitos de secuencia. Ejemplo oficial: `E310000000005` **[OFICIAL DGII]**.

> «La letra E identifica la serie del e-CF. Los primeros dos dígitos siguientes a la letra identifican el tipo de e-CF. Los diez dígitos restantes corresponden [a] la secuencia.» **[OFICIAL DGII]** — https://ayuda.dgii.gov.do/conversations/facturacin-electrnica/ca3992-qu-es-un-comprobante-fiscal-electrnico-ecf-y-cmo-est-estructurado/5f3c17bf8cd858ce87a7ea79 (consultada 30-nov-2026).

**Advertencia importante:** los dos dígitos del tipo **no coinciden** entre la serie B y la serie E. B01 se vuelve E31, B02 se vuelve E32, etc. No es un simple cambio de letra. Fuente **[SECUNDARIA]**: https://paquetes.do/guias/tipos-de-e-cf (consultada 30-nov-2026).

### 2.2 Tabla completa — serie B y su par electrónico

La lista de tipos E (10 tipos vigentes) y sus definiciones proceden del **Informe Técnico e-CF v1.0 de la DGII, §6.1** **[OFICIAL DGII]**. La equivalencia B↔E procede de la Guía del Contribuyente núm. 6 y del art. 15 de la Ley 32-23, según las fuentes secundarias citadas **[SECUNDARIA]**.

| Serie B | Nombre (serie B) | Par e-CF | Nombre (serie E) | Cuándo se usa |
|---|---|---|---|---|
| **B01** | Factura de crédito fiscal | **E31** | Factura de Crédito Fiscal Electrónica | Ventas a empresas o contribuyentes con RNC/cédula que necesitan sustentar costos, gastos o crédito de ITBIS. **Es el tipo principal para Yerusa Traveler's cuando el cliente es una empresa que pide crédito fiscal** (ej.: una empresa que compra un paquete corporativo / viaje de incentivos para sus empleados y lo deduce como gasto). |
| **B02** | Factura de consumo | **E32** | Factura de Consumo Electrónica | Ventas a consumidores finales que no requieren sustentar crédito fiscal ni gastos. **Es el tipo del día a día de una agencia de viajes minorista** (ej.: un pasajero compra un paquete a Punta Cana para vacaciones personales). |
| **B03** | Nota de débito | **E33** | Nota de Débito Electrónica | Aumentar el monto de un comprobante ya emitido: intereses por mora, fletes u otros costos posteriores. Ej. en viajes: recargo por cambio de fecha / penalidad de la aerolínea repercutida al pasajero después de facturar. |
| **B04** | Nota de crédito | **E34** | Nota de Crédito Electrónica | Anular, devolver, descontar o corregir una factura ya emitida. Ver §9. Ej.: cancelación de una reserva, devolución parcial por cambio de hotel a uno de menor categoría. |
| **B11** | Comprobante de compras (proveedor informal) | **E41** | Comprobante Electrónico de Compras | Lo emite quien compra a personas **no registradas como contribuyentes**. Ej.: Yerusa Traveler's paga a un guía local informal / transportista no registrado por un traslado. |
| **B12** | Registro Único de Ingresos | **— sin par electrónico —** | — | Resumen diario de ventas a consumidores finales, solo en actividades autorizadas. **No tiene equivalente E.** No asumir que existe un E42 para esto (ver §2.3). |
| **B13** | Gastos menores | **E43** | Comprobante Electrónico para Gastos Menores | Gastos de caja chica del personal en ocasión del trabajo: consumibles, pasajes y transporte público, tarifas de estacionamiento y peajes. Ej.: peajes y parqueo de un empleado de Yerusa Traveler's en un traslado al aeropuerto. |
| **B14** | Comprobante para regímenes especiales | **E44** | Comprobante Electrónico para Regímenes Especiales | Ventas exentas de ITBIS y/o ISC a personas físicas o jurídicas acogidas a regímenes especiales (zonas francas, CONFOTUR, embajadas, etc.) mediante leyes especiales, contratos o convenios ratificados por el Congreso. |
| **B15** | Comprobante gubernamental | **E45** | Comprobante Electrónico Gubernamental | Ventas al Gobierno Central, instituciones descentralizadas y autónomas, instituciones de la Seguridad Social y cualquier entidad gubernamental que no realice actividad comercial. Ej.: Yerusa Traveler's vende paquetes / servicios de viaje a un ministerio. |
| **B16** | Comprobante para exportaciones | **E46** | Comprobante Electrónico para Exportaciones | Ventas de bienes fuera del territorio nacional; exportadores, empresas de zonas francas y zonas francas comerciales. Para una agencia de viajes, uso poco frecuente; no confundir «vender un viaje al extranjero» con «exportación» — la exportación en este tipo es de bienes. |
| **B17** | Comprobante para pagos al exterior | **E47** | Comprobante Electrónico para Pagos al Exterior | Pagos de rentas de fuente dominicana a personas físicas o jurídicas no residentes, obligadas a la retención total del ISR (arts. 297 y 305 del Código Tributario). Ej.: Yerusa Traveler's paga a un proveedor hotelero / operador no residente por servicios de fuente dominicana. |

Definiciones oficiales de cada tipo E (Informe Técnico e-CF v1.0, §6.1) **[OFICIAL DGII]** — https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Documentacin%20sobre%20eCF/Informe%20y%20Descripci%C3%B3n%20T%C3%A9cnica/Informe%20T%C3%A9cnico%20e-CF%20v1.0.pdf (consultado 30-nov-2026):

- **E31:** registra transacciones de compra y venta de bienes y/o servicios y permite al receptor sustentar gastos y costos o crédito fiscal.
- **E32:** acredita la transferencia de bienes, la entrega en uso o la prestación de servicios a consumidores finales.
- **E33:** la emiten vendedores/prestadores para recuperar costos y gastos (intereses por mora, fletes u otros) incurridos con posterioridad a la emisión de comprobantes.
- **E34:** la emiten vendedores/prestadores por modificaciones posteriores en las condiciones de venta pactadas: anular operaciones, efectuar devoluciones, conceder descuentos y bonificaciones, subsanar errores o casos similares.
- **E41:** la emiten personas físicas y jurídicas cuando adquieren bienes o servicios de personas no registradas como contribuyentes.
- **E43:** sustenta pagos realizados por su personal, en territorio dominicano o en el extranjero, en ocasión de actividades relacionadas con el trabajo (consumibles, pasajes y transporte público, estacionamiento y peajes).
- **E44:** factura transferencias o servicios exentos de ITBIS y/o ISC a personas acogidas a regímenes especiales de tributación.
- **E45:** factura la venta de bienes o servicios al Gobierno Central, instituciones descentralizadas y autónomas, Seguridad Social y cualquier entidad gubernamental que no realice actividad comercial.
- **E46:** reporta ventas de bienes fuera del territorio nacional (exportadores, zonas francas).
- **E47:** se emite por pago de rentas gravadas de fuente dominicana a no residentes obligados a la retención total del ISR.

Fuentes secundarias de la tabla de equivalencias: https://paquetes.do/guias/tipos-de-e-cf; https://facturasimple.com/do/blog/do-tipos-ecf-serie-e-e31-al-e47-republica-dominicana; https://zagirova.com/tipos-de-comprobante-fiscal-ncf-y-e-cf (todas consultadas 30-nov-2026) **[SECUNDARIA]**.

### 2.3 Corrección importante: NO existe E42 (ni E35–E40)

El catálogo vigente de e-CF tiene **exactamente 10 tipos: E31, E32, E33, E34, E41, E43, E44, E45, E46 y E47** **[OFICIAL DGII]**. No existe E42, ni E35, E36, E37, E38, E39 o E40. El salto de E34 a E41 y de E41 a E43 no es un error: refleja que los tipos 35–40 y 42 no fueron asignados. **El CRM no debe ofrecer E42 como opción ni mapear B12 a ningún tipo E.** B12 (Registro Único de Ingresos) no tiene par electrónico **[SECUNDARIA]**.

### 2.4 Regla de decisión para el CRM (Yerusa Traveler's)

1. ¿El cliente pide sustentar gasto / crédito fiscal y tiene RNC (9 dígitos) o cédula (11 dígitos) como contribuyente? → **E31** (o B01 si aún emite en papel).
2. ¿Es consumidor final sin necesidad fiscal? → **E32** (o B02).
3. ¿Es una venta al Estado? → **E45** (o B15).
4. ¿Es una venta exenta a régimen especial (zona franca, CONFOTUR, embajada)? → **E44** (o B14). Exige verificar el carnet / régimen vigente del cliente; no basta con que el cliente lo afirme.
5. ¿Se corrige un comprobante ya emitido? → **E33** (aumenta) o **E34** (reduce/anula). Nunca editar el original. Ver §9.
6. ¿Yerusa Traveler's compra a un informal? → **E41** (o B11). ¿Gasto menor de un empleado? → **E43** (o B13). ¿Pago al exterior a no residente? → **E47** (o B17).

---

## 3. Estructura del XML e-CF

### 3.1 Documento normativo de referencia (obligatorio para el desarrollador)

El detalle campo por campo, con largo máximo, tipo de dato y código de obligatoriedad, está en el documento **«Formato del Comprobante Fiscal Electrónico (e-CF)», versión 1.0** de la DGII (87 páginas en la versión citada por fuentes secundarias; la DGII publicó una actualización en octubre de 2025) y en el **«Formato de Resumen Factura de Consumo Electrónica < DOP 250,000 (RFCE)», versión 1.0 (enero 2020)**. **Este informe no reproduce esa tabla completa: el agente constructor debe descargar el Formato e-CF v1.0 vigente del portal de documentación de la DGII y programar contra él y contra su XSD.** La lista de documentos está en:

- https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Documentacin%20sobre%20eCF/Informe%20y%20Descripci%C3%B3n%20T%C3%A9cnica/Informe%20T%C3%A9cnico%20e-CF%20v1.0.pdf — Informe Técnico e-CF v1.0 **[OFICIAL DGII]** (consultado 30-nov-2026).
- https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Documentacin%20sobre%20eCF/Formatos%20XML/Formato%20Resumen%20Factura%20Consumo%20Electr%C3%B3nica%20v1.0.pdf — Formato RFCE v1.0 **[OFICIAL DGII]** (consultado 30-nov-2026 vía búsqueda).

### 3.2 Secciones del e-CF (Informe Técnico, §11.1) **[OFICIAL DGII]**

| Sección | Descripción | Obligatoriedad |
|---|---|---|
| **A. Encabezado** | Identificación del e-CF: datos del emisor, del receptor (comprador) y datos tributarios. Contiene las áreas: Identificación del Documento, Emisor, Receptor (Comprador), Informaciones Adicionales, Transporte, Totales y Otra Moneda. | **Obligatorio, todos los tipos** |
| **B. Detalle de Bienes o Servicios** | Una línea por cada ítem. | **Obligatorio, todos los tipos** |
| **C. Subtotales Informativos** | Subtotales informativos. No aumentan ni disminuyen la base del impuesto ni modifican los totalizadores. | Opcional, todos |
| **D. Descuentos o Recargos** | Descuentos o recargos globales que afectan al total del e-CF. | Condicional, todos |
| **E. Paginación** | Cantidad de páginas del e-CF en la Representación Impresa y qué ítems van en cada una. | Opcional, todos |
| **F. Información de Referencia** | e-CF modificados por Nota de Crédito o Débito Electrónica y e-CF emitidos por reemplazo de un comprobante emitido en contingencia. | Obligatorio solo para Notas de Crédito y Débito Electrónicas cuando modifican un documento en papel o uno electrónico; condicional para el resto (sustitución de un NCF por un e-CF en contingencia). |
| **G. Fecha y Hora de la firma digital** | Fecha y hora en que se firmó. | **Obligatorio, todos** |
| **H. Firma Digital** | Firma digital sobre toda la información anterior, para garantizar la integridad del e-CF. | **Obligatorio, todos** |

Códigos de obligatoriedad por campo (Formato e-CF) **[OFICIAL DGII]**: `0` = no corresponde (el dato no debe ir en ese documento); `1` = obligatorio (siempre); `2` = condicional (obligatorio si se cumple una condición); `3` = opcional. La obligatoriedad varía por tipo de e-CF: el mismo campo puede ser obligatorio en E31 y no corresponder en otro tipo. **El CRM debe validar por tipo, no con una única lista.**

### 3.3 Campos obligatorios del encabezado (lo mínimo que el CRM debe capturar)

Los nombres de etiquetas (`tags`) siguientes están verificados en el Formato RFCE de la DGII y en ejemplos JSON→XML que reproducen el esquema DGII **[OFICIAL DGII para los tags del RFCE; SECUNDARIA para el ejemplo completo — ver nota al pie de esta sección]**:

**Área Identificación del Documento (`<IdDoc>`)**
- `<Version>` — versión del formato utilizado. Valor: `1.0`.
- `<TipoeCF>` — código de tipo: `31`, `32`, `33`, `34`, `41`, `43`, `44`, `45`, `46` o `47`.
- `<eNCF>` — e-NCF, 13 caracteres (letra E + 2 dígitos de tipo + 10 de secuencia), de una secuencia autorizada por la DGII.
- `<FechaVencimientoSecuencia>` — fecha de vencimiento de la secuencia, formato `DD-MM-AAAA` (ej.: `31-12-2028` en ejemplos de pruebas).
- `<TipoIngresos>` — código de tipo de ingreso, p. ej. `01` ingresos por operaciones (no financieros), `02` ingresos financieros, `03` ingresos extraordinarios. **Verificar el catálogo vigente en el Formato e-CF; el ejemplo `05` aparece en documentación de terceros.**
- `<TipoPago>` — `1` contado, `2` crédito, `3` gratuito.
- `<FechaLimitePago>` — cuando el pago es a crédito.
- `<IndicadorEnvioDiferido>`, `<IndicadorMontoGravado>` — indicadores (valores `0`/`1` según el formato).
- Tabla de Formas de Pago (hasta 7 repeticiones): `<FormaPago>` + `<MontoPago>` (monto numérico, 16 enteros y 2 decimales, ≥ 0).
- `<TotalPaginas>` — total de páginas de la Representación Impresa.

**Área Emisor (`<Emisor>`)**
- `<RNCEmisor>` — RNC del emisor, 9 u 11 dígitos (ver §7). Se valida contra el Registro Nacional de Contribuyentes.
- `<RazonSocialEmisor>` — razón social del emisor. En los ejemplos: `Yerusa Traveler's`.
- `<DireccionEmisor>` — dirección del emisor.
- `<FechaEmision>` — fecha de emisión del comprobante, formato `DD-MM-AAAA`.

**Área Comprador (`<Comprador>`)**
- `<RNCComprador>` — RNC o cédula del comprador (9 u 11 dígitos). Obligatorio en E31; condicional en otros tipos. **Cambio 2026 [SECUNDARIA]:** la DGII actualizó los esquemas XSD de E33 y E34 y el campo de información del comprador dejó de ser obligatorio en el encabezado de ambos. Verificar contra el XSD vigente antes de programar la obligatoriedad de E33/E34.
- `<RazonSocialComprador>` — nombre / razón social del comprador.

**Área Totales (`<Totales>`)**
- `<MontoGravadoTotal>` — base gravada total.
- `<MontoGravadoI1>` — base gravada a la tasa ITBIS 1 (18%).
- `<MontoExento>` — monto exento de ITBIS.
- `<ITBIS1>` — tasa ITBIS 1, en porcentaje: `18`.
- `<TotalITBIS>` / `<TotalITBIS1>` — ITBIS total.
- `<MontoTotal>` — monto total del comprobante (base + ITBIS − descuentos + recargos).
- `<MontoNoFacturable>` — cuando aplica.

**Detalle (`<DetallesItems>` / `<Item>`)** — una línea por ítem:
- `<NumeroLinea>` — número de línea (1, 2, 3…).
- `<IndicadorFacturacion>` — indicador de facturación del ítem.
- `<NombreItem>` — descripción del bien o servicio. Ej. para Yerusa Traveler's: `Paquete Punta Cana 4 noches — hotel + traslados`, `Boleto aéreo Santo Domingo–Miami`, `Excursión Saona día completo`.
- Cantidad, precio unitario, subtotal por línea, indicador de ITBIS por línea y `<MontoItem>` — monto de la línea. **Los nombres exactos de cantidad/precio y su obligatoriedad deben tomarse del Formato e-CF v1.0, no de este resumen** (ver §3.1).
- **Tope oficial: máximo 1,000 líneas por e-CF** (actualización 17-ago-2022 del Informe Técnico) **[OFICIAL DGII]**.

**Reglas de formato generales** (Informe Técnico, §11.1.2) **[OFICIAL DGII]**:
- Los montos se expresan en pesos dominicanos (DOP), excepto los campos de otra moneda.
- En datos numéricos, los decimales se separan con **punto** (`.`). No se separan los miles con ningún carácter.
- En datos alfanuméricos hay caracteres no permitidos (la lista está en el Formato e-CF; el texto extraído del Informe Técnico se corta en ese punto — **no verificado el listado completo en esta investigación; consultar el Formato e-CF**).

**Reglas de cuadratura y redondeo:** el Informe Técnico dedica las secciones 12 (Regla de tolerancia / cuadratura) y 13 (Regla de redondeo) a la tolerancia admitida entre la suma de líneas y los totales. **No se reproduce aquí el valor numérico de la tolerancia porque el texto extraído no lo incluía de forma legible; el constructor debe leer las secciones 12 y 13 del Informe Técnico antes de programar la validación de totales.** Marcado como **no verificado en esta investigación**.

### 3.4 Formato del NCF electrónico (resumen)

- 13 posiciones: `E` + 2 dígitos de tipo + 10 dígitos de secuencia. Ejemplo oficial: `E310000000005` **[OFICIAL DGII]**.
- La secuencia está vigente desde la fecha de autorización **hasta el 31 de diciembre del año siguiente** y no puede usarse después de su vencimiento **[OFICIAL DGII]** (con las excepciones de B02/E32, B04/E34 y B12, ver §6).
- El campo `<NCFModificado>` en notas de crédito/débito tiene longitud **11, 13 o 19**, porque una nota electrónica puede modificar tanto un comprobante electrónico (serie E, 13) como uno no electrónico (serie B, 11, o serie A, 19) **[OFICIAL DGII]**.

### 3.5 Ejemplo de esqueleto XML/JSON (Yerusa Traveler's — DEMO)

Este ejemplo reproduce la estructura de etiquetas verificadas en las fuentes citadas. **Es un esqueleto didáctico, no un XML válido para enviar a la DGII: faltan campos por tipo, el XSD vigente y la firma.** Los valores numéricos son un ejemplo aritmético (base 10,000 + 18% = 11,800).

```xml
<!-- EJEMPLO DIDÁCTICO — NO ENVIAR A LA DGII. RNC ficticio marcado DEMO. -->
<ECF>
  <Encabezado>
    <Version>1.0</Version>
    <IdDoc>
      <TipoeCF>31</TipoeCF>
      <eNCF>E310000000001</eNCF><!-- DEMO: secuencia de pruebas, no autorizada -->
      <FechaVencimientoSecuencia>31-12-2028</FechaVencimientoSecuencia>
      <TipoIngresos>01</TipoIngresos>
      <TipoPago>1</TipoPago>
    </IdDoc>
    <Emisor>
      <RNCEmisor>101000001</RNCEmisor><!-- DEMO — RNC FICTICIO -->
      <RazonSocialEmisor>Yerusa Traveler's</RazonSocialEmisor>
      <DireccionEmisor>Calle Ejemplo No. 123, Santo Domingo, Rep. Dom.</DireccionEmisor>
      <FechaEmision>30-11-2026</FechaEmision>
    </Emisor>
    <Comprador>
      <RNCComprador>131000002</RNCComprador><!-- DEMO — RNC FICTICIO del cliente empresa -->
      <RazonSocialComprador>Empresa Cliente Ejemplo SRL</RazonSocialComprador>
    </Comprador>
    <Totales>
      <MontoGravadoTotal>10000.00</MontoGravadoTotal>
      <MontoGravadoI1>10000.00</MontoGravadoI1>
      <ITBIS1>18</ITBIS1>
      <TotalITBIS>1800.00</TotalITBIS>
      <TotalITBIS1>1800.00</TotalITBIS1>
      <MontoTotal>11800.00</MontoTotal>
    </Totales>
  </Encabezado>
  <DetallesItems>
    <Item>
      <NumeroLinea>1</NumeroLinea>
      <NombreItem>Paquete Punta Cana 4 noches — hotel + traslados</NombreItem>
      <MontoItem>10000.00</MontoItem>
    </Item>
  </DetallesItems>
  <!-- Fecha y Hora de firma + Firma Digital (ver §4) -->
</ECF>
```

La correspondencia JSON↔XML de este ejemplo (nombres `Encabezado`, `IdDoc`, `Emisor`, `Comprador`, `Totales`, `DetallesItems`, `Item`, `MontoTotal`, `ITBIS1`, etc.) procede de documentación de un proveedor que reproduce el esquema DGII **[SECUNDARIA]**: https://docs.ecf.mseller.app/docs/integration/documents y https://docs.ecf.mseller.app/llms-full.txt (consultadas 30-nov-2026). **El XSD oficial de la DGII es la única referencia vinculante; si hay discrepancia entre ese XSD y cualquier ejemplo de tercero, manda el XSD.**

### 3.6 Caso especial: Factura de Consumo Electrónica menor a DOP 250,000 (E32 / RFCE)

Las E32 menores a **DOP 250,000** **no se envían íntegras a la DGII**: el emisor guarda la factura completa en su base de datos y remite a la DGII un **resumen (RFCE)** en el formato XML establecido. La factura entregada al receptor debe cumplir igualmente el Formato e-CF, y el emisor debe disponer de un mecanismo electrónico para que el cliente la consulte. El emisor debe almacenar y conservar la factura en forma electrónica por **10 años** (art. 50, literal h, Código Tributario). La respuesta de la DGII al RFCE puede ser Aceptado, Rechazado o Aceptado Condicional (ver §5). **[OFICIAL DGII]** — Informe Técnico §9 y Formato RFCE v1.0.

**Implicación para Yerusa Traveler's:** la mayoría de las ventas minoristas a consumidores finales (E32 por debajo de 250,000 DOP) irán por RFCE, no por envío íntegro. El CRM debe implementar **dos rutas de envío distintas** para E32 según el monto, y no debe tratar un E32 < 250,000 como «no enviado».

---

## 4. Firma digital con certificado

### 4.1 Qué certificado exige la DGII

> «Para la emisión de e-CF en la República Dominicana, todos los emisores electrónicos deberán disponer de un certificado digital para procesos tributarios, acreditado por una prestadora de servicios de confianza, emitido digitalmente, el cual será utilizado para validar la identidad del signatario que opera en nombre del contribuyente, delegar la firma, la autenticación de los servicios web y la firma digital de archivo XML, el cual deberá cumplir con los requisitos establecidos por el INDOTEL y las normativas relacionadas.» **[OFICIAL DGII]** — Informe Técnico e-CF v1.0, §3.

Puntos clave:

- **Tipo:** certificado digital **para procedimiento tributario** (también llamado «para procesos tributarios» / «para uso tributario»). **Una firma digital común no sirve**: la DGII lo ha respondido así en su comunidad de ayuda **[SECUNDARIA]**.
- **Titular:** siempre una **persona física** — el contribuyente o su representante autorizado. Aunque las facturas las emita la empresa (Yerusa Traveler's), el certificado lo obtiene la persona que las firmará. No va a nombre del contador, salvo que el contador sea el representante autorizado registrado. Esa persona **tiene que figurar en el RNC** del contribuyente, como Usuario Administrador e-CF (se registra en la OFV: Solicitudes → Actualización al RNC). Si los roles se reparten (administrador, firmante, aprobador comercial), cada persona necesita su propio certificado **[SECUNDARIA]**.
- **Emisor:** una **prestadora de servicios de confianza / entidad de certificación autorizada por el INDOTEL** (Instituto Dominicano de las Telecomunicaciones), conforme a la Ley 126-02 de Comercio Electrónico, Documentos y Firmas Digitales y la normativa INDOTEL. La DGII define el certificado como «un documento digital emitido y firmado digitalmente por una entidad de certificación, que identifica inequívocamente a un suscriptor durante el período de vigencia del certificado» **[OFICIAL DGII]**.
- **Entidades nombradas por la DGII:** en sus preguntas frecuentes la DGII nombra entre las entidades autorizadas a **Viafirma** y **Digifirma** **[SECUNDARIA]**. El INDOTEL publica ocho entidades de certificación autorizadas en su lista oficial **[SECUNDARIA]**. **Antes de contratar con otra entidad de la lista, preguntar si su certificado sirve para facturación electrónica.**
- **Vigencia y costo [SECUNDARIA — no verificado en fuente oficial DGII en esta investigación]:** dura **un año**; cuesta entre **RD$2,360.00** (Viafirma) y **USD$29.95** (Digifirma) al año, según el emisor. Fuente: https://blog.alegra.com/republica-dominicana/certificado-digital-facturacion/ y https://transaduanas.com/certificado-digital-factura-electronica/ (consultadas 30-nov-2026).
- **Certificado gratuito de la DGII [SECUNDARIA]:** la DGII ofrece un certificado sin costo por un año, de **uso exclusivo en el Facturador Gratuito**. Al vencer, se renueva por cuenta del contribuyente. No sirve para firmar con software propio.

Fuentes: https://transaduanas.com/certificado-digital-factura-electronica/; https://blog.alegra.com/republica-dominicana/certificado-digital-facturacion/ (consultadas 30-nov-2026) **[SECUNDARIA]**.

### 4.2 Cómo se firma el XML

1. El sistema genera el XML del e-CF según el esquema DGII para el tipo correspondiente.
2. El XML se firma digitalmente con el certificado del firmante (archivo `.p12` + clave privada). La firma cubre **toda la información anterior** del documento y garantiza su integridad **[OFICIAL DGII]**.
3. El XML firmado incluye la **fecha y hora de la firma digital** como sección obligatoria **[OFICIAL DGII]**.
4. La DGII proporciona una **App Firma Digital** (aplicación de escritorio, Windows, .NET Framework 3.5+) para firmar XML en el proceso de certificación: se descarga del portal DGII (Facturación → Comprobantes Fiscales Electrónicos e-CF → Herramientas recomendadas → Descargar), se carga el XML, se carga el certificado, se introduce la clave privada y se descarga el XML firmado **[OFICIAL DGII]** — https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Documentacin%20sobre%20eCF/Instructivos%20sobre%20Facturaci%C3%B3n%20Electr%C3%B3nica/Instructivo%20App%20Firma%20Digital.pdf — «Instructivo App Firma Digital», versión 1.0, enero 2020 (consultado 30-nov-2026).

**Algoritmo de firma: no verificado en fuente oficial consultada.** Documentación de terceros describe la firma como **XMLDSig / XMLDSIG RSA-SHA256** **[SECUNDARIA — no verificado en DGII]**: https://ecf.mseller.app/ (consultada 30-nov-2026). **El constructor no debe asumir RSA-SHA256 ni ningún otro algoritmo sin confirmarlo en la Descripción Técnica de Facturación Electrónica v1.5 (o vigente) de la DGII.** Lo mismo aplica al formato del certificado en producción (`.p12` / PKCS#12 es lo que usan los proveedores, pero la DGII habla genéricamente de «certificado digital» y «clave privada»).

**Responsabilidad:** «El emisor electrónico es responsable absoluto de su firma digital» **[OFICIAL DGII]**.

**Implicación para el CRM:** la clave privada del certificado **nunca** debe guardarse en texto plano, ni en el repositorio, ni en logs. El módulo de firma debe: (a) almacenar el `.p12` cifrado, (b) pedir la contraseña solo en el momento de firmar o guardarla en un almacén de secretos, (c) alertar antes del vencimiento del certificado (un certificado vencido es una de las causas más frecuentes de rechazos), (d) soportar la renovación sin reescribir el módulo.

---

## 5. Servicio web de recepción de la DGII

### 5.1 Modelo de operación (Informe Técnico, §8) **[OFICIAL DGII]**

**Emisor electrónico → Receptor electrónico:**
1. El emisor envía el e-CF a la DGII **al momento de la emisión**.
2. La DGII responde entregando un **TrackId**, que el emisor usa para consultar el estado del documento.
3. Luego el emisor envía el e-CF al receptor electrónico.
4. El receptor debe **acusar recibo** del e-CF al emisor.
5. El receptor podrá dar su conformidad mediante la **Aprobación o Rechazo Comercial**.
6. Si el receptor envía la Aprobación/Rechazo Comercial al emisor, notificará su respuesta a la DGII.

**Emisor electrónico → Receptor no electrónico:** pasos 1–2 iguales; luego el emisor entrega una **Representación Impresa (RI)** al receptor, que debe consultar la validez en la web de la DGII y reportar la compra en el **Formato 606** (Norma General 07-18).

### 5.2 Servicios web (Informe Técnico, §4) **[OFICIAL DGII]**

La comunicación de los archivos XML se realiza mediante **Web Service REST**. Los servicios que dispone la DGII son:

| Núm. | Servicio | Función oficial |
|---|---|---|
| 4.1 | **Autenticación** | Valida la identidad del contribuyente mediante un certificado digital sobre un archivo base y, una vez validado, le entrega un **token** para el consumo de los restantes servicios. |
| 4.2 | **Recepción e-CF** | El emisor envía el XML del e-CF a la DGII; la DGII lo recibe y devuelve un **TrackId** para consultar posteriormente el estado. |
| 4.3 | **Recepción RFCE** | Recibe el resumen de una Factura de Consumo Electrónica **menor a DOP 250,000**, factura que no se envía íntegra a la DGII pero debe conservarse en su totalidad. |
| 4.4 | **Recepción de Aprobación Comercial** | El receptor electrónico envía a la DGII el XML de Aprobación o Rechazo Comercial firmado, notificando su conformidad con el e-CF recibido. |
| 4.5 | **Consulta de Resultado de e-CF (emisores)** | El emisor consulta el estado de un e-CF usando el TrackId. |
| 4.6 | **Consulta de Estado de e-CF (receptores)** | Responde sobre la validez de un e-CF; el usuario autenticado debe estar delegado para el emisor o el receptor. También consulta e-CF remitidos por RFCE. |
| 4.7 | **Consulta de TrackId e-CF** | Retorna la colección de TrackId de un e-NCF recibido por la DGII y sus estados. Requiere que el usuario esté delegado para el emisor. |
| 4.8 | **Consulta Directorio Facturadores** | Consulta un RNC y retorna, solo en producción, las URL de recepción de e-CF, aprobación comercial y autenticación (opcional) de ese contribuyente autorizado. En pre-certificación proporciona URL de prueba para simular a otro contribuyente. |
| 4.9 | **Consulta Estatus Servicios** | Estatus y disponibilidad de los servicios de facturación electrónica y ventanas de mantenimiento. |
| 4.10 | **Anulación de e-NCF** | Con el XML de anulación de e-NCF, anula rangos de secuencias no utilizadas o e-CF firmados pero **no enviados** ni al receptor ni a la DGII. |
| 4.11 | **Comunicación Emisor-Receptor** | Solo en pre-certificación. Simula ser emisor y/o receptor ante un contribuyente para probar la operatividad (autenticación, recepción, emisión, acuses, aprobaciones). |

### 5.3 Ambientes

Tres ambientes **[OFICIAL DGII / SECUNDARIA — Descripción Técnica v1.5, citada por GoSocket]**:

| Ambiente | Uso | Retención / notas |
|---|---|---|
| **Pre-certificación** | Pruebas de adecuación e integración del sistema. | Los envíos se almacenan por **30 días**. |
| **Certificación** | Validar capacidades antes de la incorporación productiva. | Es el ambiente del set de pruebas (§1.4). |
| **Producción** | Envíos reales; toda operación tiene valor fiscal. | Solo para emisores certificados y con e-NCF autorizados. |

Los nombres de ambiente que usan los proveedores en sus URL son `TesteCF` (pruebas), `CerteCF` (certificación) y `eCF` (producción) **[SECUNDARIA]**: https://ecf.mseller.app/ (consultada 30-nov-2026). **No verificado si esos son los nombres oficiales de la DGII o nombres propios del proveedor.**

### 5.4 Acuse de recibo y estados

**La validación es asíncrona** **[SECUNDARIA — coherente con el Informe Técnico oficial]**: la respuesta inmediata al envío **no es la aprobación final**, sino un acuse de recibo con el **TrackId**. La aprobación o rechazo real llega después y se consulta por el servicio de Consulta de Resultado (TrackId). El TrackId debe persistirse junto con el e-CF; la consulta es idempotente y puede repetirse.

Estados que devuelve la DGII al validar un e-CF **[OFICIAL DGII]** (Informe Técnico §8, nota 11, y §5.1):

| Estado | Significado | ¿Vale para fines fiscales? |
|---|---|---|
| **Aceptado** | Cumple el formato; el e-CF recibido es válido para fines tributarios. | Sí |
| **Aceptado condicional** | Es válido, pero la DGII advierte una irregularidad que no amerita rechazo y debe corregirse en emisiones futuras. | Sí, con observación |
| **Rechazado** | No cumple el formato; no es válido para fines tributarios. | No |
| **En proceso** | La DGII todavía lo está validando; hay que consultar de nuevo. | Aún no se sabe |

Códigos numéricos de estado en el servicio web de consulta **[SECUNDARIA — no verificado en fuente oficial en esta investigación]**: `0` no encontrado, `1` aceptado, `2` rechazado, `3` en proceso, `4` aceptado condicional. Fuente: https://gestiondo.com.do/finanzas-legalidad/e-cf-rechazado-enterarte-el-mismo-dia/ (consultada 30-nov-2026). **No programar contra estos códigos sin confirmarlos en la Descripción Técnica.**

Reglas operativas derivadas de las fuentes:

- **Un e-CF rechazado no tiene validez** y debe corregirse emitiendo un **nuevo e-CF** (nueva secuencia). Según una fuente secundaria, la DGII no permite reutilizar el CUDE / código de seguridad de un documento rechazado **[SECUNDARIA — el término «CUDE» no aparece en el Informe Técnico oficial consultado; no verificado]**.
- Si el receptor rechaza comercialmente un e-CF, el emisor debe **anular la factura enviando una nota de crédito** a la DGII y al receptor, indicando el motivo. Si el receptor lo aprueba pero la DGII lo rechaza, el e-CF no es válido (ni la aprobación comercial) y el emisor debe hacer un nuevo e-CF y sustituir el entregado **[OFICIAL DGII]**.
- Las E32 < DOP 250,000 enviadas por RFCE **no generan TrackId** (se procesan al instante por resumen) **[SECUNDARIA]**; el CRM no debe marcarlas como «sin acuse = error».
- El **código de seguridad** es una cadena de 6 caracteres derivada de la firma digital (los primeros 6 dígitos del hash de la firma, que también se escriben debajo del QR en la Representación Impresa) **[OFICIAL DGII para la definición «primeros seis dígitos del hash de firma»; SECUNDARIA para el nombre del campo `CodigoSeguridad`]**.
- Consulta pública web de un e-CF (sin autenticación): RNC del emisor + RNC del receptor + e-NCF + código de seguridad (si aplica). Respuestas: «NCF no es correcto o no corresponde a este RNC», «e-CF no encontrado» (secuencia autorizada pero sin e-CF asociado) o «NCF válido» con estado Aceptado/Rechazado **[OFICIAL DGII]**.

Fuentes de esta sección: Informe Técnico e-CF v1.0, §§4, 5 y 8 **[OFICIAL DGII]**; https://www.apiparafacturar.com/posts/rd-validacion-asincrona-dgii-flujo; https://zentofacturacion.com/ayuda-fiscal/estados-del-e-cf-que-significan-y-que-hacer-en-zento; https://gestiondo.com.do/finanzas-legalidad/e-cf-rechazado-enterarte-el-mismo-dia/ (consultadas 30-nov-2026) **[SECUNDARIA]**.

### 5.5 Endpoints: lo que está verificado y lo que NO está verificado

**Dominio base verificado en fuentes secundarias que citan a la DGII:** `ecf.dgii.gov.do` (escrito también como `eCF.dgii.gov.do`; la capitalización varía entre fuentes) — aparece en la URL de consulta de timbre `https://ecf.dgii.gov.do/testecf/ConsultaTimbre?…` **[SECUNDARIA]** y en la nota de GoSocket sobre la Descripción Técnica v1.5: `https://eCF.dgii.gov.do/{ambiente}/consultaresultado/api/consultas/estado` **[SECUNDARIA]**.

**⚠️ NO VERIFICADO — no se incluye ninguna lista completa de endpoints en este informe porque no se pudo verificar en una fuente oficial accesible en texto durante esta investigación.** La DGII publica las URL exactas, los métodos, los parámetros de entrada/salida y los ejemplos en el documento **«Descripción Técnica de Facturación Electrónica» (v1.5, mayo 2023, o versión vigente posterior)**, que es un PDF en el portal de documentación de la DGII. La copia de ese documento encontrada en búsqueda es una copia en Scribd, no el original de la DGII, y por eso no se reproduce aquí como fuente oficial:

- https://es.scribd.com/document/630673956/Descripcion-tecnica-de-facturacion-electronica — copia no oficial de la Descripción Técnica **[SECUNDARIA — NO USAR COMO REFERENCIA VINCULANTE]**.
- Resumen de los cambios de la v1.5: https://gosocket.net/centro-de-recursos/la-dgii-de-republica-dominicana-actualiza-el-documento-descripcion-tecnica-de-factura-electronica-v1-50-mayo-2023-alcance/ (consultada 30-nov-2026) **[SECUNDARIA]**.

**Acción obligatoria antes de programar el envío:** descargar la Descripción Técnica vigente desde el portal de documentación e-CF de la DGII (https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Paginas/documentacionSobreE-CF.aspx — URL citada dentro del propio Informe Técnico **[OFICIAL DGII]**) y extraer de ahí, y solo de ahí, las URL base por ambiente, las rutas de cada servicio (§5.2), el formato del token de autenticación y los esquemas de respuesta. **Cualquier endpoint que aparezca en el código del CRM sin esa verificación debe marcarse como no verificado.**

---

## 6. Secuencias de NCF / e-NCF

### 6.1 Qué es una secuencia

Cada comprobante lleva un número único (NCF o e-NCF) que forma parte de un **rango autorizado por la DGII para ese negocio y para un tipo de comprobante concreto**. Cada rango tiene número inicial, número final y fecha de vencimiento. Usar un número fuera del rango, repetirlo o emitirlo después del vencimiento genera comprobantes inválidos. **Cada tipo tiene su propia secuencia:** E31, E32, E34, etc. llevan rangos separados. Si Yerusa Traveler's solo pidió E32 y un cliente empresa pide factura con RNC, no podrá hacerle la E31 hasta tener esa secuencia **[SECUNDARIA]**.

### 6.2 Cómo se solicitan / autorizan (OFV) **[OFICIAL DGII]**

Fuente: https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscales/Paginas/secuenciaNCF.aspx — «Asignación de Secuencia de NCF / e-NCF», DGII (consultada 30-nov-2026).

**Por la Oficina Virtual (OFV):**
1. Ingresar con usuario y clave a la OFV.
2. En el menú Solicitudes, seleccionar «Comprobantes Fiscales».
3. Completar el formulario en pantalla y presionar «Agregar». (Para e-NCF: en «Para uso con» elegir **Electrónica**, escoger el tipo —31-E, 32-E, 34-E…—, indicar la cantidad y agregar; repetir por cada tipo **[SECUNDARIA]**.)
4. Presionar «Enviar Solicitud».
5. Ver en pantalla el mensaje de que la solicitud está siendo validada y el número de solicitud para seguimiento.

**Tiempo de respuesta OFV: 24 horas** **[OFICIAL DGII]**.

**Vía presencial:**
- Depositar en el Centro de Asistencia Presencial de la sede central o en el área de Información de la Administración Local: (1) Formulario **FI-GDF-015** (Solicitud de Asignación de Números de Comprobantes Fiscales), llenado y firmado (personas jurídicas: firmado y sellado); (2) poder / carta de autorización timbrada, firmada y sellada, si actúa un apoderado o representante; (3) copia de la cédula de identidad y electoral (ambos lados) del apoderado/representante.
- **Tiempo de respuesta presencial: 10 días laborables** **[OFICIAL DGII]**.

**Condición para pedir nuevas secuencias:** el contribuyente podrá solicitar nuevas secuencias **siempre y cuando haya reportado previamente** los NCF/e-NCF del mismo tipo que está solicitando, en los formatos de envío de información dispuestos por la DGII. **No necesita esperar a agotar la totalidad de la secuencia** para solicitar nuevas **[OFICIAL DGII]**. (Nota práctica de la comunidad de ayuda DGII: en la práctica la OFV puede exigir reportar los comprobantes consumidos antes de permitir una nueva solicitud del mismo tipo **[SECUNDARIA]** — prever ese flujo en el CRM: el reporte de NCF consumidos debe estar al día antes de pedir más.)

**La DGII no siempre aprueba toda la cantidad pedida** **[SECUNDARIA]**: hay casos de pedir 500 y que aprueben 100. El CRM debe leer el rango realmente aprobado (desde–hasta) y la cantidad aprobada de la respuesta de la DGII, nunca asumir la cantidad solicitada.

### 6.3 Vigencia y vencimiento **[OFICIAL DGII]**

- Las secuencias se podrán utilizar dentro de un período de **hasta dos (2) años calendarios**, es decir, **hasta el 31 de diciembre del año siguiente** al que fueron autorizadas.
- **Excepción:** este requisito **no aplica** para las Facturas de Consumo, las Notas de Crédito y el Comprobante de Registro Único de Ingreso (es decir, **B02/E32, B04/E34 y B12 no vencen** por esta regla; las demás sí).
- La fecha de vencimiento de una secuencia ya asignada **no varía** cuando se solicitan más NCF: cada autorización tiene su propio vencimiento.
- Ejemplo de la comunidad de ayuda DGII: si se solicita el 30-dic-2018, el vencimiento es el 31-dic-2019; si se solicita el 1-ene-2019, el vencimiento es el 31-dic-2020 **[SECUNDARIA — foro oficial de ayuda DGII]**.

### 6.4 Qué pasa al agotarlas

- **Al agotar un rango, no se puede emitir más de ese tipo hasta pedir otro.** El CRM debe bloquear la emisión de ese tipo (con mensaje claro al usuario) y no debe «inventar» números fuera del rango ni reutilizar números.
- **Alertas:** el CRM debe avisar con antelación cuando un rango se está agotando (p. ej. < 10% restante o < 20 números) o está por vencer, para solicitar uno nuevo antes de quedarse sin comprobantes. Esta es una funcionalidad de producto, no un requisito DGII, pero es crítica en operación: quedarse sin E32 un sábado en temporada alta deja a Yerusa Traveler's sin poder facturar.
- **Secuencias no utilizadas:** se pueden anular rangos no usados (o e-CF firmados pero no enviados) mediante el servicio web de Anulación de e-NCF con el XML ANECF (ver §5.2, servicio 4.10) **[OFICIAL DGII]**.
- **Secuencia rechazada:** si un e-CF es rechazado por la DGII, la secuencia se consume o se puede reutilizar según el resultado de la consulta (el servicio de consulta de resultado incorpora los campos `encf` y `secuenciaUtilizada`; la respuesta para reutilizar es: `True` = no puede reutilizarse la secuencia, `False` = puede reutilizarse) **[SECUNDARIA — GoSocket, resumen de la Descripción Técnica v1.5]**. **No verificado en fuente oficial en esta investigación: confirmar en la Descripción Técnica vigente antes de programar la reutilización.**

---

## 7. Validación de RNC

### 7.1 Formato

- **RNC de persona jurídica o extranjero sin cédula: 9 dígitos.**
- **RNC de persona física dominicana: su número de cédula de identidad y electoral, 11 dígitos** (Norma General 04-2021, art. 3: «En el caso de las personas físicas este código podrá ser igual a la numeración de su cédula de identidad y electoral»).
- La DGII describe el RNC de 9 dígitos en tres tramos: el primer dígito identifica el tipo de contribuyente; los siete siguientes son la secuencia que genera el sistema; el último es un **dígito verificador**.
- Primer dígito (tipo): `1` persona jurídica lucrativa; `4` persona jurídica no lucrativa; `5` persona física extranjera **[SECUNDARIA]**.

Fuentes: https://siemprealdia.co/republica-dominicana/impuestos/que-es-rnc/; https://coverit.ai/blog/consulta-rnc-dgii (consultadas 30-nov-2026) **[SECUNDARIA]**. Norma vigente: **Norma General 04-2021** (7-jun-2021), modificada por la **Norma General 04-2023** (que redujo de 24 a 18 meses el plazo de incumplimiento que lleva un RNC a estado suspendido) **[SECUNDARIA]**.

### 7.2 Dígito verificador — algoritmo

**⚠️ Advertencia de origen:** el algoritmo siguiente **no está publicado por la DGII en las páginas oficiales consultadas** (la DGII no explica el dígito verificador en su consulta pública). Procede de la librería `python-stdnum` (la que usa Odoo) y de la verificación de dos fuentes independientes contra el padrón completo de la DGII. Se incluye porque es el estándar de facto que usan los sistemas dominicanos, pero debe marcarse como **[SECUNDARIA — algoritmo no publicado por la DGII]** y validarse contra el padrón antes de usarlo como rechazo duro (ver §7.3).

**RNC de 9 dígitos — módulo 11, pesos `7, 9, 8, 6, 5, 4, 3, 2`:**

```
pesos = [7, 9, 8, 6, 5, 4, 3, 2]
resto = suma(dígito[i] × pesos[i] para i=0..7) mod 11
si resto == 0 → dígito verificador = 2
si resto == 1 → dígito verificador = 1
en otro caso  → dígito verificador = 11 − resto
el RNC es válido si el dígito verificador calculado == 9.º dígito
```

Ejemplo verificado (RNC de la propia DGII, `401-50625-4`): 4×7 + 0×9 + 1×8 + 5×6 + 0×5 + 6×4 + 2×3 + 5×2 = 106; 106 mod 11 = 7 (resto 7); 11 − 7 = 4, que es el último dígito. ✓

**Cédula de 11 dígitos — algoritmo de Luhn:** multiplicar los 10 primeros dígitos alternando por 1 y por 2, empezando por 1; si un producto pasa de 9, sumar sus dos cifras; el verificador es lo que le falta al total para llegar a la decena siguiente.

Fuentes: https://dev.to/bakteriachan/como-validar-un-rnc-ruc-o-cuit-antes-de-emitir-una-factura-electronica-4oao; https://coverit.ai/blog/consulta-rnc-dgii (consultadas 30-nov-2026) **[SECUNDARIA]**.

### 7.3 Límites del dígito verificador (importante para el CRM)

- El dígito verificador **solo dice que el número está bien formado, no que exista ni que esté activo**. Eso solo lo sabe la consulta al padrón.
- Verificado contra el padrón completo: el algoritmo coincide en el **99,99%** de los casos, pero hay unos pocos RNC reales (5 de ~504,000) y cédulas reales (32 de ~292,000) cuyo dígito no sigue la regla. **Recomendación: usar el dígito verificador para advertir al usuario («RNC posiblemente mal digitado»), no para bloquear la emisión de forma absoluta**, salvo que la DGII lo rechace después. Atrapa ~96,8% de los errores de un solo dígito.
- **Validación en dos capas (recomendada):**
  1. **Local, instantánea:** formato (9 u 11 dígitos, solo números, sin guiones — la consulta web de la DGII ha devuelto «no inscrito» cuando el mismo RNC se escribe con guiones) + dígito verificador.
  2. **Contra el padrón:** consulta en la DGII (ver §7.4) para confirmar existencia, razón social y estado.

### 7.4 Consulta oficial y estados del RNC

**Consulta pública DGII:** `dgii.gov.do` → Herramientas → Consultas → **RNC Contribuyentes**. Se escribe el RNC (9 dígitos) o la cédula (11), solo números, y se pulsa Buscar. Devuelve nombre/razón social, estado, régimen de pagos y si figura como facturador electrónico. Es gratuita y no pide usuario **[SECUNDARIA]**.

**La DGII no tiene una API pública de consulta de RNC** **[SECUNDARIA]**. Publica el **padrón completo como archivo descargable** (TXT y CSV) que se actualiza a diario: el CSV del 14-nov-2026 pesaba ~27 MB comprimido y traía 798,860 registros (505,902 de 9 dígitos y 292,957 de 11) con seis columnas: RNC, razón social, actividad económica, fecha de inicio de operaciones, estado y régimen de pago. El enlace «Descargar Listado de todos los RNC» está en la propia página de consulta **[SECUNDARIA]**.

**Estados posibles del RNC** (según la consulta DGII) **[SECUNDARIA]**:

| Estado | Significado operativo |
|---|---|
| **Activo** | Contribuyente al día; operación normal. |
| **Contribuyente omiso** | No ha sometido declaraciones dentro de los plazos. |
| **Suspendido** | Operaciones bloqueadas por incumplimiento acumulado (18 meses de incumplimiento, Norma 04-2023). |
| **Dado de baja** | RNC cancelado; el contribuyente cerró operaciones. |
| **No registrado** | La DGII no reconoce el número: posible error de captura o fraude. |

**Regla para el CRM:** antes de emitir una E31 a un cliente empresa, verificar que su RNC esté **Activo**. Un E31 a un RNC suspendido / dado de baja / no registrado es una causa típica de «Aceptado condicional» o rechazo. El CRM debe guardar el estado del RNC consultado y su fecha de consulta, y revalidar periódicamente (el padrón cambia a diario; cachear como máximo 24 h).

Fuentes: https://coverit.ai/blog/consulta-rnc-dgii; https://siemprealdia.co/republica-dominicana/impuestos/que-es-rnc/; https://siemprealdia.co/republica-dominicana/herramientas/verificador-de-rnc-dgii/; https://dev.to/bakteriachan/como-validar-un-rnc-ruc-o-cuit-antes-de-emitir-una-factura-electronica-4oao (consultadas 30-nov-2026) **[SECUNDARIA]**.

---

## 8. ITBIS

### 8.1 Qué es y tasa vigente

El ITBIS (Impuesto sobre Transferencia de Bienes Industrializados y Servicios) es un impuesto general al consumo, tipo valor agregado (IVA en otros países), que se aplica a la transferencia e importación de bienes industrializados y a la prestación de servicios **[OFICIAL DGII]**.

**Tasa general vigente: 18%**, aplicable a las transferencias de bienes gravadas y/o prestación de servicios **a partir de 2016**, en cumplimiento de los párrafos I y II del art. 23 de la Ley 253-12 **[OFICIAL DGII]** — https://dgii.gov.do/cicloContribuyente/obligacionesTributarias/principalesImpuestos/Paginas/Itbis.aspx (consultada 30-nov-2026).

**Tasa reducida: 16%** para los productos del art. 343 del Código Tributario (yogur y mantequilla, café, grasas animales o vegetales comestibles, azúcares, cacao, entre otros — ver la lista del art. 343). **El 16% nunca se aplica a servicios**; solo a esos bienes **[OFICIAL DGII / SECUNDARIA]**.

Declaración y pago: el ITBIS se declara con el formulario **IT-1** y se paga en los primeros **20 días del mes siguiente** al período declarado (ej.: enero antes del 20 de febrero) **[OFICIAL DGII]**.

**Cambio 2026 [SECUNDARIA — verificar con contador antes de programarlo como regla]:** la DGII eliminó la retención del 30% del ITBIS cuando el proveedor es persona jurídica autorizada como emisora electrónica y factura con e-CF (Norma General 02-2026). Entre personas jurídicas emisoras electrónicas, la retención sería 0%. Fuente: https://blog.alegra.com/republica-dominicana/itbis-en-republica-dominicana/ (consultada 30-nov-2026).

### 8.2 Cómo se desglosa en la factura

La factura debe mostrar **por separado**: subtotal (base gravada), ITBIS y total. Fórmula básica:

```
ITBIS = base gravada × 0,18
MontoTotal = base gravada + ITBIS − descuentos + recargos
```

Ejemplo — Yerusa Traveler's (E31, paquete corporativo):

| Concepto | Monto (DOP) |
|---|---|
| Paquete Punta Cana 4 noches — hotel + traslados (base gravada) | 10,000.00 |
| ITBIS 18% | 1,800.00 |
| **Monto total** | **11,800.00** |

En el XML, ese desglose vive en `<Totales>`: `<MontoGravadoTotal>`, `<MontoGravadoI1>`, `<ITBIS1>18</ITBIS1>`, `<TotalITBIS>`, `<MontoTotal>` (ver §3.3). Si hay líneas exentas y líneas gravadas en la misma factura, el XML separa `<MontoExento>` de `<MontoGravadoTotal>`; el CRM debe calcular el ITBIS **por línea** según la tasa de cada ítem y luego totalizar, no aplicar el 18% al total a ciegas.

**Servicios de viaje y el ITBIS — nota de diseño:** los servicios turísticos prestados en República Dominicana (alojamiento, traslados, excursiones locales) son en general servicios gravados al 18%, salvo que encajen en una exención específica (ver §8.3) o en un régimen especial (E44). El CRM debe permitir marcar cada producto/servicio con su tratamiento (gravado 18% / gravado 16% / exento) en el catálogo, no hardcodear el 18% para todo. La determinación del tratamiento de cada servicio concreto (p. ej. boleto aéreo internacional, servicios prestados fuera del país) **debe confirmarla el contador del cliente**; este informe no sustituye esa asesoría.

### 8.3 Exenciones comunes

**Bienes exentos** (art. 343, Código Tributario; lista DGII) **[OFICIAL DGII]** — https://dgii.gov.do/cicloContribuyente/obligacionesTributarias/principalesImpuestos/Paginas/Itbis.aspx (consultada 30-nov-2026):

Animales vivos; carnes frescas, refrigeradas y congeladas; pescado de consumo popular o reproducción; lácteos (excepto yogur y mantequilla); leche y miel; otros productos de origen animal; plantas para siembra; legumbres, hortalizas y tubérculos sin procesar de consumo masivo; frutas sin procesar de consumo masivo; café sin tostar, sin descafeinar, cáscara y cascarilla de café; cereales, harinas y granos trabajados; productos de molinería; semillas oleaginosas y otras semillas; embutidos; cacao en grano (entero o partido, crudo o tostado); cáscara, películas y demás residuos de cacao. La Guía del Contribuyente núm. 7 organiza 28 bienes exentos (16 del agro + 12 de consumo esencial, incluidos alimentos infantiles, pastas y pan, agua natural/mineral, medicamentos, libros y revistas) **[SECUNDARIA]**.

**Servicios exentos** (art. 344) **[OFICIAL DGII]**:

Servicios financieros, incluyendo seguros; servicios de planes de pensiones y jubilaciones; servicios de transporte terrestre de personas y de carga; servicios de electricidad, agua y recogida de basura; servicios de alquiler de viviendas; servicios de salud; servicios educativos y culturales; servicios funerarios; servicios de salones de belleza y peluquerías.

**Aclaraciones oficiales** **[OFICIAL DGII]**:
- Los gimnasios son servicios preventivos de salud y están exentos; los servicios odontológicos también.
- **No se considera vivienda** (y por tanto está gravado) el alquiler de fincas, terrenos, industrias, barcos, aviones, villas, apartamentos turísticos, locales o estructuras para uso distinto de vivienda (locales comerciales, naves industriales, hoteles, aparta-hoteles, moteles, oficinas, consultorios, colegios, etc.).
- Los espectáculos artísticos (clásicos o populares) y las presentaciones de artistas, músicos, obras teatrales, ballets y títeres están exentos (Decreto 274-01, art. 2).

**Relevancia para una agencia de viajes:** el transporte terrestre de personas está exento — un traslado en autobús contratado como servicio independiente podría ser exento, mientras que el mismo traslado como parte de un paquete gravado sigue el tratamiento del paquete. **No programar una regla automática «traslado = exento»: el tratamiento depende de cómo se facture (servicio independiente vs. componente del paquete) y debe definirlo el contador.** El CRM debe soportar ambas marcaciones por línea.

Fuente complementaria: https://dgii.gov.do/publicacionesOficiales/bibliotecaVirtual/contribuyentes/itbis/Documents/4-Revista%20(ITBIS)%20Universitarios.pdf — Revista ITBIS, DGII (consultada 30-nov-2026) **[OFICIAL DGII]**.

---

## 9. Notas de crédito (B04 / E34) y anulación

### 9.1 Principio: un e-CF aceptado no se edita ni se borra

> «Las correcciones de un e-CF serán realizadas únicamente mediante el uso de notas de crédito o débito electrónicas, según corresponda.» **[OFICIAL DGII]** — Informe Técnico e-CF v1.0, §10.

> «En el sistema de e-CF, no puedes editar ni eliminar una factura electrónica ya aceptada. La corrección siempre se hace mediante un documento separado.» **[SECUNDARIA]**.

### 9.2 Nota de crédito electrónica (E34 / B04)

**Definición oficial** **[OFICIAL DGII]** (Informe Técnico §6.1): comprobantes que emiten los vendedores/prestadores por modificaciones posteriores en las condiciones de venta pactadas: **anular operaciones, efectuar devoluciones, conceder descuentos y bonificaciones, subsanar errores o casos similares**. Solo pueden emitirse **al mismo adquiriente o usuario** para modificar comprobantes emitidos con anterioridad.

**Cuándo se usa (ejemplos Yerusa Traveler's):**
- **Anulación total:** el pasajero cancela la reserva y corresponde devolver el total.
- **Devolución parcial:** el pasajero cambia a un hotel de menor categoría y se le devuelve la diferencia.
- **Descuento posterior:** descuento por pronto pago concedido después de facturar.
- **Corrección de error:** un B02 que debía ser B01 (o una E32 que debía ser E31): se emite nota de crédito por el total y una factura nueva del tipo correcto.

**Reglas:**
- La nota **siempre referencia el comprobante que modifica** (`<NCFModificado>` / Información de Referencia, §F). Una nota sin factura de referencia no tiene sentido fiscal. La Norma General 06-2018 exige que la nota indique el NCF afectado **[SECUNDARIA]**.
- **La suma de las notas de crédito no puede superar el total del comprobante afectado** **[SECUNDARIA]**.
- **Los importes en el XML van en positivo**; el signo negativo solo aparece en la Representación Impresa **[SECUNDARIA]**.
- **Una nota serie B no puede modificar un comprobante serie E.** La nota electrónica E34 **sí** puede modificar un comprobante serie B o A (por eso `<NCFModificado>` admite 11, 13 o 19 caracteres) **[OFICIAL DGII]**.
- **Códigos de modificación de la E34** **[SECUNDARIA — la DGII los detalla en sus preguntas frecuentes, apartados 1.7.3 y 1.7.4; no se pudo verificar el texto oficial completo en esta investigación]**:
  - **Código 1 — Anula el comprobante modificado** (anulación total). Verificado en varias fuentes secundarias.
  - **Código 2 — Corrige texto** (corrección de información textual sin cambiar importes). Verificado en fuentes secundarias.
  - **Código 3 — no verificado en esta investigación.** Una fuente secundaria indica que para E34 se enumeran los códigos 1, 2 y 3 y para E33 el código 3, pero el texto extraído se cortaba antes de definir el código 3. **No asumir su significado: consultar la FAQ DGII 1.7.3/1.7.4 antes de programar el selector de motivos.**
- Para la nota de débito (E33), la DGII indica el código 3 **[SECUNDARIA — mismo caveat]**.

### 9.3 La regla de los 30 días y el ITBIS

> «Si la nota de crédito electrónica es emitida con posterioridad a los treinta (30) días, contados a partir del nacimiento de la obligación tributaria, las devoluciones de bienes gravados con el ITBIS podrán conllevar únicamente la restitución del precio pagado, sin incluir la devolución del ITBIS, tal como lo establecen los Arts. 8 y 28 del Reglamento 293-11.» **[OFICIAL DGII]** — Informe Técnico e-CF v1.0, §10.

En la práctica **[SECUNDARIA]**:
- **Dentro de los 30 días calendario desde la emisión del comprobante afectado:** la nota rebaja el ITBIS; el cliente recibe precio + ITBIS de la parte anulada.
- **Después de los 30 días:** la nota ya no anula el ITBIS. El vendedor sigue obligado a declararlo y pagarlo; lo que restituye al cliente es el precio **sin** el impuesto.
- Base legal citada por la DGII en consultas técnicas: art. 338 del Código Tributario y arts. 8 y 28 del Reglamento 293-11 **[SECUNDARIA]**.

**Ejemplo — Yerusa Traveler's:** un pasajero compra un paquete de DOP 11,800 (10,000 + 1,800 ITBIS) el 1 de noviembre y cancela el 20 de noviembre (dentro de 30 días): la E34 anula los 11,800 completos. Si cancela el 10 de diciembre (más de 30 días): la E34 devuelve solo los 10,000 del precio; los 1,800 de ITBIS ya se declararon y no se recuperan. **El CRM debe calcular la fecha límite de 30 días desde la fecha de emisión de la factura original y advertir al usuario antes de emitir la nota.**

### 9.4 Anulación sin nota de crédito: el servicio web de anulación

Hay **dos** mecanismos de anulación y no son intercambiables **[OFICIAL DGII]**:

| Mecanismo | Cuándo aplica |
|---|---|
| **Servicio web de Anulación de e-NCF (XML ANECF)** | Solo cuando el e-CF ha sido **emitido y firmado pero aún NO enviado a la DGII** (ni al receptor). También anula secuencias no utilizadas y documentos electrónicos aún no firmados, para anular secuencias no usadas. |
| **Nota de crédito electrónica (E34)** | Cuando el e-CF **ya fue enviado a la DGII** (y/o aceptado). Es el único camino en ese caso. |

Confirmación de la comunidad de ayuda DGII **[OFICIAL DGII — ayuda.dgii.gov.do]**:

> «El servicio web de anulación solo podrá ser utilizado en los casos en que el e-CF haya sido emitido y firmado, pero aún no se haya enviado a la DGII. Una vez enviado a DGII, deberá anularse mediante la emisión de una nota de crédito electrónica (E34).»

> «Para corregir o anular un comprobante electrónico (e-CF) debe emitir una nota de crédito o débito electrónica, según aplique, o utilizar el servicio web de anulación, según corresponda.»

**Si el receptor rechaza comercialmente un e-CF:** el emisor debe anular la factura enviando una nota de crédito a la DGII y al receptor, indicando el motivo **[OFICIAL DGII]**.

**Reporte en papel (serie B):** la nota de crédito B04 se reporta en el **Formato 607** del mes en que se emitió, con su propio NCF y en la columna de NCF modificado el de la factura original; el cliente la reporta en su 606 **[SECUNDARIA]**. **Si el emisor es electrónico, la DGII ya tiene el e-CF y no pide el 607 ni el 608** **[SECUNDARIA — verificar con contador: la exención de 606/607/608 para emisores electrónicos es una afirmación de terceros]**.

### 9.5 Plazos — resumen

| Acción | Plazo |
|---|---|
| Nota de crédito con devolución de ITBIS | **30 días calendario** desde el nacimiento de la obligación tributaria (emisión de la factura). Después, solo precio sin ITBIS. |
| Anulación por servicio web (sin nota) | Solo **antes** de enviar el e-CF a la DGII. Sin plazo en días: es un estado del documento, no una fecha. |
| Conservación de e-CF y notas | **10 años** en forma electrónica (art. 50, literal h, Código Tributario). |

Fuentes: Informe Técnico e-CF v1.0, §§6.1 y 10 **[OFICIAL DGII]**; https://ayuda.dgii.gov.do/conversations/discusiones/correccin-de-nota-de-crdito-electrnica-emitida-por-error-factura-noviembre-2024-nota-de-crdito-mayo-2025/6822515d9521463b7ecc3ff7 (respuesta oficial DGII) **[OFICIAL DGII]**; https://siemprealdia.co/republica-dominicana/impuestos/nota-de-credito-electronica-ante-la-dgii/; https://paquetes.do/guias/nota-de-credito-b04; https://facturasuite.com.do/blog/nota-credito-debito-ecf-como-corregir-facturas-2026-04-24 (consultadas 30-nov-2026) **[SECUNDARIA]**.

---

## 10. Factura física / Representación Impresa (RI)

### 10.1 Dos cosas distintas: comprobante en papel (serie B) y Representación Impresa de un e-CF

- **Comprobante en papel (serie B):** el documento físico tradicional con NCF serie B, impreso por imprenta autorizada o por sistema, que se reporta en el 607.
- **Representación Impresa (RI) del e-CF:** «la versión impresa en papel del formato XML de un e-CF, que será entregada tanto a receptores no electrónicos para que puedan reportar sus transacciones de compras ante la DGII, sustentar crédito fiscal y conservar dichos documentos según lo establece la legislación vigente, como a quienes lo requieran por vender bienes que incluyen transportación. Debe contener todos los campos establecidos como obligatorios por el Decreto 254-06, según las especificaciones de la Norma General 06-2018.» **[OFICIAL DGII]** — Informe Técnico e-CF v1.0, Definiciones.
- **La RI se genera del XML firmado** y se convierte en PDF. **El PDF/papel no es la factura: el XML firmado es la factura.** La RI es solo su representación.

### 10.2 Requisitos mínimos de una factura con comprobante fiscal (serie B)

Según la Norma General 06-2018 **[SECUNDARIA — la norma en sí no se leyó en texto completo en esta investigación; la lista siguiente es la consolidada por guías que la citan]**:

1. **NCF** visible en el documento, en formato numérico y en código de barras o QR.
2. **RNC del emisor**.
3. **RNC del cliente** (si aplica; para consumidor final puede omitirse; obligatorio en B01/E31).
4. **Nombre o razón social del emisor**.
5. **Nombre del cliente**, si es persona jurídica.
6. **Fecha de emisión** (día, mes y año).
7. **Descripción de los bienes o servicios**, con precios unitarios.
8. **Monto total sin impuestos + ITBIS (18%) u otros impuestos desglosados** (subtotal, ITBIS y total por separado).
9. **Fecha de vencimiento** si aplica.
10. **Condiciones de pago** (contado, crédito, plazos).

Fuentes: https://holabill.com/blog/posts/factura-comprobante-fiscal-rd; https://paquetes.do/guias/como-emitir-facturas-con-ncf; https://gestiondo.com.do/finanzas-legalidad/como-debe-ser-una-factura-o-ticket-bien-hecha-rd/ (consultadas 30-nov-2026) **[SECUNDARIA]**.

**Requisitos previos para emitir con NCF** **[SECUNDARIA]**: RNC activo con actividad económica registrada; estar al día con declaraciones y formatos; acceso a la OFV; secuencias autorizadas por tipo. A negocios nuevos les suelen aprobar lotes pequeños al principio (p. ej. 10–20 comprobantes de crédito fiscal) y los lotes crecen a medida que se reporta con regularidad.

**Reporte mensual (serie B):** cada mes se envía a la DGII el **Formato 607** con todas las ventas y sus NCF, dentro de los primeros **15 días del mes siguiente** **[SECUNDARIA]**. (Para emisores electrónicos, ver la nota del §9.4 sobre la exención de 607/608.)

### 10.3 Requisitos de la Representación Impresa del e-CF (RI)

El Informe Técnico dedica la sección 18 a la RI: calidad de impresión, orden y distribución de la información, datos adicionales y modelos ilustrativos de Factura de Crédito Fiscal Electrónica **[OFICIAL DGII]**. **El constructor debe leer la sección 18 completa y reproducir sus modelos; este informe resume solo los datos del QR y el código de seguridad, que son los elementos de verificación.**

**Datos que el Informe Técnico pide dentro del QR de la RI** **[SECUNDARIA — ZENTO, citando el Informe Técnico; el texto extraído del Informe Técnico en esta investigación no incluía el listado del QR de forma legible]**:
- RNC del emisor.
- Número del e-CF (e-NCF).
- RNC del comprador.
- Fecha de emisión y monto total.
- Fecha y hora de la firma digital.
- Código de seguridad: los primeros seis dígitos del hash de la firma, que también se escriben debajo del QR.

El código de seguridad está definido en el Informe Técnico como «los primeros seis (6) dígitos del hash de firma, encontrados debajo del código QR en la representación impresa del e-CF» **[OFICIAL DGII]**.

**Función del QR:** sirve para consultar si esa factura existe y es válida en el portal de la DGII. El QR es la llave de consulta, no el contenido de la factura **[SECUNDARIA]**.

**Ejemplo de RI — Yerusa Traveler's (E32, consumidor final):**

> Yerusa Traveler's — RNC DEMO 101000001 (ficticio)
> Factura de Consumo Electrónica — E320000000001 (DEMO)
> Fecha: 30-11-2026 — Pasajero: Juan Pérez (consumidor final)
> 1 × Paquete Punta Cana 4 noches — hotel + traslados — DOP 10,000.00
> Subtotal: DOP 10,000.00 — ITBIS 18%: DOP 1,800.00 — **Total: DOP 11,800.00**
> [QR con RNC emisor, e-NCF, fecha, monto total, fecha/hora de firma y código de seguridad]
> Código de seguridad: XXXXXX (6 caracteres — DEMO)

---

## 11. LO QUE FALTA PARA IR EN VIVO

Esta sección lista lo que el proyecto **no puede simular** y lo que necesita **credenciales y autorizaciones reales del cliente (Yerusa Traveler's)**. Nada de esta lista puede inventarse en el CRM: cada punto bloquea la salida a producción hasta que exista de verdad.

### 11.1 Credenciales y autorizaciones reales del cliente (imprescindibles)

| # | Qué hace falta | Quién lo emite / dónde se obtiene | ¿Se puede simular? |
|---|---|---|---|
| 1 | **RNC real y activo de Yerusa Traveler's** (9 dígitos si es persona jurídica; 11 si es persona física) + razón social exacta, dirección y actividad económica registradas en la DGII | DGII — Registro Nacional de Contribuyentes. Verificar en la consulta pública de RNC. | **NO.** El RNC DEMO de los ejemplos (`101000001`) es ficticio. Emitir con un RNC falso es un comprobante inválido. |
| 2 | **Clave de acceso a la Oficina Virtual (OFV)** del contribuyente | DGII — OFV. La tiene el cliente (o su contador). | **NO.** Sin OFV no hay solicitud de emisor, ni secuencias, ni consultas. El CRM nunca debe pedir ni guardar la clave de OFV en texto plano; el cliente la usa en el portal DGII, no dentro del CRM (salvo que el diseño autorice explícitamente un flujo con credenciales custodiadas). |
| 3 | **Alta NCF** — autorización para emitir comprobantes fiscales | DGII — se verifica en la OFV / RNC. | **NO.** Es un estado del RNC, no un dato que se escriba a mano. |
| 4 | **Certificado digital para procedimiento tributario** a nombre de la persona física que firmará (representante / Usuario Administrador e-CF), emitido por una prestadora autorizada por INDOTEL, con su archivo `.p12` y su clave privada | Entidad de certificación autorizada por INDOTEL (p. ej. Viafirma, Digifirma — ver §4). La persona debe figurar en el RNC como Usuario Administrador e-CF. | **NO.** Sin certificado real no hay firma válida y la DGII rechaza todos los e-CF. El certificado de pruebas de un proveedor no sirve en producción. **El CRM debe diseñarlo como secreto custodiado (cifrado, nunca en el repo ni en logs) y con alerta de vencimiento (vigencia 1 año).** |
| 5 | **Certificación como emisor electrónico ante la DGII** — solicitud FI-GDF-016 + set de pruebas + Declaración Jurada, completados y aprobados | DGII — Portal de Certificación. | **NO.** Es un proceso con la DGII, con casos de prueba oficiales. No se puede «marcar como certificado» en el CRM. Excepción: si el cliente opta por el **Facturador Gratuito**, no pasa por certificación técnica — pero entonces no emite con el CRM, emite con la herramienta DGII. |
| 6 | **Secuencias de e-NCF autorizadas por tipo** (al menos E31, E32 y E34; según la operación, también E41/E43/E44/E45/E47) con sus rangos desde–hasta y fechas de vencimiento | DGII — OFV, Solicitudes → Comprobantes Fiscales. Respuesta en 24 h (OFV). | **NO.** Las secuencias DEMO (`E310000000001`…) no son autorizadas. El CRM debe cargar los rangos reales desde la autorización DGII y bloquear la emisión fuera de rango o vencida. |
| 7 | **Clasificación del contribuyente en la DGII** (grande nacional / grande local / mediano / pequeño / micro / no clasificado) y su fecha límite de obligatoriedad e-CF | DGII — la clasificación está registrada en el RNC; verificar en `ecf.dgii.gov.do` con el RNC. | **NO.** Determina si el cliente ya debe emitir solo e-CF o si sigue en la ampliación anunciada el 17-nov-2026 (nueva fecha pendiente de publicación al 30-nov-2026). |
| 8 | **Token de autenticación del servicio web DGII** (se obtiene con el certificado digital sobre un archivo base, servicio 4.1) | DGII — servicio web de autenticación (ambiente de producción). | **NO.** Se obtiene en vivo con el certificado real. No existe un token «de ejemplo» válido. |
| 9 | **URL de recepción / aprobación comercial / autenticación del propio emisor** (para el directorio de facturadores electrónicos) y las URL de los receptores electrónicos con los que intercambia e-CF | DGII — Consulta Directorio (servicio 4.8) y mantenimiento del directorio en la OFV. | **NO (en producción).** En pre-certificación la DGII da URL de prueba para simular a otro contribuyente; en producción las URL son las reales de cada emisor. |
| 10 | **Decisión del cliente: vía de emisión** — desarrollo propio certificado (el CRM) vs. PSFE vs. Facturador Gratuito | Cliente + contador. | Es una decisión de negocio, no un dato técnico. Si elige PSFE o Facturador Gratuito, el módulo e-CF del CRM cambia de alcance (integración con el proveedor, o solo registro interno). **Confirmar por escrito antes de construir el envío directo a la DGII.** |

### 11.2 Qué NO se puede simular (límites duros)

- **La aceptación de la DGII.** Un e-CF «aceptado» en un entorno local o en un mock no es un e-CF aceptado. Solo el servicio web de la DGII en producción, con certificado real y secuencia autorizada, produce un estado Aceptado/Rechazado con valor fiscal.
- **El TrackId y el código de seguridad reales.** Se generan en la respuesta de la DGII y de la firma real. Un TrackId inventado no consulta nada.
- **La validación del RNC contra el padrón.** El dígito verificador local no prueba que el RNC exista ni esté activo. Solo la consulta DGII (o el padrón descargable vigente) lo prueba.
- **La certificación.** No hay atajo: el set de pruebas oficial debe pasarse con el sistema real.
- **Las secuencias.** No se pueden generar rangos «parecidos» a los autorizados.
- **El vencimiento del certificado.** Un certificado caducado rechaza todos los envíos; el CRM debe impedir firmar con un certificado vencido o a punto de vencer sin avisar.

### 11.3 Qué SÍ se puede construir y probar sin credenciales reales

- El modelo de datos (clientes con RNC, productos/servicios de viaje con tratamiento ITBIS por línea, facturas E31/E32, notas E34/E33, secuencias por tipo con desde–hasta y vencimiento, estados del e-CF).
- La generación del XML según el Formato e-CF v1.0 y su XSD, y la validación local contra el XSD.
- El cálculo de ITBIS (18% / 16% / exento) por línea, con cuadratura y redondeo según las secciones 12–13 del Informe Técnico.
- La validación local de RNC (formato + dígito verificador, como advertencia, no como bloqueo absoluto).
- La Representación Impresa (RI) en PDF con QR (con datos DEMO claramente marcados).
- El flujo de estados interno (borrador → firmado → enviado → en proceso → aceptado / aceptado condicional / rechazado) con polling por TrackId.
- La ruta RFCE para E32 < DOP 250,000 (generación del resumen y conservación 10 años).
- La integración en ambiente de **pre-certificación / pruebas** — pero incluso ahí, según la documentación de proveedores, hace falta un certificado `.p12` (aunque sea de pruebas) para firmar. **Confirmar con la DGII si el ambiente de pre-certificación admite un certificado de pruebas o exige el certificado real del contribuyente.**
- El reporte de secuencias (alertas de agotamiento y vencimiento) y el reporte de NCF consumidos previo a pedir nuevas secuencias.

### 11.4 Documentos que el agente constructor debe descargar de la DGII antes de programar

1. **Formato del Comprobante Fiscal Electrónico (e-CF) v1.0 (o vigente)** + sus **XSD** — campo por campo, por tipo. Sin esto no se puede programar el XML.
2. **Descripción Técnica de Facturación Electrónica v1.5 (o vigente)** — URL base por ambiente, rutas de cada servicio web (§5.2), parámetros de autenticación y de respuesta, códigos de estado numéricos y códigos de error.
3. **Proceso de Certificación para ser Emisor Electrónico** (PDF citado en §1.4) — casos del set de pruebas.
4. **Instructivo App Firma Digital** — procedimiento de firma de referencia.
5. **Formato RFCE v1.0** — resumen de E32 < DOP 250,000.
6. **Norma General 06-18** (comprobantes fiscales) y **Norma General 04-2021 / 04-2023** (RNC) — texto vigente.
7. **Avisos DGII vigentes sobre el calendario e-CF** (verificar si ya se publicó la nueva fecha para micro/pequeños anunciada para el 30-nov-2026).

### 11.5 Preguntas abiertas para el cliente / contador (bloquean decisiones de diseño)

1. ¿Yerusa Traveler's es persona jurídica o física? ¿Cuál es su RNC real y su clasificación DGII?
2. ¿Quién es la persona física que firmará (Usuario Administrador e-CF)? ¿Ya tiene certificado digital para procedimiento tributario? ¿Cuándo vence?
3. ¿Ya está certificado como emisor electrónico, o hay que hacer la certificación con el CRM? ¿O usará el Facturador Gratuito?
4. ¿Qué tipos de e-CF necesita en el día a día (mínimo E31/E32/E34)? ¿Vende al Estado (E45) o a regímenes especiales (E44)?
5. ¿Qué servicios vende y cuál es su tratamiento de ITBIS línea por línea (gravado 18% / exento / régimen especial)? ¿Hay servicios prestados fuera del país o boletos internacionales con tratamiento distinto?
6. ¿Qué secuencias tiene autorizadas hoy (tipo, desde–hasta, vencimiento, cantidad restante)?
7. ¿Quién es su contador y quién confirma las reglas de ITBIS, la regla de 30 días y el reporte 606/607?
8. ¿El CRM debe enviar a la DGII directamente, o integrarse con un PSFE (proveedor homologado)? Si es PSFE, ¿cuál?

---

## 12. Fuentes consultadas

**Fecha de consulta de todas las fuentes: 30 de noviembre de 2026.** Las URLs se copian textualmente de los resultados de búsqueda / lectura; no se inventó ni se modificó ninguna URL.

### Oficiales — DGII (dgii.gov.do / ayuda.dgii.gov.do)

1. https://ayuda.dgii.gov.do/conversations/facturacin-electrnica/ca3992-qu-es-un-comprobante-fiscal-electrnico-ecf-y-cmo-est-estructurado/5f3c17bf8cd858ce87a7ea79 — «¿Qué es un Comprobante Fiscal Electrónico (e-CF) y cómo está estructurado?» (CA3992), Comunidad de Ayuda DGII. Definición, estructura 13 posiciones, vigencia de secuencias, campo `<NCFModificado>`, base legal.
2. https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Documentacin%20sobre%20eCF/Informe%20y%20Descripci%C3%B3n%20T%C3%A9cnica/Informe%20T%C3%A9cnico%20e-CF%20v1.0.pdf — Informe Técnico Comprobante Fiscal Electrónico, Gerencia de Facturación, v1.0 (actualizaciones hasta 23-mar-2026). Secciones usadas: Definiciones, §3 certificado digital, §4 servicios web, §5 consultas, §6 tipos de e-CF, §7 estructura e-NCF, §8 modelo de operación y estados, §9 E32 < DOP 250,000, §10 correcciones y anulación, §11 formato XML, §18 Representación Impresa, §19 contingencia.
3. https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Documentacin%20sobre%20eCF/Documentaciones%20Proceso%20de%20Certificaci%C3%B3n%20FE/Proceso%20de%20Certificacion%20para%20ser%20Emisor%20Electronico.pdf — «Proceso de Certificación para ser Emisor Electrónico», DGII. Requisitos, FI-GDF-016, Portal de Certificación, pre-certificación.
4. https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscales/Paginas/secuenciaNCF.aspx — «Asignación de Secuencia de NCF / e-NCF», DGII. Pasos OFV (24 h), vía presencial con FI-GDF-015 (10 días laborables), vigencia 2 años / 31-dic del año siguiente, excepciones B02/B04/B12.
5. https://dgii.gov.do/cicloContribuyente/obligacionesTributarias/principalesImpuestos/Paginas/Itbis.aspx — «ITBIS», DGII. Definición, quiénes pagan, bienes y servicios exentos, tasa 18% desde 2016 (Ley 253-12, art. 23), declaración IT-1 en 20 días.
6. https://dgii.gov.do/publicacionesOficiales/bibliotecaVirtual/contribuyentes/itbis/Documents/4-Revista%20(ITBIS)%20Universitarios.pdf — Revista ITBIS, DGII. Tasas 18% general y 16% reducida (yogur, mantequilla, café, grasas, azúcares), bienes y servicios exentos.
7. https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Documentacin%20sobre%20eCF/Formatos%20XML/Formato%20Resumen%20Factura%20Consumo%20Electr%C3%B3nica%20v1.0.pdf — Formato de Resumen Factura de Consumo Electrónica < DOP 250,000 (RFCE), v1.0, enero 2020. Tags `<Encabezado>`, `<IdDoc>`, `<TipoeCF>`, `<eNCF>`, `<TipoPago>`, `<Emisor>`, `<RNCEmisor>`, códigos de obligatoriedad 1/2/3.
8. https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Documentacin%20sobre%20eCF/Instructivos%20sobre%20Facturaci%C3%B3n%20Electr%C3%B3nica/Instructivo%20App%20Firma%20Digital.pdf — «Instructivo App Firma Digital», v1.0, enero 2020. Requisitos y procedimiento de firmado de XML.
9. https://ayuda.dgii.gov.do/conversations/discusiones/correccin-de-nota-de-crdito-electrnica-emitida-por-error-factura-noviembre-2024-nota-de-crdito-mayo-2025/6822515d9521463b7ecc3ff7 — Respuesta oficial DGII sobre corrección/anulación de e-CF (nota de crédito vs. servicio web de anulación).
10. https://ayuda.dgii.gov.do/conversations/discusiones/vencimiento-ncf-es-por-secuencia-o-se-actualiza-cuando-se-solicitan-mas/5f3c17a88cd858ce87a45b77 — Comunidad de Ayuda DGII sobre vencimiento de secuencias NCF (2 años; B02/B04/B12 no vencen).

### Secundarias (guías de terceros que citan normativa DGII)

11. https://jdm.com.do/guia-facturacion-electronica/ — Guía de Facturación Electrónica en RD: Ley 32-23, e-CF y plazos.
12. https://blog.alegra.com/republica-dominicana/habilitarse-como-facturador-electronico/ — Habilitarse como facturador electrónico ante la DGII 2026 (plazos, requisitos, certificación).
13. https://beancount.io/es/blog/2026/09/28/dominican-republic-e-cf-electronic-invoicing-november-2026-deadline-guide — Plazo del e-CF en RD: guía 15-nov-2026.
14. https://paquetes.do/guias/tipos-de-e-cf — Tipos de e-CF: E31, E32, E34 y el resto (10 tipos, equivalencias B↔E).
15. https://facturasimple.com/do/blog/do-tipos-ecf-serie-e-e31-al-e47-republica-dominicana — Tipos de e-CF en RD: guía de la Serie E (E31 al E47).
16. https://zagirova.com/tipos-de-comprobante-fiscal-ncf-y-e-cf — Comprobante fiscal: tipos de NCF y sus pares e-CF (tabla B/E, B12 sin par, vigencia de secuencias).
17. https://www.anchiadvisors.com/post/comprobantes-fiscales-en-rep%C3%BAblica-dominicana — Comprobantes fiscales en República Dominicana (tipos B y E).
18. https://gestiondo.com.do/finanzas-legalidad/tipos-de-e-cf-e31-e32-e34-cual-emitir-rd/ — Tipos de e-CF y cuál emitir en cada venta.
19. https://docs.ecf.mseller.app/docs/integration/documents — Enviar e-CF a la DGII por API: ejemplos JSON (estructura `ECF/Encabezado/IdDoc/Emisor/Comprador/Totales/DetallesItems`, ambientes TesteCF/CerteCF/eCF).
20. https://docs.ecf.mseller.app/llms-full.txt — Documentación completa MSeller ECF (pruebas con secuencias 1–20,000 y `FechaVencimientoSecuencia` 31-12-2028 en TesteCF).
21. https://es.scribd.com/document/630673956/Descripcion-tecnica-de-facturacion-electronica — Copia no oficial de la Descripción Técnica de Facturación Electrónica (ambientes, servicios web). **No usar como referencia vinculante.**
22. https://gosocket.net/centro-de-recursos/la-dgii-de-republica-dominicana-actualiza-el-documento-descripcion-tecnica-de-factura-electronica-v1-50-mayo-2023-alcance/ — Cambios de la Descripción Técnica v1.5 (mayo 2023): consulta de directorio, consulta de resultado (`https://eCF.dgii.gov.do/{ambiente}/consultaresultado/api/consultas/estado`), reutilización de secuencia.
23. https://www.apiparafacturar.com/posts/rd-validacion-asincrona-dgii-flujo — Validación asíncrona DGII para e-CF (acuse + TrackId, estados, polling con backoff).
24. https://zentofacturacion.com/ayuda-fiscal/estados-del-e-cf-que-significan-y-que-hacer-en-zento — Estados del e-CF (Aceptado / Aceptado condicional / En proceso / Rechazado).
25. https://zentofacturacion.com/ayuda-fiscal/que-lleva-un-e-cf-y-que-ve-la-dgii — Qué lleva un e-CF y qué ve la DGII (QR: RNC emisor, e-NCF, RNC comprador, fecha, monto total, fecha/hora de firma, código de seguridad).
26. https://facturapp.do/blog/factura-electronica-rechazada-dgii/ — e-CF rechazado (TrackId, estados, secuencia).
27. https://gestiondo.com.do/finanzas-legalidad/e-cf-rechazado-enterarte-el-mismo-dia/ — e-CF rechazado (códigos numéricos de estado 0–4, Decreto 587-24).
28. https://emitef.com/blog/codigo-de-seguridad-y-trackid-claves-para-validar-y-rastrear-tu-ecf — Código de seguridad y TrackId.
29. https://siemprealdia.co/republica-dominicana/impuestos/calendario-de-implementacion-de-facturacion-electronica/ — Calendario de implementación (art. 37 Ley 32-23, Avisos 06-26, 12-25, 14-26, 17-26; ampliación anunciada 17-nov-2026).
30. https://siemprealdia.co/republica-dominicana/impuestos/pasos-practicos-para-cumplir-con-la-facturacion-electronica-obligatoria/ — Facturación electrónica obligatoria (vencimiento 15-nov-2026, no multas por el momento, ampliación anunciada).
31. https://blog.alegra.com/republica-dominicana/obligatoriedad-de-factura-electronica/ — Facturación electrónica obligatoria en RD 2026.
32. https://blog.alegra.com/republica-dominicana/certificado-digital-facturacion/ — Certificado digital para facturación electrónica en RD 2026 (tipo, costo RD$2,360 / USD$29.95, vigencia 1 año).
33. https://transaduanas.com/como-ser-emisor-electronico/ — Cómo ser emisor electrónico ante la DGII, paso a paso (FI-GDF-016, set de pruebas en 14 pasos).
34. https://transaduanas.com/certificado-digital-factura-electronica/ — Certificado digital para e-CF: dónde sacarlo y cuánto cuesta (Viafirma, Digifirma, INDOTEL).
35. https://escuela-emprendedores.alegra.com/republica-dominicana/dominicana-pasos-para-ser-emisor-electronico/ — Cómo ser emisor electrónico (Facturador Gratuito sin certificación).
36. https://dev.to/bakteriachan/como-validar-un-rnc-ruc-o-cuit-antes-de-emitir-una-factura-electronica-4oao — Cómo validar un RNC (módulo 11, pesos 7-9-8-6-5-4-3-2; Luhn para cédula; padrón descargable; 99,99% de coincidencia).
37. https://coverit.ai/blog/consulta-rnc-dgii — Consulta RNC DGII (paso a paso, dígito verificador, ejemplo 401-50625-4, listado RNC 14-nov-2026).
38. https://siemprealdia.co/republica-dominicana/impuestos/que-es-rnc/ — Registro Nacional de Contribuyentes (RNC): guía completa (Norma 04-2021/04-2023, 9 vs. 11 dígitos, tramos).
39. https://siemprealdia.co/republica-dominicana/herramientas/verificador-de-rnc-dgii/ — Verificador de RNC DGII (5 estados: Activo, omiso, Suspendido, Dado de baja, No registrado).
40. https://blog.alegra.com/republica-dominicana/itbis-en-republica-dominicana/ — ITBIS en RD 2026 (18% general, 16% reducida, exenciones, retención 0% con e-CF, Norma 02-2026).
41. https://blog.alegra.com/republica-dominicana/productos-exentos-de-itbis/ — Productos exentos de ITBIS 2026 (28 bienes, 9 servicios, 17 productos al 16%).
42. https://siemprealdia.co/republica-dominicana/impuestos/nota-de-credito-electronica-ante-la-dgii/ — Nota de crédito electrónica E34 (regla 30 días, códigos de modificación, mismo adquiriente).
43. https://paquetes.do/guias/nota-de-credito-b04 — Nota de crédito B04 (cuándo emitirla, regla 30 días, reporte 607).
44. https://facturasuite.com.do/blog/nota-credito-debito-ecf-como-corregir-facturas-2026-04-24 — Nota de crédito y débito electrónica (E34/E33, XSD 2026, comprador no obligatorio en E33/E34).
45. https://tufacturard.com/blog/notas-credito-electronicas-e34-como-corregir-ecf/ — Notas de crédito E34 y débito E33 (códigos 1, 2 y 3).
46. https://holabill.com/blog/posts/factura-comprobante-fiscal-rd — Factura con comprobante fiscal: qué datos exige la DGII (Norma 06-2018).
47. https://paquetes.do/guias/como-emitir-facturas-con-ncf — Cómo emitir facturas con NCF en RD (requisitos, tipos, 607).
48. https://blog.alegra.com/republica-dominicana/factura-con-comprobante-fiscal/ — Factura con comprobante fiscal (campos obligatorios, Decreto 254-06).
49. https://gestiondo.com.do/finanzas-legalidad/como-debe-ser-una-factura-o-ticket-bien-hecha-rd/ — Cómo debe ser una factura o ticket bien hecho en RD.
50. https://facturapp.do/blog/secuencias-e-ncf/ — Secuencias e-NCF: qué son, cómo pedirlas y cómo se usan (OFV, por tipo, vencimiento).
51. https://remoox.com/contabilidad-secuencias-ncf — Secuencias NCF: rangos de comprobantes DGII.
52. https://www.digimart.work/registra-tus-secuencias-ncf-aprobadas-por-la-dgii-en-digimart — Configurar secuencias NCF aprobadas por la DGII.
53. https://siemprealdia.co/republica-dominicana/impuestos/como-verificar-e-cf-y-la-facturacion-electronica/ — Cómo verificar e-CF (consulta NCF/e-NCF, mensajes «NCF válido» / «e-CF no encontrado»).
54. https://holabill.com/blog/posts/enviar-ecf-dgii-rd — Cómo enviar un e-CF a la DGII y evitar rechazos.
55. https://blog.alanube.co/rd/mandato-ecf-dgii-guia-completa-republica-dominicana/ — Mandato e-CF DGII (ecf.dgii.gov.do, ambientes, PSE).
56. https://rd.luganis.com/preguntas-frecuentes/ — Preguntas frecuentes (definición e-CF, certificado digital, Representación Impresa).
57. https://felwiki.thefactoryhka.com.do/lib/exe/fetch.php?media=formato_comprobante_fiscal_electronico_e-cf_v1.0.pdf — Formato Comprobante Fiscal Electrónico (e-CF) v1.0, noviembre 2021 (estructura A–H, encabezado/detalle/subtotales/descuentos/paginación/referencia/firma).

### Fuentes oficiales no accesibles en texto durante esta investigación (declarado explícitamente)

- **Descripción Técnica de Facturación Electrónica v1.5 (mayo 2023) o vigente, en dgii.gov.do** — no se pudo leer el PDF oficial en texto en esta sesión; solo su copia en Scribd y resúmenes de terceros. **Las URL exactas de los endpoints, los parámetros y los códigos de error quedan como «no verificado» hasta descargar ese documento.**
- **Formato del Comprobante Fiscal Electrónico (e-CF) v1.0 completo (87 págs.) en dgii.gov.do** — se leyó su índice y su resumen (RFCE) y la copia espejo de TheFactoryHKA; la tabla completa campo por campo debe descargarse del portal DGII.
- **Norma General 06-18, Norma General 01-2020, Norma General 04-2021/04-2023 y Ley 32-23 (texto íntegro)** — citadas a través de las fuentes anteriores; no se leyó el texto íntegro en esta sesión.
- **Aviso DGII con la nueva fecha para micro/pequeños** (anunciada para el 30-nov-2026) — al 27-nov-2026 no estaba publicado según las fuentes secundarias; **verificar en dgii.gov.do el día de la entrega al cliente, porque la fecha de consulta de este informe es el 30-nov-2026 y el anuncio vencía ese mismo día.**

---

*Fin del informe. Fecha de consulta: 30 de noviembre de 2026. Próxima revisión recomendada: verificar en dgii.gov.do si se publicó la nueva fecha de obligatoriedad para micro/pequeños y descargar la Descripción Técnica y el Formato e-CF vigentes antes de escribir código de envío.*
