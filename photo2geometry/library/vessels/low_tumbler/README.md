# low_tumbler — vaso bajo de base pesada

**Estado:** `builder_written`. Receta paramétrica elaborada con el modelo de referencia comercial Libbey Heavy Base Rocks 916CD, no como reconstrucción calibrada de un producto de cliente.

## Evidencia dimensional usada

La ficha del fabricante publica capacidad 8 US fl oz, altura 3.25 in, diámetro 3.0 in, paredes rectas, base gruesa y borde Finedge con bead mínimo. Las conversiones del sistema SI se registran como `measured` respecto a la especificación nominal del fabricante. El diámetro inferior proviene de comprobación comercial secundaria; no hay tolerancias oficiales disponibles.

El espesor de pared (2.5 mm), base de vidrio (23 mm), radios de transición y sección interior son **controles de dirección artística**, no cotas del producto. La cavidad se aproxima usando capacidad nominal y un cilindro ideal.

## Geometría y materiales

La forma se construye mediante revolución de un perfil cerrado R-Z, con paredes rectas ligeramente cónicas y base pesada integrada. El material se trata como vidrio sodocálcico transparente genérico. Densidad, índice de refracción y expansión térmica son presets de clase tomados de una ficha de sustrato técnico, no una composición certificada del SKU.

## Ejecución

```powershell
blender -b --python builder.py -- --preset preview_fast
blender -b --python builder.py -- --preset product_final --render
```

El generador no consulta Internet ni requiere APIs. Por defecto crea el vaso vacío y no inventa bebidas, hielo, garnish ni condensación.

## Validación

Las pruebas estructurales pueden ejecutarse con Python normal. La validación manifold, el guardado `.blend`, el render y la inspección visual requieren Blender real. En el entorno de preparación no hay Blender, por tanto no se declaran como ejecutados.