# Koffein Premium Digital Experience — propuesta de piloto comercial

**Producto:** experiencia digital premium de menú y descubrimiento para cafeterías.  
**Caso inicial:** Koffein — Casa Tostadora, Querétaro.  
**Release técnico:** adaptador experimental 0.3.4.  
**Modalidad recomendada:** implementación personalizada y acompañada; no venta de un plugin autoinstalable ni de un SaaS multi-tenant.

## 1. Qué se ofrece

Una experiencia digital de marca que convierte la carta en un recorrido visual y comercial: el visitante descubre productos, entiende sus diferencias, consulta precio y disponibilidad desde la tienda conectada y continúa al proceso de pedido existente.

La propuesta se comercializa como un **piloto de implementación**, con configuración, conciliación de catálogo, integración en staging, aprobación del negocio y validación de compra. El ZIP del plugin es un artefacto técnico de ese piloto, no una licencia autónoma lista para instalar en cualquier sitio.

## 2. Alcance incluido en el candidato actual

- Identidad visual Koffein: espresso oscuro, marfil cálido, cobre y lenguaje editorial.
- Navegación en cuatro segmentos: Bebidas, Alimentos, Café en grano y Extras.
- Catálogo transcrito de 62 registros con procedencia y conflictos conservados.
- Búsqueda, subcategorías, ficha de producto y estados de disponibilidad.
- Adaptador WooCommerce Store API: fuente de verdad para precio vivo, stock, variantes, carrito y checkout dentro de esta implementación.
- 62 visualizaciones GLB conceptuales y posters; deben conservar la etiqueta de presentación por validar.
- 29 modelos de utensilios/equipo y sus renders de estudio, como prototipos visuales.
- Koffein Match: recomendaciones deterministas basadas en categorías explícitas del menú.
- Smart Pairing: motor presente, pero registro de relaciones aprobado vacío por defecto.
- Coffee Lab opcional: 27 fichas educativas, tres cafés de origen y tres conceptos técnicos; recetas y mediciones pendientes se muestran como simulación/por confirmar.
- Favoritos locales por dispositivo, sin cuenta ni sincronización.
- Motion progresivo, controles de accesibilidad y respeto a prefers-reduced-motion.
- Eventos de analítica locales; envío remoto a dataLayer solo después de consentimiento del sitio.

## 3. Beneficio comercial que se puede comunicar

La experiencia está diseñada para:
- reducir fricción al explorar una carta amplia;
- dar visibilidad a los productos y sus precios;
- contextualizar el valor del café de especialidad y del trabajo de tueste;
- facilitar la selección y el paso al carrito de la tienda existente;
- habilitar futuras pruebas de productos destacados, métodos, cafés de origen y acompañamientos.

Estas son **capacidades e hipótesis de conversión**, no resultados medidos. No afirmar todavía que aumenta ventas, ticket promedio, retención o preferencia. Esas afirmaciones requieren datos reales, línea base y experimentos.

## 4. Fases del piloto

### A. Descubrimiento y conciliación
Confirmar sucursal, dominio, carta actual, productos WooCommerce, variaciones, precio, stock, métodos de pago y retiro/envío. Entregar matriz de 62 registros conciliados y lista de excepciones.

### B. Configuración en staging
Instalar la versión 0.3.4 en un entorno HTTPS de prueba, configurar el shortcode, URLs de tienda/carrito/checkout/contacto y validar el tema, caché, CDN, WAF y Content Security Policy.

### C. Aprobación de marca y activos
Koffein revisa textos, claims, imágenes, conceptos 3D, prototipos de vajilla, Coffee Lab, ingredientes y alérgenos. Los activos no aprobados permanecen etiquetados como concepto o se ocultan.

### D. QA comercial
Probar navegación móvil/desktop, SKU exacto, variaciones, precio vivo, stock, carrito, Nonce/Cart Token, checkout, pago de prueba, confirmación de pedido, errores de red y reintentos.

### E. Aceptación y publicación
Publicar solo después de la aprobación escrita del negocio, validación del flujo de pedido y plan de reversión. La publicación no está incluida como hecho ya realizado en este release candidate.

## 5. Qué recibe el cliente

1. Instalación/configuración del piloto en staging.
2. Menú digital con la identidad aprobada.
3. Matriz de catálogo y excepciones resueltas.
4. Inventario de visualizaciones conceptuales y activos aprobados.
5. Evidencia de pruebas funcionales y de pedido.
6. Guía breve de operación, actualización de catálogo y reversión.
7. Propuesta separada de soporte/optimización posterior, si se contrata.

## 6. Insumos que debe aportar Koffein

- Acceso limitado a WordPress/WooCommerce de staging HTTPS y persona técnica de contacto.
- Catálogo actual con ID, SKU, variaciones, precios, stock y permalink.
- Confirmación de métodos de pago, impuestos, retiro, entrega y comportamiento del checkout.
- Carta vigente aprobada; nombres, tamaños, ingredientes, alérgenos y disponibilidad.
- Fotografías reales y referencias de productos/utensilios cuando se requiera fidelidad visual.
- Logotipo oficial, lineamientos y aprobación de claims (incluida la historia de paneles solares).
- Administrador de consentimiento/cookies, aviso de privacidad y política de analítica.
- Responsable de aceptación comercial y responsable de pruebas de pedido.

## 7. Exclusiones explícitas

No incluye ni representa actualmente:
- producto SaaS multi-tenant, cuentas de cliente, CRM, loyalty o sincronización multi-dispositivo;
- inventario operativo, recetas de producción, compras, cocina, personal ni delivery de NODALTRA;
- integración con POS, pagos o pedidos ya validados en producción;
- prueba de aumento de ventas o retorno de inversión;
- 62 réplicas fotográficas exactas o 29 piezas de vajilla físicamente aprobadas;
- aprobación automática de pairings o publicación de ingredientes no confirmados;
- integración del Flavor Intelligence científico como motor en producción;
- la fábrica replica-first de PR #14, que permanece en una rama R&D separada por un fallo de QA MikkTSpace pendiente de resolver.

## 8. Modelo comercial a cotizar

Cotizar como servicio de implementación por alcance, con hitos de aceptación. El precio final debe calcularse después de conciliar el catálogo, revisar accesos, determinar trabajo de configuración y validar el estado real de WooCommerce.

Opcionales que pueden cotizarse por separado:
- producción/ajuste de fotografías y modelos 3D aprobados;
- carga y actualización continua del catálogo;
- soporte, monitoreo y mantenimiento;
- nuevas campañas, colecciones estacionales y pruebas de conversión.

No fijar un fee mensual ni prometer un incremento de ventas antes de medir el coste de operación, la línea base y el valor entregado.

## 9. Estado de venta

**Apto para presentar y vender como piloto técnico de implementación supervisada**, sujeto a staging y aceptación.  
**No apto para vender como plugin autoinstalable, producto SaaS ni experiencia de producción ya validada.**

Esta distinción protege al cliente y evita prometer funciones o resultados que no se han probado.
