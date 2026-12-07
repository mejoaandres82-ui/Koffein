# Koffein como activo de referencia para NODALTRA

**Fecha:** 2026-12-07  
**Estado:** prototipo preservado; sin comercialización ni despliegue.  
**Restricción operativa:** presupuesto actual cero.

## Decisión principal

Koffein no se está construyendo para vender un plugin de WordPress ni para convertir WordPress en la plataforma definitiva. Se está construyendo y conservando como un caso de referencia: una experiencia premium de descubrimiento, catálogo, contenido, visualización 3D y comercio para una cafetería.

Cuando NODALTRA tenga una base operativa suficiente, podremos retomar este trabajo y convertir sus capacidades genéricas en una vertical reutilizable para restaurantes, cafeterías y otros negocios de alimentos y bebidas.

**WordPress/WooCommerce es únicamente el adaptador y entorno técnico de una iteración del prototipo. No es el producto objetivo, no es una dependencia de NODALTRA y no define su arquitectura futura.**

## Qué tenemos hoy

El repositorio conserva:
- Diseño de experiencia y prototipos de interfaz.
- Catálogo de referencia de Koffein y sus estados de validación.
- Motores de descubrimiento Match y pairing sujeto a aprobación.
- Coffee Lab como modelo de contenido educativo opcional.
- Sistema de favoritos local, limitado al dispositivo.
- Pipeline reproducible de generación de conceptos 3D y utensilios.
- Manifiestos de activos, estados de aprobación y asignaciones producto-utensilio.
- Pruebas automatizadas, documentación técnica y evidencia de GitHub Actions.
- Un adaptador experimental WordPress/WooCommerce que permite ejecutar una versión del flujo, sin convertirlo en el destino comercial.

Los 62 modelos de menú y 29 modelos de vajilla/equipo generados son conceptos y prototipos. Su generación técnica no significa que sean réplicas fieles, estén aprobados por Koffein o estén listos para publicarse.

## Lo que no estamos haciendo ahora

Con presupuesto cero, no vamos a:
- Comercializar o instalar un plugin WordPress como producto.
- Desarrollar una plataforma SaaS paralela a NODALTRA.
- Contratar hosting, bases de datos, APIs, analítica o servicios de pago.
- Construir cuentas, membresías, loyalty, CRM o sincronización multi-dispositivo.
- Simular pagos, pedidos, inventario o integraciones operativas reales.
- Implementar multi-tenancy antes de que exista una base real de NODALTRA.
- Reescribir ahora todo el prototipo para anticipar una arquitectura que todavía no existe.

La prioridad es preservar lo que ya costó trabajo producir, documentar sus límites y evitar que se vuelva irrecuperable.

## Qué puede reutilizar NODALTRA

| Capacidad reusable | Qué conservar | Qué deberá cambiar al integrarla |
|---|---|---|
| Experiencia premium | Navegación, jerarquía, fichas, patrones de interacción y accesibilidad | Aplicar el sistema de diseño y configuración de NODALTRA |
| Catálogo | Taxonomía, estructura de datos, estados de validación y reglas de presentación | Conectar con el catálogo y las variantes autoritativas de NODALTRA |
| Discovery / Match | Motor determinista, reglas explícitas y explicaciones | Leer preferencias y productos desde contratos Core |
| Pairing / Upsell | Registro de reglas aprobadas y validación de elegibilidad | Usar reglas comerciales y ofertas del motor de NODALTRA |
| Product Foundry 3D | Pipeline Blender, manifiestos, checksums, renders y estados de aprobación | Conectar con un registro de media/assets multi-tenant |
| Coffee Lab | Modelo editorial modular, fuentes, filtros y etiquetas de validación | Convertirlo en contenido por tenant y categoría |
| Favoritos | UX y límites locales del prototipo | Sustituir por persistencia real solo cuando exista identidad/backend |
| Eventos de experiencia | Nombres y semántica de eventos | Enviar a la analítica de NODALTRA con consentimiento y minimización de datos |

