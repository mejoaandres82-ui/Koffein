# NODALTRA Agro — inteligencia económica oficial

**Estado:** primera carga de referencia integrada en la rama `feat/nodaltra-agro-economic-intelligence`.  
**Corte analítico:** 22 de diciembre de 2026.  
**Geografía de lanzamiento:** México y Querétaro; cotizaciones locales del Mercado de Abasto de Querétaro.

## 1. Propósito

La capa económica proporciona un contexto verificable para las decisiones de compra, venta, abastecimiento y prevención de merma. No debe presentar una cifra genérica de inflación como si fuera el precio que recibe un productor.

La implementación separa cuatro familias:

1. **INPC (INEGI):** cambios de precios que experimentan los consumidores.
2. **INPP (INEGI):** cambios de precios del lado productor por agregados sectoriales.
3. **SNIIM (Secretaría de Economía):** cotizaciones mayoristas por producto, origen, presentación y mercado.
4. **SIAP / INEGI actividad económica:** estructura y evolución productiva agrícola, pecuaria, manufacturera y estatal.

## 2. Lectura económica al corte

### México: precios y consumo

- INPC general, noviembre de 2026: **3.88% anual** y **0.78% mensual**.
- INPC de frutas y verduras: **17.88% anual** y **7.78% mensual**.
- INPC de agropecuarios: **5.99% anual**.
- INPC de alimentos procesados, bebidas y tabaco: **4.63% anual**.
- INPP total: **5.07% anual**.
- INPP del agregado de actividades primarias: **5.70% anual** y **5.30% mensual**. Dentro de los genéricos reportados, el jitomate subió **44.64% mensual**, los chiles frescos **27.70%**, mientras la cebolla bajó **23.22%**.
- INPP de la industria alimentaria: **3.11% anual** y **0.99% mensual**.
- Canasta alimentaria de referencia INEGI (noviembre): **$2,623.54 MXN por persona/mes en ámbito urbano** y **$1,980.56 en ámbito rural**; su variación anual fue **6.5% y 6.8%**, respectivamente.

**Interpretación:** la inflación general moderada no implica estabilidad para todos los alimentos. En noviembre las frutas y verduras presentaron una variación significativamente mayor que el INPC general. La volatilidad por producto y temporada importa más que un único porcentaje agregado para definir cuándo vender y cuándo abastecer. El INPP confirma divergencias marcadas entre cultivos en un mismo mes: jitomate y chiles frescos al alza, cebolla a la baja. Esto no permite inferir margen del productor sin comparar origen, calidad, calendario y flete.

### Querétaro: composición productiva y actividad

- SIACON, cierre 2025: valor agrícola estatal **$5,608.171 millones MXN**.
- Valor pecuario estatal **$35,446.965 millones MXN**.
- Valor conjunto agrícola + pecuario **$41,055.136 millones MXN**.
- El valor pecuario representa la parte mayor del valor primario publicado para Querétaro; por ello la estrategia agroalimentaria regional debe incluir productores pecuarios, procesadores, distribuidores, rastros y compradores institucionales, además de cultivos hortícolas.
- PIBE 2025: el PIB real de Querétaro creció **1.3%**; el nacional, **0.7%**. La participación de Querétaro en el PIB nominal nacional fue **2.4%** (esta última cifra es participación, no crecimiento).
- ITAEE Q1 2026 (indicador preliminar de tendencia): actividad económica estatal **+0.7% anual**; primarias **+28.3%**, secundarias **-1.5%**, terciarias **+1.5%**. La categoría primaria es agregada y no se debe presentar como crecimiento de la horticultura.
- EAIM 2025: la industria alimentaria representó **16.6% del valor de los productos elaborados de la industria manufacturera** en el país. No significa 16.6% del PIB.

**Interpretación:** la información apunta a una oportunidad de red regional de agroalimentos, no solamente de frutas y verduras: oferta primaria, cadena pecuaria, transformación, mayoristas, compradores de food service y retail.

## 3. Cotizaciones mayoristas de Querétaro

