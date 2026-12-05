# KOFFEIN — THE LIVING COFFEE SYSTEM V5

## Qué es

Un sistema de marca, conocimiento y crecimiento para Koffein Casa Tostadora. No es solamente una carta web: conecta territorio, beneficio, tueste, calidad, agua, extracción, formación, hospitalidad, producto empacado, comunidad y medición comercial.

**Idea rectora:** el café es una materia viva. Su historia comienza en el territorio, continúa en la transformación y vuelve a comenzar en la experiencia de quien lo comparte.

## El ciclo dinámico

`productor y lote verde → recepción y caracterización → perfil de tueste → registro del lote → control físico y sensorial → receta de barra → experiencia del cliente → venta y feedback → planificación de demanda`

Cada etapa alimenta la siguiente. Cada dato que aparece al público debe tener una fuente y estado. La web educativa se alimenta del mismo registro interno, pero solo expone datos aprobados.

## Capas de experiencia

1. **La casa:** manifiesto, energía y filosofía.
2. **La carta:** 27 productos de barra transcritos con precios aportados, sujetos a validación final.
3. **El origen:** Bourbune Ámbar (Puebla, natural), Dinastía Altamirano (Veracruz, lavado), El Mirador (Zapotitlán de Méndez, Puebla, lavado).
4. **Laboratorio:** procesos, extracción y lenguaje sensorial.
5. **Coffee Discovery:** orienta por método/proceso; no inventa notas de cata.
6. **Casa por dentro:** telemetría, calidad, agua, academia, energía y empaque.
7. **Comunidad:** contenido educativo y actividades sujetas a programación.
8. **Proyectos:** captación B2B solo cuando la oferta esté aprobada.
9. **Growth Studio:** experimentos y métricas reales, no cifras ficticias.

## Ingeniería de tueste

### Auditoría antes de conectar

Obtener fabricante/modelo/año/número de serie, controlador, sensores instalados, tipo de termopares, interfaz, puertos y protocolo. La compatibilidad no se deduce del hecho de que el equipo sea eléctrico.

- **Cropster Roasting Intelligence:** puede registrar curvas, RoR, duración y eventos; las lecturas de gas/aire/controles dependen del modelo y conexión.
- **Artisan Scope:** software open-source para registrar y analizar perfiles con data logger, termopares o controladores compatibles.
- Si no existe integración segura, comenzar con registro manual de eventos y sensores independientes validados.

### Modelo de lote y curva

Cada `roast_id` debe vincularse a `green_lot_id`, máquina, operador, perfil, fecha, masa de carga/salida, curvas disponibles, eventos (charge, turning point, dry end, first crack, drop), settings de aire/potencia si existen, duración, cooling, roast loss, lecturas Agtron y notas de cata.

Los perfiles `House Espresso`, `Filtro de origen`, `Base Cold Brew` y `Descafeinado` son arquetipos de trabajo propuestos. No son perfiles actuales confirmados. El descafeinado se omite si Koffein no lo comercializa.

**Tolerancias:** primero reunir lotes repetidos, después establecer límites por máquina, café y uso. No imponer valores genéricos. Agtron ayuda a cuantificar clasificación/desarrollo del tueste con medición consistente, pero no reemplaza la evaluación de taza. La densidad y humedad del café verde son datos de caracterización de lote; cualquier densidad del tostado requiere método repetible y un propósito de control definido.

## Control de calidad y catación

La SCA actualmente publica el **Coffee Value Assessment (CVA)** con:
- SCA-102: Sample Preparation and Tasting Mechanics.
- SCA-103: Descriptive Assessment.
- SCA-104: Affective Assessment.
- SCA-105: Extrinsic Assessment.

Propuesta interna: cata ciega semanal, con muestras codificadas, preparación estandarizada, evaluadores identificados, registro de atributos y decisión de liberación. La periodicidad semanal es una política operativa sugerida, no una obligación SCA. Debe haber calibración de evaluadores y formación.

## Agua y extracción

Registrar punto y fecha de muestreo, TDS, pH, alcalinidad, dureza cálcica, cloro, temperatura, olor/color y variación estacional. Diseñar ósmosis inversa y remineralización solo después de medir el agua y comprobar compatibilidad con equipo y resultados sensoriales. No copiar sin análisis un perfil de agua de referencia histórico.

