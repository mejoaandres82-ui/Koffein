# Koffein — roadmap de preservación y reutilización

## Fase actual — preservar con presupuesto cero

- Mantener el repositorio y la rama de integración en GitHub.
- Conservar los prototipos, los motores, el catálogo y los manifiestos.
- Mantener los tests disponibles y los workflows de validación.
- Mantener etiquetas DEMO, SIMULACIÓN, CONCEPTO, PROTOTIPO y POR CONFIRMAR cuando correspondan.
- Registrar procedencia, licencia, checksum y estado de aprobación para los activos.
- Documentar qué partes están acopladas a WordPress/WooCommerce.
- No instalar ni vender el plugin WordPress.
- No contratar backend, hosting, bases de datos, analítica o servicios externos.
- No implementar multi-tenant, CRM, cuentas, pagos, loyalty o inventario ficticios.

## Fase de demostración — solo cuando sea útil y sin coste adicional

- Mantener una ruta demostrativa estática/local que pueda abrirse sin cuentas ni servicios de pago, siempre que el repositorio permita hacerlo de forma fiel.
- Etiquetar cualquier catálogo o dato simulado.
- Probar experiencia, responsive, accesibilidad y rendimiento con las herramientas ya disponibles.
- No presentar una demo estática como comercio real ni como operación conectada.

## Fase de integración — cuando NODALTRA tenga una base real

Antes de portar código, revisar la arquitectura existente de NODALTRA y sus contratos. No construir una arquitectura paralela.

- Definir tenant/sucursal y permisos según el modelo real de NODALTRA.
- Integrar el catálogo a la fuente autoritativa de NODALTRA.
- Sustituir la dependencia Store API por contratos de precio, disponibilidad, carrito y pedidos.
- Extraer Match y Pairing como políticas puras con entradas/salidas de dominio.
- Adaptar el registro de assets 3D a almacenamiento y aprobación por tenant.
- Separar el contenido de Koffein como configuración/datos de ese tenant.
- Conectar eventos a la analítica de NODALTRA solo con consentimiento y minimización.
- Ejecutar pruebas de regresión de la experiencia y de la operación.

## Fase de escala — después de validar Koffein

- Incorporar un segundo negocio sin copiar código ni datos de Koffein.
- Verificar aislamiento de tenants/sucursales y roles.
- Añadir persistencia, CRM o loyalty únicamente cuando haya un caso de uso real.
- Medir pedidos y comportamiento con datos reales antes de afirmar incremento de ventas.
- Construir onboarding repetible para restaurantes, cafeterías y proveedores.

## Criterio de prioridad

La prioridad presente es preservar el valor ya producido sin crear costes ni deuda prematura. La prioridad futura será integrarlo en NODALTRA, no vender WordPress ni desarrollar un segundo SaaS.
