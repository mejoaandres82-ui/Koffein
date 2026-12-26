# NODALTRA Acompaña — especificación funcional y técnica

**Estado:** primera entrega de desarrollo en rama feat/nodaltra-acompana-field-guidance.  
**Fecha:** 26 de diciembre de 2026.  
**Alcance:** experiencia guiada de baja fricción para productores y trabajadores de campo; no incluye contratación ni ejecución de operaciones comerciales.

## 1. Objetivo de producto

NODALTRA Acompaña reduce la necesidad de que una persona conozca términos de software o recuerde dónde se encuentra cada función. La persona debe poder comenzar desde una tarea cotidiana, recibir una explicación breve, completar un dato a la vez y revisar lo que compartirá.

Principio rector: **la plataforma debe acompañar el trabajo de la persona; la persona no debe aprender primero a operar una plataforma empresarial.**

No se debe inferir baja capacidad técnica por edad, ocupación, región o escolaridad. La interfaz ofrece ayuda multimodal a todas las personas y permite avanzar sin ella.

## 2. Rutas y separación de experiencias

- **/**: consola operativa existente para usuarios que administran la organización.
- **/campo**: experiencia móvil simplificada para usuarios de campo.
- Ambas rutas usan el mismo Worker, origen, cookies de sesión, Supabase Auth, scopes multiempresa y PostgreSQL.
- La ruta de campo se carga como módulo independiente; no modifica la navegación ni el estilo de la consola administrativa.
- La selección de organización/sucursal se resuelve con los scopes devueltos por /api/auth/me. Los scopes se autorizan en servidor; localStorage solo conserva una preferencia de selección.

## 3. Principios de interacción

1. Una tarea por pantalla y una pregunta por paso.
2. Lenguaje cotidiano, frases cortas y ejemplos concretos.
3. Botones y controles grandes, contraste suficiente, foco visible y estados claros.
4. Explicación escrita disponible en cada paso; audio opcional cuando el navegador lo soporte.
5. El usuario puede avanzar, volver, omitir datos opcionales o guardar para después.
6. Antes de enviar, mostrar un resumen y solicitar consentimiento explícito.
7. No castigar errores: explicar qué falta y permitir corregir.
8. No depender exclusivamente de voz, color, iconos o escritura.
9. No mostrar módulos que el usuario no pueda utilizar ni afirmar que una solicitud ya es una operación confirmada.
10. Proporcionar una salida visible hacia ayuda humana o contacto organizacional cuando se implemente ese canal.

## 4. Flujos incluidos

| Tipo interno | Nombre mostrado | Datos guiados |
|---|---|---|
| sale_request | Quiero vender | Producto, cantidad, unidad, municipio y detalle opcional |
| production_record | Compartir producción para revisión | Producto, cantidad, unidad, municipio, fecha y detalle opcional |
| transport_request | Necesito transporte | Producto, cantidad, unidad, municipio de origen/destino, fecha y detalle opcional |
| support_request | Necesito ayuda | Tema y explicación opcional |

Las cantidades son positivas y las unidades se limitan a kg, tonelada, costal, caja, cabeza, litro, pieza u otro. La primera versión permite solicitudes parciales; no inventa el dato faltante.

La entrada de texto libre y dictado solo selecciona uno de estos flujos mediante reglas locales simples. No constituye una conversación generativa ni un agente LLM.

## 5. Guía en pantalla y voz

- Cada paso tiene etiqueta, explicación y control de entrada.
- «Muéstrame dónde tocar» desplaza el viewport al control y resalta su contorno.
- «Escuchar explicación» usa SpeechSynthesis del navegador con idioma es-MX cuando esté disponible.
- «Dictar respuesta» y el micrófono de la pantalla inicial usan Web Speech Recognition cuando exista en el navegador y el usuario lo active.
- La política HTTP permite micrófono solo para el mismo origen; cámara y geolocalización permanecen deshabilitadas.
- La disponibilidad, reconocimiento y procesamiento de voz dependen del navegador y del proveedor que este utilice. NODALTRA no almacena grabaciones en esta versión. La transcripción resultante se muestra para que la persona la revise antes de continuar.
- Si la función no está disponible o falla, la persona conserva el camino de botones y teclado.