Las recetas paramétricas deben incluir dosis en g, bebida final en g, relación, molienda, máquina/molino, temperatura, presión cuando aplique, tiempo, perfil de agua, TDS/extraction yield si se dispone de refractómetro y resultado sensorial. Las onzas de la carta se conservan como transcripción y no se convierten automáticamente.

## Academia interna de barra

- **Fundamentos:** origen, procesos, limpieza, higiene, seguridad y hospitalidad.
- **Calibración:** molienda, dosis, rendimiento, tiempo, temperatura, ajustes por lote y evaluación en taza.
- **Servicio:** mise en place, ritmo, consistencia, comunicación y manejo de incidencias.
- **Formador:** demostración, observación, feedback y evaluación.

Es un programa interno propuesto, no una certificación oficial. Medir aprobación práctica, consistencia, reprocesos, tiempo de preparación y experiencia de cliente. No prometer que elimina variabilidad humana o acorta el aprendizaje de meses a días sin pruebas comparativas.

## Energía y afirmaciones ambientales

Koffein comunica tostador eléctrico y paneles solares. Para llevar esa historia a una métrica hay que registrar:

- kWh fotovoltaicos generados.
- kWh de generación autoconsumidos por el tostador.
- kWh comprados/importados de red atribuibles al tostador.
- kWh totales del tostador.
- kg de café tostado y periodo.

Métricas derivadas:
- `participación solar (%) = kWh FV autoconsumidos por el tostador / kWh totales del tostador × 100`.
- `intensidad energética = kWh totales del tostador / kg de café tostado`.

Estas métricas no equivalen por sí mismas a huella de carbono cero. Para emisiones se necesita límite de inventario, factores de emisión, tratamiento de electricidad importada/exportada, periodo y alcances pertinentes.

## Empaque y memoria del lote

QR a una ficha viva que enlace el mismo `green_lot_id` y `roast_id`: origen confirmado, proceso, fecha/lote de tueste, notas validadas, guía de preparación y enlace de recompra. Revisar marca, denominaciones, etiquetado, peso neto, datos obligatorios, derechos de fotografía y propiedad intelectual con especialistas apropiados antes de escalar.

## Crecimiento comercial

El flywheel propuesto:

`historia auténtica → descubrimiento → visita/compra → servicio → comunidad y recompra → feedback → mejora del producto y la operación`

Experimentos iniciales:
1. Ritual de mañana (lunes/martes): café + alimento; solo tras validar cocina y margen.
2. Martes de origen: conversación/cata; requiere equipo, cupo y calendario.
3. Click & collect piloto: pocos ítems y ventanas; requiere POS/checkout y stock real.
4. El origen en casa: QR a fichas de bolsa; sincronizar precios y stock de WooCommerce.
5. Coffee Journal: newsletter opt-in con contenido útil.
6. Koffein para proyectos: formulario B2B; activar solo tras aprobar oferta, capacidad, precio y responsable.

Las horas de Popular Times son hipótesis de tráfico, no ventas, ocupación ni rentabilidad. El ticket MXN $100–200 y calificación 4.7/435 son datos de la ficha Google compartida por el usuario; no sustituyen POS ni se consideran una línea base financiera.

## Instrumentación y privacidad

Eventos: apertura de menú, selección de categoría, vista de producto/origen, clic a tienda, compra confirmada, direcciones, llamada, opt-in de comunidad, registro a evento, lead B2B y pedido B2B.

`purchase_complete` solo desde confirmación de WooCommerce o POS. Un clic no es una compra. Los datos de clientes pertenecen a Koffein; el implementador no los reutiliza para prospectar restaurantes sin autorización independiente.

## Pendientes críticos antes de salir a producción