La primera carga de referencia incorpora las cotizaciones SNIIM del **17 de diciembre de 2026**, Mercado de Abasto de Querétaro. El precio frecuente se conserva junto con mínimo, máximo, origen y presentación. Cuando la presentación especifica su contenido neto, se calcula una equivalencia por kilogramo:

| Producto | Origen y calidad | Presentación SNIIM | Precio frecuente reportado | Equivalente calculado |
|---|---|---:|---:|---:|
| Tomate saladette | Michoacán · Primera | Caja 30 kg | $2,300/caja | $76.67/kg |
| Calabacita italiana | Hidalgo · Primera | Caja 25 kg | $270/caja | $10.80/kg |
| Fresa | Importación · Primera | Caja 5 kg | $380/caja | $76.00/kg |
| Papa Alpha | México · Primera | kg | $35/kg | $35.00/kg |
| Cebolla bola | Chihuahua · Primera | kg | $18/kg | $18.00/kg |
| Tomate verde | Guanajuato · Primera | kg | $21/kg | $21.00/kg |
| Aguacate Hass | Michoacán · Primera | kg | $42/kg | $42.00/kg |
| Nopal | México · Primera | Caja 30 kg | $500/caja | $16.67/kg |
| Chile poblano | Sinaloa · Primera | kg | $53/kg | $53.00/kg |
| Chile pimiento morrón | Querétaro · Primera | kg | $68/kg | $68.00/kg |
| Champiñón | Querétaro · Primera | kg | $90/kg | $90.00/kg |

Los equivalentes por kilogramo son divisiones aritméticas del precio frecuente por el contenido declarado de la presentación. **No son precios en parcela, ofertas vinculantes ni precio de liquidación al productor.** Tampoco sustituyen clasificación por calibre, variedad, calidad, condición, mermas, costo de empaque, comisión o flete. La cotización pierde vigencia para decisiones operativas si no se refresca.

## 4. Cómo debe usarlo el motor de NODALTRA

### Detección de oportunidades

- Marcar un precio SNIIM de referencia con fecha y antigüedad; nunca mostrarlo sin fecha de observación.
- Comparar el precio de venta neto de productor con la cotización mayorista equivalente, descontando empaque, flete, manejo, comisión, merma y diferencias de calidad.
- Identificar productos con variaciones elevadas en INPC como **señales de presión en el consumidor**, no como prueba automática de mayor margen para el agricultor.
- Cruzar volumen y calendario SIAP municipal con pedidos recurrentes para localizar zonas/productos que merecen prospección.
- Incorporar productos pecuarios y manufactura alimentaria para extender compradores potenciales más allá de restaurantes.

### Predicción

- INPC: señal macro de demanda y presión del consumidor; frecuencia mensual.
- INPP: contexto de precios de salida al productor por actividad/genérico; frecuencia mensual. No representa costos de insumos ni el precio neto que recibirá cada productor.
- SNIIM: referencia mayorista por producto y mercado; frecuencia diaria cuando exista observación publicada.
- SIAP: estructura y estacionalidad productiva municipal; frecuencia anual y datos de cierre.
- ITAEE / PIBE / EAIM: contexto económico sectorial y estatal; frecuencia trimestral/anual.

No entrenar un modelo de precios con series de distinta periodicidad como si fueran observaciones equivalentes. Guardar periodo, fecha de publicación, unidad, geografía, fuente, estado preliminar/definitivo y transformación. Las cotizaciones sin calidad comparable deben tratarse como referencias, no como etiquetas de entrenamiento equivalentes.

## 5. Integración de software

### Migración

`packages/nodaltra-postgres-command-ledger/migrations/017_agro_official_economic_intelligence.sql`

Crea:

- `nodaltra_agro_ref_sources`: registro de fuentes, institución, conjunto, URL y periodicidad.
- `nodaltra_agro_ref_indicators`: INPC, INPP, SIAP, PIBE, ITAEE, EAIM y canasta alimentaria.
- `nodaltra_agro_ref_market_quotes`: cotizaciones SNIIM por producto y presentación.

Las tablas usan RLS de lectura pública para el conjunto de referencia y el rol runtime de aplicación recibe **SELECT solamente**. La ingesta/escritura se reserva a migraciones y procesos administrativos confiables; una empresa cliente no puede alterar los datos oficiales compartidos.

