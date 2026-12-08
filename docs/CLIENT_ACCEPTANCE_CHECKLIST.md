# Checklist de aceptación del cliente — Koffein 0.3.5

Este checklist convierte el release técnico 0.3.5 en una entrega comercial aceptable. La aceptación se firma después de completar el staging; los checks técnicos de GitHub no sustituyen la revisión del negocio.

## A. Marca y contenido
- [ ] Logo oficial correcto, sin recreación por IA.
- [ ] Nombre, ubicación, horarios, teléfono y enlaces confirmados.
- [ ] Mensaje de portada y claims aprobados por Koffein.
- [ ] Historia de tostador eléctrico/paneles solares confirmada antes de publicación.
- [ ] Textos descriptivos y tono comercial aprobados.

## B. Catálogo
- [ ] Los 62 registros están conciliados contra la carta vigente.
- [ ] Cada producto tiene ID/SKU WooCommerce exacto o estado explícito de no compra web.
- [ ] Precios transcritos en conflicto fueron resueltos por Koffein; WooCommerce prevalece para precio vivo.
- [ ] Variantes, tamaños, moneda, stock y disponibilidad confirmados.
- [ ] Nombres ilegibles y campos pendientes fueron resueltos o se muestran como pendientes.
- [ ] Ingredientes, alérgenos y contaminación cruzada fueron revisados por el negocio.
- [ ] No se inventó el nombre del smoothie pendiente, atribución de precio, receta o topping.

## C. Modelos e imágenes
- [ ] Cada concepto 3D que se muestre conserva la etiqueta “MODELO 3D CONCEPTUAL · PRESENTACIÓN POR VALIDAR” hasta aprobación.
- [ ] La imagen no se presenta como foto documental si fue generada.
- [ ] Revisión de identidad, proporción, receta, porción, vaso y emplatado.
- [ ] Los 29 modelos de serviceware se describen como prototipos hasta revisión visual, ergonómica y material.
- [ ] Ningún activo entra al manifest aprobado sin evidencia y aprobación humana.

## D. Descubrimiento, contenido y recomendaciones
- [ ] Koffein Match solo recomienda por categorías/atributos explícitos del menú.
- [ ] Smart Pairing permanece vacío hasta que Koffein apruebe una regla específica.
- [ ] Coffee Lab es opcional y no bloquea pedido ni checkout.
- [ ] Recetas, proporciones, CVA, Agtron y datos de agua no se presentan como mediciones propias si no existen.
- [ ] Flavor Intelligence permanece en I+D hasta realizar pruebas sensoriales y aprobar recetas.

## E. Comercio
- [ ] Store API devuelve precio actual, stock y estado de compra.
- [ ] Ningún producto sin mapeo exacto se puede añadir al carrito.
- [ ] Los productos variables dirigen a la ficha WooCommerce para elegir variación.
- [ ] Prueba de añadir, actualizar y quitar artículos.
- [ ] Nonce/Cart Token y expiración de sesión verificados.
- [ ] Prueba de checkout y pago sandbox completada.
- [ ] Pedido de prueba aparece en WooCommerce y el estado se confirma correctamente.
- [ ] Doble clic, reintento de red, sesión caducada y fallos de API probados.

## F. Accesibilidad, privacidad y rendimiento
- [ ] Prueba en teléfonos reales y desktop.
- [ ] Navegación por teclado, foco visible, diálogos y cierre con Escape.
- [ ] Contraste y lectura de precios/nombres revisados.
- [ ] prefers-reduced-motion funciona.
- [ ] Imágenes responsivas, lazy loading y fallback 2D revisados.
- [ ] HTTPS, CSP, CDN, caché y disponibilidad de model-viewer probados.
- [ ] Consentimiento externo denegado por defecto y revocable.
- [ ] Aviso de privacidad y tratamiento de datos revisados.
- [ ] No se almacenan claves privadas, información de pago ni datos personales en localStorage.

## G. FloCafe Supply Bridge
- [ ] FloCafe está actualizado a la versión con migración v141 y existe respaldo previo verificable.
- [ ] Integration API habilitada explícitamente; Demo Mode desactivado.
- [ ] API key dedicada creada con scope mínimo supplies:write y guardada fuera de código/logs.
- [ ] WordPress alcanza FloCafe por HTTPS estable; el puerto 3001 no está expuesto directamente a Internet.
- [ ] Insumo de staging identificado por ID y unidad base exactos.
- [ ] Recepción de prueba actualiza stock y crea un solo movimiento/auditoría.
- [ ] Replay de la misma referencia no duplica el movimiento.
- [ ] Mismo Idempotency-Key con payload distinto devuelve 409 y no muta stock.
- [ ] Devolución válida actualiza el stock y conserva el crédito como evidencia de auditoría.
- [ ] Fallo temporal/429/5xx reintenta con el payload y clave originales.
- [ ] Conciliación física de stock documentada.
- [ ] El operador sabe revocar la API key y deshabilitar el bridge.

## H. Aceptación y publicación
- [ ] QA funcional firmado por el responsable técnico.
- [ ] Catálogo y activos aprobados por el responsable de Koffein.
- [ ] Pedido de prueba validado por el negocio.
- [ ] Errores críticos resueltos.
- [ ] Backups y procedimiento de rollback revisados.
- [ ] Aprobación expresa por escrito para publicar en producción.

**Criterio de aprobación:** todas las casillas A–H deben completarse o documentarse como excepción firmada. Si hay un bloqueo de precio, alérgeno, SKU, pago, privacidad, inventario o exactitud de producto, no se publica el flujo afectado.
