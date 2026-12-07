# Koffein — Customer Experience, Favoritos y Retención

## Estado actual

El plugin 0.3.3 añade Favoritos como una pequeña función de retorno que no depende de cuentas, backend, CRM ni WooCommerce.

- La persona guarda o quita un producto desde su tarjeta o su ficha.
- Existe un filtro Favoritos dentro del catálogo.
- El navegador conserva una lista acotada de hasta 100 slugs de producto en \`localStorage\`.
- Solo se escribe el identificador de catálogo (slug), no el nombre, precio, cliente, correo, teléfono, pedido ni preferencias sensibles.
- La UI informa cuando los favoritos no pueden persistirse y usa memoria de sesión.
- La función no consulta ni modifica carrito, inventario, checkout, cuentas ni pagos.

## Qué no es

Favoritos locales NO son:
- Membership ni Koffein Regulars.
- Puntos, recompensas o saldos.
- Historial de compras o lista de productos adquiridos.
- CRM ni perfil de cliente.
- Sincronización entre móvil y escritorio.
- Señal probada de retención o recompra.

No deben presentarse al cliente como cuenta o respaldo en la nube.

## Contrato técnico

Archivo: \`assets/kcx-favorites.js\`

- Clave: \`kcx:favorites:v1\`.
- Máximo: 100 slugs.
- Validación: patrón alfanumérico con guion/guion bajo, 1 a 80 caracteres.
- Dedupe al cargar y al guardar.
- API: \`getAll\`, \`count\`, \`has\`, \`isPersistent\`, \`toggle\`, \`clear\`.
- El almacenamiento está detrás de un adapter compatible con Web Storage para que pueda probarse sin navegador.
- Un almacenamiento bloqueado, corrupto o lleno no bloquea el menú; queda en memoria de sesión.
- El evento \`favorite_changed\` se mantiene local y solo se reenvía a dataLayer si el consentimiento existente está activo.

## Criterios de aceptación

1. Favorito válido se guarda.
2. Segundo clic elimina sin duplicados.
3. Se filtran productos guardados solo contra el catálogo vigente en memoria.
4. Si el slug ya no existe en el catálogo actual, no se inventa una ficha; se omite.
5. No hay campos de identidad o contacto dentro del payload guardado.
6. Límite de 100 produce aviso explícito y no un falso evento de eliminación.
7. El flujo de carrito y compra permanece sin cambios.

## Evolución futura (no implementada)

Una lista sincronizada entre dispositivos requeriría decisión comercial, autenticación, backend, política de privacidad, retención y mecanismos de borrado. No debe añadirse antes de demostrar que Koffein necesita esa complejidad.

Koffein Regulars / Loyalty sería otro dominio: ledger de puntos transaccional, reglas versionadas, caducidad, auditoría y reversos. Los favoritos locales no deben convertirse en un saldo ficticio.

## Medición

Puede medirse el guardado/quitar favorito y su permanencia bajo la compuerta de consentimiento. No se deben inferir compras ni recompra a partir de un favorito. La relación entre favorito y pedido solo podrá medirse con una integración de pedidos real y una base legal/consentimiento adecuados.