### API

`GET /api/agro/economic-intelligence?state=MX-QRO`

- Requiere usuario autenticado, organización y sucursal seleccionadas.
- Requiere permiso `operations.read`.
- Incluye último dato disponible por indicador y base nacional comparativa, más las cotizaciones locales de la última fecha disponible.
- La respuesta incluye fechas de corte, fuente y notas metodológicas.
- Es un endpoint de solo lectura; no publica precios del productor ni recomienda automáticamente precios de venta.

### Seguridad e integridad

- Los datos de referencia no llevan `tenant_id`: son fuentes públicas compartidas, no datos privados de los clientes.
- No se concede escritura al rol de runtime.
- El endpoint usa `withAuthorizedScope`; requiere la sesión y membership existentes de NODALTRA.
- El cliente no puede alterar valores, fechas, fuentes ni registros mediante este endpoint.

## 6. Fuentes oficiales y periodicidad de actualización

| Fuente | Qué aporta | Frecuencia |
|---|---|---|
| [INEGI INPC](https://www.inegi.org.mx/temas/inpc/) | Inflación del consumidor y componentes | Mensual |
| [INEGI INPP](https://www.inegi.org.mx/temas/inpp/) | Precios al productor | Mensual |
| [SNIIM](https://www.economia-sniim.gob.mx/) | Cotizaciones mayoristas por mercado/producto | Diaria, sujeto a publicación |
| [SIAP datos abiertos](https://nube.agricultura.gob.mx/datosAbiertos/Agricola.php) | Producción, rendimiento, valor y precio medio rural a escala municipal | Anual/cierre |
| [SIACON 2025](https://www.gob.mx/cms/uploads/attachment/file/1097742/SIACON_2025.pdf) | Valor agrícola y pecuario | Anual |
| [INEGI PIBE](https://www.inegi.org.mx/temas/pibent/) | PIB estatal | Anual |
| [INEGI ITAEE](https://www.inegi.org.mx/temas/itaee/) | Actividad estatal por sector | Trimestral |
| [INEGI EAIM](https://www.inegi.org.mx/temas/eaim/) | Manufactura e industria alimentaria | Anual |

## 7. Política de actualización

La migración contiene una fotografía inicial basada en los últimos datos oficiales localizados al corte del 22-12-2026. No es un servicio de datos en tiempo real y no se debe presentar como tal.

Para una operación recurrente, el siguiente trabajo es un proceso de ingesta controlada:

1. Obtener archivo/consulta original desde el portal oficial.
2. Registrar URL, fecha de descarga, periodo, checksum SHA-256 y fecha de publicación.
3. Validar encabezados, unidad, geografía, duplicados y cambios en el esquema de origen.
4. Normalizar unidades sin eliminar el valor y la presentación originales.
5. Insertar mediante proceso privilegiado con registro de importación y reporte de filas aceptadas/rechazadas.
6. Comparar el corte nuevo con el previo y generar alertas de cambios atípicos.
7. No reemplazar el precio de una operación confirmada ni recalcular retroactivamente un contrato por una actualización estadística.

**Limitación explícita de esta entrega:** se integran la estructura de datos, la primera carga de observaciones oficiales y el endpoint autenticado de lectura. Los conectores automáticos programados para descargar y validar INEGI, SNIIM y SIAP todavía no están desplegados; requieren pruebas de disponibilidad, términos de uso, estabilidad de formatos y credenciales/API cuando correspondan.

## 8. Criterios de aceptación

- [ ] La migración 017 se aplica después de 001–016 y queda registrada por checksum.
- [ ] El rol runtime puede leer, pero no insertar, actualizar ni eliminar tablas de referencia.
- [ ] El endpoint exige usuario, scope y `operations.read`.
- [ ] La respuesta diferencia INPC, INPP, SIAP y SNIIM y expone la fecha de cada serie.
- [ ] Las cajas se conservan con precio por presentación y equivalencia por kg.
- [ ] Los clientes no pueden escribir ni modificar las referencias oficiales.
- [ ] Las pruebas unitarias del lector pasan y el pipeline PostgreSQL 16/RLS permanece verde.
