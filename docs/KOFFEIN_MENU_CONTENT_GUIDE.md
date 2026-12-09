# Koffein · guía rápida de contenido del menú

## Qué se edita y dónde

El sitio tiene dos fuentes editoriales separadas para no mezclar contenido comercial con la interfaz:

- `source-assets/koffein-digital-menu.v15.json`: nombres, categorías, precios transcritos, ingredientes que aparecen en la carta, conflictos, notas y páginas oficiales de tienda.
- `source-assets/kcx-menu-editorial.js`: gancho de ocasión, explicación de valor, foto temporal y especificaciones alimentarias por producto.

La tarjeta se genera automáticamente con esos campos. No se necesita modificar el HTML/CSS/JS que dibuja la tarjeta para cambiar el texto de un platillo.

## Campos por producto

Cada producto se identifica por su `id` estable. Dentro de `products` en `kcx-menu-editorial.js`:

- `hook`: pregunta breve que conecta con un momento o preferencia real.
- `value`: qué ofrece el producto y por qué podría encajar con ese momento. Solo usar información documentada.
- `photo`: clave de una foto dentro de `photos`; la tarjeta muestra la atribución.
- `nutrition`: valores que deben ser confirmados por Koffein.

Ejemplo de ficha de producto:

```js
"cappuccino": {
  hook: "¿Te apetece una taza de café con leche?",
  value: "Espresso con leche texturizada.",
  photo: "coffee",
  nutrition: {
    sugarFree: "Por confirmar",
    noAddedSugar: "Por confirmar",
    lactoseFree: "Por confirmar",
    glutenFree: "Por confirmar",
    vegan: "Por confirmar",
    allergens: "Por confirmar con Koffein",
    crossContact: "Por confirmar con Koffein"
  }
}
```

## Aprobación de especificaciones

No marcar `Sí`, `No`, `Sin azúcar`, `Sin lactosa`, `Sin gluten`, `Vegano` ni declarar alérgenos ausentes solo por deducción del nombre o de una lista incompleta.

La persona responsable de Koffein debe confirmar:
1. Receta vigente y todos los ingredientes, incluidos jarabes, bases, aderezos y toppings.
2. Azúcar añadida y presencia de ingredientes con azúcar.
3. Lácteos/lactosa y tipo exacto de bebida vegetal, cuando aplique.
4. Gluten y alérgenos presentes.
5. Procedimientos de preparación y contacto cruzado.

Una vez revisado, cambia solo el valor del producto correspondiente. Ejemplo de valores aceptados: `"Sí"`, `"No"`, `"Contiene leche entera"`, `"Puede contener trazas"`, o una descripción clara. Mantén `"Por confirmar"` cuando no exista evidencia.

## Imágenes temporales

Las fotografías actuales son referencias externas, no fotografías de los platillos Koffein. Se muestran etiquetadas como imágenes de referencia y enlazan al autor/fuente. Sustituye la URL y el crédito en `photos` por fotografías propias aprobadas, y actualiza el texto alternativo. No cambies `photoStatus` a fotografía oficial hasta que el establecimiento apruebe la imagen.

## Precios y disponibilidad

No sobrescribir los estados `conflict`, `pending` o `range` con un precio adivinado. Los precios transcritos siguen etiquetados como pendientes de vigencia; la compra web permanece deshabilitada. Para corregir un precio, validar primero la carta actual y actualizar el manifiesto de catálogo.

## Publicar cambios

1. Editar los campos en el archivo correspondiente.
2. Ejecutar `npm --prefix apps/koffein-storefront run verify`.
3. Ejecutar `npm --prefix apps/koffein-storefront run deploy:dry-run`.
4. Publicar mediante el flujo de Cloudflare configurado para el proyecto.

No es necesario editar las plantillas de tarjetas ni introducir el mismo dato manualmente en varias secciones.
