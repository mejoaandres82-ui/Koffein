# Koffein — auditoría de seguridad y privacidad

**Alcance:** repositorio y plugin candidato; no es una auditoría de producción ni pentest.

## Controles presentes

- El plugin sale pronto si WordPress no está cargado.
- No se encontraron claves administrativas WooCommerce en el código revisado; el workflow V14 incluye un grep de secretos.
- Comercio de navegador utiliza Store API, sesión same-origin y Nonce/Cart-Token.
- No se exponen REST consumer credentials.
- Los modelos 3D públicos usan manifest específico con aprobación humana, checksum y origen.
- El visor de assets conceptuales y serviceware restringe URLs al mismo origen y a la ruta de activos prevista.
- dataLayer remoto requiere KOFFEIN_ANALYTICS_CONSENT === true; el plugin no concede consentimiento.
- La interfaz de búsqueda envía longitud de consulta, no el texto.
- Favoritos locales solo almacenan slugs de producto validados en `localStorage` (máximo 100); no guardan identidad, contacto ni pedidos y no se sincronizan con servidor.
- Si `localStorage` está bloqueado/corrupto, Favorites opera en memoria de la sesión; el UI no promete persistencia entre sesiones.
- El HTML dinámico usa escapeHtml para valores de catálogo y botones con estados de interacción.

## Favoritos locales (0.3.3)

- Solo se almacena una lista de slugs validados bajo `kcx:favorites:v1` en Web Storage; límite de 100.
- No se almacenan datos personales, contacto, historial de pedidos ni precios.
- El estado no se sincroniza a servidor ni entre dispositivos.
- Si el navegador bloquea o rechaza almacenamiento, la lista vive solo en memoria de la sesión.
- Los eventos de favoritos no se reenvían a dataLayer hasta que la capa de consentimiento lo permita.

## Riesgos pendientes

1. **Dependencia CDN:** model-viewer 4.4.0 se carga desde Google CDN; revisar CSP, disponibilidad, Subresource Integrity o vendorización.
2. **Staging no probado:** no se han verificado WordPress, WooCommerce, theme, WAF, cache, CSP ni configuración de cookies real.
3. **Flujo de pago:** no hay una compra staging confirmada ni validación del webhook/proveedor.
4. **Duplicación de add-to-cart:** hay bloqueo de UI por producto, pero no una clave de idempotencia de backend para órdenes.
5. **Analítica:** el CMP debe proporcionar consentimiento válido; no hay colector ni retención implementados.
6. **GLB:** checksum/estructura no implica aprobación comercial o exactitud del producto.
7. **Datos de comida:** ingredientes/allergens del menú transcrito requieren reconciliación; no convertir datos pendientes en orientación de seguridad alimentaria.
8. **Privacidad:** revisar aviso, cookie consent, periodos de retención y encargados antes de activar medición externa.

## Secretos y entornos

No almacenar claves privadas, secretos de pago ni tokens personales en GitHub ni localStorage. Usar GitHub Secrets/Environment para CI cuando una integración externa lo requiera. Mantener staging/prod con claves y datos separados.

## Revisión antes de lanzamiento

- HTTPS y cookies seguras.
- Nonce/Cart Token correctos y expiración.
- CORS/origin allowlist, si se introduce origen separado.
- CSP y políticas de scripts/iframes.
- Permisos WordPress mínimos.
- Validación server-side de precios/variaciones.
- Prueba de doble clic, reintento de red y carrito concurrente.
- Proveedor de pagos sandbox y verificación de pedido confirmado.
- CMP y pruebas de consentimiento/revocación.
- Logs sin datos de clientes o secretos.

## Estado

No se detectó una razón para incorporar llaves REST administrativas al frontend. Aun así, no se declara seguro en producción hasta completar staging, revisión de privacidad y prueba de pagos.
