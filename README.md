# NODALTRA

**Plataforma operativa e inteligencia económica para organizaciones productivas y despachos profesionales.**

Este repositorio concentra el núcleo técnico de NODALTRA y los dominios Agro/Pecuario, Red Económica, Economic Acquisition y Accountant. Se conserva cada producto con límites claros, contratos explícitos y estado operativo verificable.

## Dominios del producto

| Dominio | Código | Estado real |
|---|---|---|
| Agro y pecuario | apps/nodaltra-api/src/agro-economic-intelligence.mjs, agro-livestock-intelligence.mjs, agro-network.mjs; packages/nodaltra-postgres-command-ledger | API, modelos de inteligencia, ingesta de datos oficiales, migraciones y pruebas ya existentes. Requiere cerrar validación operativa, calidad de datos y despliegue controlado. |
| Red Económica | apps/nodaltra-api/src/economic-network.mjs; migraciones económicas del ledger | Base de red transaccional B2B, catálogo, proveedores, pedidos y flujos económicos. No es el mismo producto que el CRM de adquisición. |
| Economic Acquisition OS | products/economic-acquisition-os | Snapshot completo importado: descubrimiento, screening, CRM, conectores Places/Gemini y canal autorizado de Instagram. Requiere credenciales y configuración de proveedores para operación en vivo. |
| Accountant OS | products/accountant-os | Snapshot completo importado: API, portal, onboarding por invitación, referencias documentales administradas por cliente, alertas internas, contratos, especificación v4, migraciones y pruebas. Es una foundation técnica, no un sistema contable completo listo para producción. |
| Plataforma y arquitectura | apps/nodaltra-api, packages/nodaltra-postgres-command-ledger, packages/nodaltra-sync-protocol, docs/NODALTRA_* | Runtime, contratos, persistencia, seguridad, sincronización, backups, arquitectura, rendimiento y plan de ejecución. |

## Oferta comercial inicial

La primera oferta vendible es **NODALTRA Agro Intelligence**: diagnóstico e implementación de inteligencia operativa y económica durante 30 días, con un precio de prueba de MXN $9,900 por unidad productiva. El seguimiento mensual se propone en MXN $4,900 por unidad. El alcance, aceptación, exclusiones y precios piloto están definidos en [docs/COMMERCIAL_OFFER_FIRST_CLIENT.md](docs/COMMERCIAL_OFFER_FIRST_CLIENT.md). Son hipótesis comerciales que deben validarse con contratos, no tarifas de mercado demostradas.

## Arquitectura y estado consolidado

- [Mapa de consolidación, límites de dominio y estado real](docs/NODALTRA_REPOSITORY_CONSOLIDATION.md)
- [Manifiesto de importación, commits de origen y hashes](docs/IMPORT_MANIFEST.json)
- [Arquitectura empresarial](docs/NODALTRA_ENTERPRISE_ARCHITECTURE_BLUEPRINT.md)
- [Análisis de brechas de ejecución](docs/NODALTRA_EXECUTION_GAP_ANALYSIS.md)
- [Inteligencia económica agropecuaria oficial](docs/NODALTRA_AGRO_OFFICIAL_ECONOMIC_INTELLIGENCE.md)
- [Inteligencia pecuaria](docs/NODALTRA_AGRO_LIVESTOCK_INTELLIGENCE.md)
- [Canal de datos agropecuarios](docs/NODALTRA_AGRO_LIVESTOCK_DATA_PIPELINE.md)
- [Red económica B2B](docs/NODALTRA_ECONOMIC_NETWORK.md)

## Accountant: límites de confianza y datos

Accountant conserva el modelo sin almacenamiento obligatorio: los documentos permanecen en el proveedor del cliente y el sistema guarda referencias/metadatos con aislamiento y permisos. R2 está fuera del alcance activo. La integración Agro → Accountant recibe eventos idempotentes en estado de borrador; no crea asientos ni tratamiento fiscal automático. No cargar información real hasta completar las puertas de identidad, base dedicada, privacidad, permisos, recuperación y release indicadas en products/accountant-os.

## Validación

El workflow raíz [.github/workflows/nodaltra-imported-products.yml](.github/workflows/nodaltra-imported-products.yml) activa pruebas de Economic Acquisition, typecheck/pruebas de la API Accountant, build/typecheck del portal, validación de especificaciones y pruebas PostgreSQL 17. Los despliegues siguen siendo manuales y separados de los checks de CI.

Comandos principales:
- Economic Acquisition: instalar dependencias y ejecutar npm test desde products/economic-acquisition-os.
- Accountant API: instalar dependencias, npm run typecheck y npm test desde products/accountant-os/apps/api.
- Accountant Portal: instalar dependencias, npm run typecheck y npm run build desde products/accountant-os/apps/portal.
- Accountant PostgreSQL: consultar el job accountant-postgres del workflow raíz para migraciones y pruebas aisladas.

## Alcance excluido

La vertical de restaurantes/Restaurant OS permanece fuera del alcance activo de NODALTRA y no debe desplegarse, demostrarse ni incluirse en propuestas comerciales. Los artefactos históricos de Koffein se conservan por compatibilidad y trazabilidad; el README anterior está archivado en docs/archive/KOFFEIN_README_PRE_NODALTRA_CONSOLIDATION.md.

## Importación y procedencia

Se importaron 23 archivos de Economic Acquisition OS y 114 de Accountant OS. Los 137 hashes de blob coinciden con los repositorios fuente. Las rutas y commits originales están registrados en docs/IMPORT_MANIFEST.json. La importación no crea secretos, bindings, bases de datos, ni despliegues.

## NODALTRA — plataforma empresarial independiente

NODALTRA es una plataforma independiente del ecosistema comercial de Koffein. Este repositorio conserva ambos proyectos, pero las aplicaciones, datos, credenciales y despliegues de cada uno deben permanecer separados.

| Dominio | Código | Alcance incorporado |
|---|---|---|
| Agro y red B2B | `apps/nodaltra-api/`, `packages/nodaltra-postgres-command-ledger/`, `packages/nodaltra-business-models/` | Inteligencia económica agropecuaria, datos oficiales, productores, unidades productivas, lotes, mermas, calidad, trazabilidad, oferta/demanda y reservas. |
| Economic Acquisition | `modules/economic-acquisition/` | Descubrimiento comercial, revisión humana y CRM de organizaciones; no inventa prospectos ni persiste datos de Places fuera de sus políticas. |
| Accounting OS | `modules/accounting/` | API y portal, referencias documentales administradas por el cliente, onboarding documental, controles, especificaciones y migraciones. |

**Estado de lanzamiento:** la consolidación de código y sus pruebas de CI no equivalen a despliegue ni a autorización para usar datos reales. Accounting no requiere R2: el modo incorporado registra referencias y metadatos mientras los archivos permanecen en el proveedor del cliente. PostgreSQL dedicado, Hyperdrive y OIDC reales siguen siendo puertas de despliegue.

La vertical de restaurantes/Restaurant OS de NODALTRA permanece fuera del alcance activo. No se incorpora ni reactiva ningún flujo de POS, cocina, menú o gestión de restaurantes dentro de NODALTRA. Koffein sigue siendo un proyecto de cliente independiente, no una vertical de NODALTRA.