## 6. Persistencia local y conectividad

- Los borradores se guardan en localStorage, limitados por usuario, organización y sucursal del navegador.
- El borrador no se sincroniza a servidor hasta que la persona envía la solicitud.
- Los borradores no están cifrados por esta aplicación y podrían ser visibles para otra persona que use el mismo perfil del navegador; no se deben usar como almacén de datos sensibles ni en equipos compartidos sin protección.
- El envío requiere conexión. Un fallo de red conserva el borrador local.
- Esta entrega no promete funcionamiento offline integral ni sincronización diferida automática.

## 7. Contrato API y autorización

### POST /api/field/intakes

Requiere:
- Sesión autenticada válida.
- Origin exactamente permitido por APP_ORIGIN.
- Scope de organización y sucursal seleccionado.
- Permiso específico field.intake.submit. La migración crea el rol Productor con solo ese permiso y agrega el permiso de envío a los roles owner/manager existentes. Las invitaciones Productor abren `/campo` directamente y caducan a los siete días; el destinatario debe tener una cuenta Supabase con correo verificado. El sistema genera el enlace para que el responsable lo comparta, pero aún no crea ni envía automáticamente cuentas.
- Rate limit de mutaciones existente de Cloudflare.

El cuerpo acepta únicamente intakeId, intakeType y los campos de datos propios del flujo. El servidor:
- valida UUID, tipos, cadenas, límites de tamaño, unidades, cantidades y fechas;
- descarta propiedades desconocidas;
- obtiene identidad del JWT y scope seleccionado mediante authorizeScope;
- no confía en tenant, sucursal o usuario enviados en el JSON;
- inserta con parámetros SQL y devuelve un recibo;
- utiliza el folio generado por el cliente como clave idempotente, acotada por tenant y sucursal; una colisión perteneciente a otra cuenta responde conflicto sin revelar el registro.

El endpoint GET /api/field/intakes requiere team.manage y devuelve como máximo 100 solicitudes de la organización/sucursal activa. La consola administrativa muestra esta bandeja y el correo de contacto autorizado. RLS permite lectura al creador de cada solicitud y a miembros con team.manage dentro del tenant/sucursal; por ello, un operador sin team.manage no puede consultar solicitudes ajenas. No hay endpoint de cambio de estado en esta entrega. Los registros aceptados quedan con estado inicial received.

## 8. Persistencia PostgreSQL y aislamiento

Migración: 034_field_assistance_intakes.sql.  
Tabla: public.nodaltra_field_intakes.

Controles:
- clave primaria por tenant, sucursal y folio;
- FK hacia la sucursal de la organización;
- payload JSONB de objeto y máximo 12 KB;
- RLS habilitado y FORCE ROW LEVEL SECURITY;
- política de inserción que limita el registro al tenant, sucursal y usuario establecidos en la transacción y exige field.intake.submit;
- política de lectura que permite al creador ver sus registros y a usuarios con team.manage leer las solicitudes de su alcance;
- nodaltra_app recibe solo SELECT e INSERT;
- sin privilegios runtime de UPDATE o DELETE;
- PUBLIC, anon, authenticated y service_role no reciben privilegios sobre la tabla.

El estado reservado en el esquema permite definir una gestión futura; no se expone una función para cambiarlo durante esta primera etapa.

## 9. Límites de seguridad y honestidad comercial

Acompaña no hace ninguna de las siguientes cosas:
- no publica productos en un catálogo público o marketplace;
- no declara que existe un comprador;
- no cotiza ni garantiza precio;
- no acepta ofertas, contratos ni pedidos;
- no contrata ni despacha transporte;
- no autoriza pagos, movimientos financieros o compromisos;
- no solicita contraseñas, tarjetas, cuentas bancarias ni identificaciones oficiales;
- no tiene acceso SQL libre ni ejecuta código propuesto por el usuario;
- no carga fotografías/documentos todavía;
- no sustituye asesoría agronómica, veterinaria, jurídica o financiera.

