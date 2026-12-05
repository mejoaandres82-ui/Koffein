# Koffein — Interactive Coffee Experience V8

## Qué cambió

- Se sustituyó el panel público de perfiles maestros, telemetría, Agtron, TDS, acreditación interna y métricas vacías por un **Laboratorio Personal** orientado al consumidor.
- El visitante puede elegir entre Espresso, Filtrado, Cold Brew y bebidas con leche. La explicación cambia según el método.
- Se añadieron seis selectores sensoriales (aroma, acidez, dulzor, cuerpo, textura y final) con explicaciones breves.
- Se añadió un cuaderno de taza para guardar notas localmente en el dispositivo. Las notas no se transmiten a Koffein.
- La ruta seleccionada puede llevar a la categoría correspondiente de la carta.
- Se conservaron la búsqueda, los filtros, las fichas educativas de producto, la selección opcional y el menú de navegación.
- Se simplificaron los paneles «Casa por dentro» para explicar territorio, tueste, calidad, agua, oficio, energía y memoria con lenguaje dirigido al consumidor.
- Se oscurecieron los tonos secundarios para mejorar la legibilidad sobre fondos claros.
- Se añadió el logotipo oficial de Koffein desde su CDN público, con un fallback tipográfico si la imagen no carga.

## Interacciones incluidas

1. Filtros por categoría y buscador.
2. Apertura de fichas educativas por producto.
3. Selección opcional de bebidas.
4. Explorador de métodos de preparación.
5. Selector de características sensoriales.
6. Cuaderno personal con `localStorage`.
7. Acceso desde método al grupo de bebidas correspondiente.
8. Navegación responsive con menú móvil.

## Límites importantes

- Es un prototipo frontend. No procesa pedidos, cobros ni confirma disponibilidad.
- Las notas del cuaderno y la selección de bebidas permanecen en el navegador del visitante.
- El formulario de proyectos sigue siendo demostrativo y no envía datos.
- Los eventos analíticos se emiten localmente mediante `window.dispatchEvent` y no se transmiten a una plataforma.
- El logotipo se carga desde `https://koffein.mx/cdn/shop/files/Logotipo_Koffein_RGB-03.png?v=1744750776&width=600`; necesita conexión para mostrarse como imagen. Si falla, aparece el wordmark de texto «Koffein».
- Las explicaciones generales sobre preparación no son recetas oficiales de Koffein. Los parámetros de barra y los datos de lote deben ser aprobados por su equipo.

## Uso

Abrir `koffein_interactive_coffee_experience_v8.html` en un navegador moderno o publicarlo en un hosting HTTPS. Para conservar los datos de selección y las notas entre sesiones, abrirlo siempre desde el mismo dominio y navegador.