1. Identificar tostador, sensores y protocolo.
2. Confirmar precios, pesos y stock de los cafés empacados.
3. Resolver medidas de Cold Brew (288 ml / 18 oz no son equivalentes) y mixers.
4. Confirmar recetas, gramajes, temperaturas, yields, leche, ingredientes y alérgenos.
5. Confirmar significado de “Fermentado con cardamomo”.
6. Obtener análisis del agua y datos de energía.
7. Validar productos de cocina citados en reseñas y fotos.
8. Aprobar cualquier activación, suscripción, mayoreo, click & collect o delivery.
9. Conectar WooCommerce, POS, analítica, CRM y aviso de privacidad.
10. Aprobar marca, fotografía, derechos y etiquetado del empaque.

## Fuentes técnicas de referencia

- Specialty Coffee Association — Coffee Value Assessment: https://sca.coffee/value-assessment/
- Specialty Coffee Association — Standards: https://sca.coffee/research/coffee-standards
- Cropster — Roasting Intelligence, first roast and curves: https://help.cropster.com/3260927
- Cropster — Airflow/gas tracking depends on supported machine/readouts: https://help.cropster.com/en_US/using-roasting-intelligence/how-to-track-airflow-or-gas-while-using-ri
- Artisan Scope — official project and version history: https://github.com/artisan-roaster-scope/artisan
- Artisan Docs — roast properties: https://docs.artisan.tools/desktop/roasting/properties/
- Agtron — coffee roast analysis: https://www.agtroninc.com/product-applications/coffee/
- GHG Protocol — Scope 2 Guidance: https://ghgprotocol.org/sites/default/files/2023-03/Scope%202%20Guidance.pdf
- World Coffee Research — Sensory Lexicon: https://worldcoffeeresearch.org/resources/sensory-lexicon

## Estado de V5

Prototipo front-end y modelos JSON demostrativos. La interfaz de tableros opera con valores pendientes y estados de propuesta. No se han conectado sensores, Cropster/Artisan, laboratorio, POS, WooCommerce, CRM, newsletter, ni medidores energéticos. No envía ni almacena datos personales desde formularios de muestra.


## Arquitectura dinámica de datos

`Tostador/sensores → Cropster o Artisan (si hay compatibilidad) → captura/importación de batch → base de datos de lotes → Quality Lab → liberación → receta de barra → carta/QR/e-commerce → POS y feedback → planificación de demanda.`

### Entidades centrales

- `green_lot`: procedencia, variedad si se conoce, proceso, recepción, humedad, actividad de agua si se mide, densidad bulk con método y documentación.
- `roast_batch`: lote verde, tostador, perfil, operador, curva, eventos, aire/potencia cuando existan, carga/salida, merma, Agtron y notas.
- `quality_sample`: preparación, código ciego, evaluadores, evaluación SCA CVA, decisión y liberación.
- `water_sample`: lugar, punto, fecha, TDS, pH, alcalinidad, dureza, cloro y calibración.
- `bar_recipe`: dosis, rendimiento, molienda, temperatura, presión si aplica, tiempo, agua y aprobación.
- `energy_record`: kWh solares, autoconsumo, red importada, energía del tostador, kg tostados y límites de medición.
- `pack_lot`: bolsa, lote, QR, historia aprobada, precio y stock.
- `staff_competency`: módulo, rúbrica, evaluación y plan de mejora.
- `commercial_lead`: negocio, necesidad, consentimiento, fuente, etapa y seguimiento.

### Estados de operación

- Lote verde: received → sampled → approved / hold / rejected → assigned_to_roast.
- Tueste: planned → roasted → resting → quality_pending → released / rework / rejected → packed.
- Producto de carta: draft → needs_validation → approved → available / sold_out → archived.
- Lead: new → consent_verified → qualified → contacted → meeting → sample_or_proposal → won / lost.

### Roles

Tostador, responsable de calidad, formador de barra, gerente de sucursal, responsable editorial/marketing y administrador. Cada rol recibe solo el acceso necesario para sus tareas. Las recetas y curvas completas no deben publicarse en la carta si son información interna.

### Integraciones

WooCommerce para precio/stock/pedido; POS para ventas y ticket; GA4 o analítica equivalente para visitas y eventos; CRM para contactos autorizados; Cropster/Artisan para curvas según compatibilidad; medidores para energía; instrumentos y registros para control de calidad. Debe existir captura manual controlada cuando una integración no esté disponible.