La pantalla de confirmación aclara que el envío es una solicitud para revisión y seguimiento, no una operación finalizada. El consentimiento identifica expresamente que también se comparte el nombre y correo verificado de la cuenta con el equipo de la organización.

## 10. Evolución prevista de agentes

La primera entrega es un motor determinista de orientación. La evolución hacia agentes debe ser por capas:

1. **Guía de interfaz:** navegación, resaltado y explicación contextual.
2. **Comprensión de intención:** clasificar solicitudes en flujos permitidos, pedir aclaración y detectar datos faltantes.
3. **Especialistas de dominio:** agropecuario, comercial, logístico y ayuda operativa, siempre sujetos a contratos.
4. **Herramientas autorizadas:** catálogo y funciones de dominio por API, con RBAC, validación y auditoría.
5. **Modelo conversacional opcional:** adaptador desacoplado del proveedor, con presupuesto, límites, redacción de PII y evaluación de respuestas.
6. **Escalamiento humano:** transferir casos ambiguos, sensibles o fuera del alcance a un responsable identificado.

El modelo nunca será fuente de verdad ni podrá acceder directamente a la base de datos. Las acciones sensibles seguirán requiriendo confirmación humana explícita.

## 11. Pruebas y criterios de aceptación

### Pruebas automatizadas incluidas
- validación de tipos, UUID, unidades, cantidades, fechas y tamaño;
- normalización de cadenas y descarte de atributos no autorizados;
- almacenamiento SQL parametrizado, folios idempotentes y conflictos;
- rate limiting de la ruta de escritura;
- verificación de sintaxis del módulo de validación;
- build de Worker y presupuesto de assets a través del workflow existente.

### Pruebas manuales requeridas antes del piloto
1. Abrir /campo con sesión activa y sin sesión.
2. Enviar una solicitud y verificar que su nombre/correo aparecen solo para el equipo con team.manage.
3. Verificar que un operador con operations.manage pero sin team.manage no puede consultar la bandeja ni leer solicitudes ajenas.
4. Verificar que un gerente con team.manage solo ve solicitudes de su tenant y sucursal.
5. Iniciar sesión y seleccionar scope si existe más de una organización/sucursal.
6. Completar cada uno de los cuatro flujos; comprobar los campos requeridos y opcionales.
7. Volver, continuar, omitir, guardar y reanudar un borrador.
8. Probar VoiceOver/TalkBack o lector de pantalla, navegación por teclado y zoom del navegador.
9. Verificar el comportamiento sin micrófono, micrófono denegado y navegador sin Web Speech.
10. Desconectar Internet durante el envío y confirmar que el borrador permanece.
11. Enviar con consentimiento y verificar un único registro, estado received, y ausencia de publicación/orden/transporte.
12. Intentar acceder con una membresía sin field.intake.submit; el rol Productor no debe recibir permisos administrativos.
13. Intentar lectura/escritura cruzada con usuarios, organizaciones y sucursales distintas; verificar RLS en PostgreSQL de prueba.

### Validación de campo
Probar con personas de distintas edades, comunidades y niveles de experiencia digital. Medir finalización sin ayuda externa, errores por paso, tiempo, abandonos, comprensión del recibo y preferencia de voz/texto/botones. Las metas iniciales (por ejemplo, 80% de finalización) deben tratarse como hipótesis de piloto, no como resultados ya medidos.

## 12. Despliegue y estado

- Trabajo aislado en feat/nodaltra-acompana-field-guidance.
- La migración 034 debe pasar el workflow de integración PostgreSQL antes de considerarse válida.
- La rama no debe desplegar automáticamente a producción.
- No se declara aplicado el esquema en Supabase ni publicado el Worker hasta ejecutar un despliegue manual aprobado y pruebas contra un entorno separado.
- La entrega no se considera lista para piloto hasta validar autorización real, aislamiento RLS, restauración, usabilidad y canal de seguimiento de solicitudes.