### Lo que pertenece a Koffein y no debe convertirse automáticamente en Core

La marca, logotipo, fotografías, nombres de productos, recetas, ingredientes, precios, perfiles sensoriales, textos de origen, aprobaciones y datos comerciales de Koffein siguen perteneciendo al contexto de ese negocio. NODALTRA debe reutilizar motores y patrones, no copiar la identidad o los datos privados del tenant a otros restaurantes.

## Contratos que conviene preservar

Al retomar el proyecto, las capacidades deberán depender de contratos de dominio y no de objetos de WordPress. Como referencia futura:

- `TenantContext` y `BranchContext`: negocio y sucursal activos.
- `CatalogProduct`: identidad, categoría, contenido autorizado y estado.
- `ProductVariant`: opciones configurables del producto.
- `CommerceOffer`: precio, moneda, disponibilidad y elegibilidad autoritativos.
- `RecommendationResult`: producto recomendado, alternativas y motivos explícitos.
- `PairingRule`: relación aprobada, responsable, fecha y condiciones.
- `AssetRecord`: URI, formato, checksum, procedencia, licencia y aprobación.
- `ContentEntry`: contenido educativo/editorial con fuentes y estado de validación.
- `ExperienceEvent`: acción, contexto mínimo, consentimiento y versión del esquema.

Los IDs de WordPress/WooCommerce deben quedarse, cuando sean necesarios, dentro del adaptador experimental. No deben convertirse en identificadores del dominio NODALTRA.

**Importante:** estos son contratos objetivo, no interfaces multi-tenant ya implementadas. La extracción deberá realizarse cuando exista el repositorio y la arquitectura real de NODALTRA.

## Ruta realista con presupuesto cero

### Etapa A — Ahora: preservar
1. Mantener el código, manifiestos, modelos y documentación bajo control de GitHub.
2. Mantener tests y workflows que puedan ejecutarse con herramientas disponibles.
3. Etiquetar los datos y recursos no verificados como concepto, demo o por confirmar.
4. Registrar fuente, licencia, checksum y estado de aprobación de cada activo.
5. Evitar nuevas dependencias y servicios de pago.
6. No desplegar ni vender el adaptador WordPress.

### Etapa B — Cuando NODALTRA tenga una base funcional
1. Revisar la arquitectura real de NODALTRA antes de elegir dónde integrar cada capacidad.
2. Identificar los módulos genéricos y extraerlos detrás de interfaces/puertos.
3. Sustituir WooCommerce por los contratos de catálogo, precios, disponibilidad, carrito y pedidos de NODALTRA.
4. Separar configuración del tenant de los motores compartidos.
5. Migrar la experiencia y activos Koffein como tenant piloto, con permisos y datos autorizados.
6. Ejecutar pruebas de regresión contra los flujos operativos de NODALTRA.

### Etapa C — Escalar después de validar el piloto
1. Incorporar un segundo negocio sin copiar código ni datos de Koffein.
2. Probar aislamiento entre tenants y sucursales.
3. Añadir roles/permisos, observabilidad, analítica y persistencia que respondan a necesidades reales.
4. Medir conversión y operación con pedidos reales antes de afirmar impacto comercial.
5. Repetir el proceso de onboarding con proveedores, catálogos y otros componentes del ecosistema NODALTRA.

## Criterio para retomar

El trabajo se retoma cuando NODALTRA ya disponga de contratos estables para tenant/sucursal, catálogo, precios/disponibilidad y pedidos. Antes de eso, lo correcto es mantener Koffein como un prototipo documentado y reproducible, no construir una segunda plataforma.

## Regla de continuidad

No desechar lo construido, no venderlo como un producto WordPress y no fingir que ya es NODALTRA. Preservar hoy; integrar cuando exista la base; escalar únicamente después de validar el primer tenant.
