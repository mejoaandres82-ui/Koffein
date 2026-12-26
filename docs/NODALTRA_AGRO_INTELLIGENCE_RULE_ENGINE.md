# NODALTRA Agro — motor de inteligencia y reglas de integridad

Versión del motor: \`agro-rules-1.0.0\`.

## Contrato de captura y registro

La interfaz ofrece formularios estructurados y captura guiada por descripción. La interpretación en lenguaje natural es determinista, basada en vocabulario limitado y reglas explícitas; no es un modelo generativo ni una verificación de campo. Devuelve una propuesta JSON, señala datos ausentes o ambiguos y calcula una huella SHA-256. El texto original no se conserva.

La interpretación no escribe datos operativos. La persona revisa o completa la propuesta, ejecuta la evaluación, atiende hallazgos y confirma expresamente el registro. Las reglas bloqueantes no tienen opción de omisión. Los hallazgos de revisión requieren confirmación separada y permanecen en el historial.

## Severidades

- \`block\`: impide guardar hasta corregir el dato o la relación.
- \`review\`: detiene el registro hasta que una persona revise y acepte explícitamente el hallazgo.
- \`warning\` / \`info\`: contexto no bloqueante que permanece visible y auditable.

El catálogo contiene 52 reglas: 33 \`enforced\`, 6 \`advisory\` y 13 \`planned\`. Cada evaluación devuelve el conjunto de códigos realmente evaluado para esa operación. El total del catálogo no se muestra como total de reglas ejecutadas.

## Catálogo de errores previsto

| Dominio | Ejemplos de errores controlados |
|---|---|
| Identidad y alcance | UUID inválido, duplicados, sesión u organización fuera del ámbito, registro sin autor |
| Procedencia | Declaración confundida con documento oficial; versión o canal de captura sin traza |
| Cantidad y unidad | Números ambiguos, negativos, precisión excesiva, unidad ausente o no homologada, empaque convertido sin equivalencia |
| Fechas | Fecha inexistente, cronología imposible, caducidad anterior a cosecha, evento de merma sin fecha/hora o fechado en el futuro |
| Geografía | Estado no reconocido, clave municipal que no tiene tres dígitos, nombre/clave que no coinciden, municipio ambiguo |
| Producción | Categoría incompatible, ciclo/lote de otra unidad, producto distinto entre ciclo y lote, superficie excedida |
| Inventario | Oferta mayor que existencias, reservas concurrentes, merma mayor a stock, contadores de lote/oferta/pedido desalineados |
| Costos | Importe no entero en centavos, cantidad sin unidad, partida ligada a otro ciclo/lote, doble captura |
| Documentos | Enlaces externos rechazados mientras no haya almacenamiento privado; metadatos no representan el archivo |
| Calidad | Oferta no publicable sin inspección aprobada más reciente y evidencia; inspección fallida pone oferta en pausa |
| B2B | Coincidencia por código o nombre normalizado, unidad/moneda/volumen/vigencia, precio y stock revalidados antes de reservar |
| Pedidos | Reserva, liberación y cumplimiento en una transacción; la transición debe modificar exactamente una reserva |
| Trámites | Plantillas de referencia no deciden elegibilidad ni sustituyen a la autoridad |
| Pecuaria, sensores y modelos | Identificación individual de animales, telemetría y modelos predictivos siguen como planned hasta completar fuentes, flujos y pruebas |

## Verificación geográfica

Cuando se introduce un municipio, el backend contrasta nombre y clave contra el Catálogo Único de Claves Geoestadísticas de INEGI para el estado seleccionado. Si la fuente no responde, el formato no es reconocible, no hay coincidencia única o código y nombre no coinciden, la operación se detiene. Una unidad puede registrarse a nivel estatal cuando no se declara municipio.

## Auditoría e integridad

La migración crea:
- Catálogo de reglas versionado, con estado \`enforced/advisory/planned\`.
- Historial aislado por organización/ubicación que registra huella SHA-256, modo de captura, versión del motor, hallazgos, propuesta normalizada y actor.
- Restricción append-only que impide modificar o borrar el historial desde el rol de aplicación.
- Idempotencia vinculada a hash canónico. Reintentar igual contenido devuelve el resultado original; reusar la clave con datos diferentes genera conflicto.
- Funciones privilegiadas de compra/reserva en el esquema privado \`nodaltra_private\`, no en una ruta pública de Supabase.

## Límites del sistema

- Se valida estructura, consistencia, relaciones y evidencia disponible; no se garantiza que una declaración de campo sea verdadera.
- Los archivos no se almacenan ni se marcan como verificados hasta conectar almacenamiento privado.
- Una referencia HTTPS no prueba autenticidad ni existencia de un archivo.
- Una revisión de calidad no equivale a certificación oficial.
- No se afirma que los controles de animales individuales, sensores, trazabilidad avanzada y predicción estén ejecutándose; sus reglas siguen como pendientes.
- Si una fuente externa requerida no está disponible, el registro geográfico dependiente se detiene en lugar de adivinar el municipio.

## Criterio de aceptación

Una operación se guarda únicamente cuando: la sesión y el ámbito están autorizados; los campos tipados pasan validación; las relaciones unidad/ciclo/lote/stock son consistentes; no hay hallazgos bloqueantes; los avisos están expresamente aceptados; la clave de idempotencia coincide con la carga; y la escritura operativa y la auditoría ocurren dentro de la misma transacción.


## Managed Supply: cotizaciones externas

El flujo interno \`nodaltra.managed_supply.sourcing\` crea 17 tareas desde el expediente comercial. Las cotizaciones externas se registran en la migración 035, ligadas al expediente, organización y ubicación activa.

- La cotización conserva proveedor, procedencia del contacto, producto, cantidad y unidad normalizadas, precio unitario, moneda, presentación, flete y otros cargos separados, plazo, ventana de entrega, vigencia, notas y referencias de evidencia.
- La clave idempotente queda asociada a un hash canónico: repetir la misma carga recupera la cotización; reutilizar la clave con contenido distinto produce conflicto.
- El estado inicial del proveedor es \`declared\`. Una revisión humana puede pasarlo a \`under_review\`, \`verified\` o \`rejected\`; marcarlo verificado exige una referencia HTTPS y SHA-256 documentados.
- Una cotización no puede quedar \`selected\` sin proveedor verificado y referencia HTTPS de aprobación escrita del comprador.
- Los cambios de verificación y comparación generan eventos append-only. RLS restringe cotizaciones e historial a tenant y ubicación.
- Los precios comparan cantidades y unidades explícitas; no se convierte una presentación comercial a kg o toneladas sin equivalencia documentada.

La referencia HTTPS y su hash prueban qué material registró el operador, no demuestran por sí mismos autenticidad o capacidad real. El sistema conserva la revisión humana como responsable de esa decisión. El comprador contrata y paga directamente al proveedor; NODALTRA no compra inventario, no financia la operación ni opera transporte.


## Especificación del comprador y compatibilidad de cotizaciones

La migración 036 añade una especificación de compra versionada por expediente. Antes de recibir cotizaciones, un usuario autorizado confirma producto, categoría/código, grado, variedad, volumen, unidad, moneda, empaque, destino, fechas de entrega, precio objetivo y requisitos de calidad/documentación.

- Una especificación confirmada queda auditada con hash, versión, actor y evento append-only.
- Puede corregirse mientras no existan cotizaciones. Después de recibir la primera cotización queda congelada; un cambio sustancial requiere otro expediente para evitar reescribir el criterio con el que se compararon ofertas.
- Cada cotización se compara de forma determinista contra la versión confirmada: producto/código, categoría, unidad, moneda, grado, variedad, empaque, volumen, ventana de entrega y confirmación de entrega al destino.
- Producto, unidad, moneda, estándar, empaque, destino o ventana incompatibles bloquean la cotización como comparable. No se convierten costales/cajas/pacas ni se aceptan sustituciones por inferencia.
- Un volumen parcial solo se registra como \`partial\` y requiere revisión cuando el comprador habilitó esa opción. Un precio mayor al objetivo queda como revisión, no se autoaprueba.
- La compatibilidad técnica no verifica identidad, capacidad, sanidad o calidad real del proveedor. El estado de proveedor continúa siendo declarado hasta que una persona documente evidencia y revisión.
- Los cambios de especificación quedan en el mismo tenant/ubicación y su historial no admite UPDATE/DELETE. El registro de cotización conserva el número de versión contra el que fue comparada.

La confirmación de destino es una declaración del proveedor registrada por NODALTRA, no una prueba logística. El operador debe corroborarla con el proveedor y con el transportista contratado por el comprador.
