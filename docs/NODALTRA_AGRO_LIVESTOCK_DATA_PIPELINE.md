# NODALTRA Agro — pipeline pecuario municipal y conexiones de mercado

## Estado funcional

Las migraciones 023–025 agregan auditoría idempotente, índices municipales, grants SELECT para el runtime y políticas de escritura específicas para el rol de ingestión. La API autenticada expone selector municipal, última ejecución y cotizaciones SNIIM que hayan sido importadas con fecha y fuente.

DGSIAP publica el cierre anual pecuario 2025 en CSV municipal, con cobertura 2006–2025 y 3.23 MB. Incluye datos por municipio para ganado y ave en pie, carne en canal y otros productos pecuarios. Variables publicadas: volumen, precio, valor, peso y animales sacrificados. Fuente oficial: https://nube.agricultura.gob.mx/datosAbiertos/Pecuario.php

## Ingestión SIAP

1. GitHub Actions descarga el CSV oficial.
2. El adaptador calcula SHA-256 y valida encabezados, año, claves de estado/municipio, especie, producto, etapa y magnitudes.
3. Cualquier fila rechazada cancela la escritura completa; no hay importación parcial silenciosa.
4. PostgreSQL recibe lotes idempotentes dentro de transacción.
5. `nodaltra_agro_ref_ingestion_runs` guarda checksum, bytes, filas observadas/cargadas/rechazadas, estatus y error.
6. El mismo SHA-256 no se importa otra vez una vez exitoso.

El workflow revisa la fuente el primer día de cada mes. Si no existe el secreto de ingestión, la corrida se omite con aviso; `workflow_dispatch` permite ejecución manual una vez configurado.

## Modelo municipal

- Entidad: `geography_code=MX-XXX`.
- Municipio: clave compuesta `EE-MMM`, evitando colisiones entre claves municipales de distintos estados.
- Periodo: año natural, inicio y cierre separados.
- Producto/especie: claves SIAP y nombres publicados preservados.
- Etapas: `live_weight`, `carcass`, `milk`, `eggs`, `honey`, `wax`, `wool`.
- Volumen conserva la unidad publicada; el valor se convierte de miles de MXN a MXN mediante factor 1,000.
- Precio medio: MXN/kg, salvo leche (MXN/litro).
- `Peso` se asigna a peso vivo solo para ganado en pie y a peso en canal solo para carne en canal. `Epgpeso` se conserva en metadata hasta que el diccionario SIAP lo clasifique inequívocamente.
- No se fabrican inventarios ni variaciones interanuales ausentes de la fuente. Una etapa desconocida cancela la carga.

## Rol de ingestión dedicado

Aplicar las migraciones 021–025 como propietario/operador del esquema. La migración 025 define el rol `nodaltra_agro_ingest` sin inicio de sesión; desde el panel SQL de Supabase habilitar su login con una contraseña aleatoria generada fuera del repositorio y guardarla únicamente en GitHub Actions Secrets:

```sql
ALTER ROLE nodaltra_agro_ingest LOGIN PASSWORD '<contraseña aleatoria generada fuera de GitHub>';
GRANT USAGE ON SCHEMA public TO nodaltra_agro_ingest;
GRANT SELECT ON TABLE public.nodaltra_agro_ref_sources TO nodaltra_agro_ingest;
GRANT SELECT, INSERT, UPDATE ON TABLE
  public.nodaltra_agro_ref_livestock_production,
  public.nodaltra_agro_ref_ingestion_runs
TO nodaltra_agro_ingest;
```

Configurar el URI de este usuario como GitHub Actions Secret:

- `NODALTRA_AGRO_INGEST_DATABASE_URL`

No reutilizar el usuario runtime de la aplicación ni el rol propietario. El usuario de ingestión no tiene permisos para tablas transaccionales ni para borrar observaciones; el rol runtime conserva SELECT-only.

## API y seguridad

`GET /api/agro/livestock?state=MX-QRO`

Ambas rutas requieren sesión autenticada, organización/sucursal activa y permiso `operations.read`. Son de solo lectura y no exponen comandos de ingestión al navegador.

El módulo presenta valor nacional/estatal, histórico municipal por producto, precio medio rural, volumen, peso y sacrificio; indicadores INPC, INPP e IVF; auditoría de la última carga; y cotizaciones SNIIM separadas de la producción SIAP.

## SNIIM

SNIIM ofrece consultas por mercado, producto y fecha para ganado en pie, carne en canal, porcinos, aves/huevo, ovinos/caprinos y alimentos para ganado. Son referencias de precios de oferta al público: no son precios oficiales pagados al productor ni prueba de una transacción.

Se registra el origen `SNIIM_PECUARIO` y se reserva la categoría `pecuario` en la tabla de cotizaciones. No se insertan cotizaciones inventadas ni se automatiza el scraping de formularios HTML cambiantes. Una observación requiere respuesta verificable, fecha, plaza, presentación y unidad. Cuando no hay datos importados, la pantalla enlaza al portal oficial.

Fuente: https://www.economia-sniim.gob.mx/Nuevo/

## Validación

- Pruebas unitarias de diccionario SIAP, etapas, conversiones, unidades y claves municipales.
- Rechazo explícito de clasificaciones desconocidas.
- CI ejecuta runtime/migraciones, pruebas del ledger, pruebas API y build del Worker.
- La importación real requiere migraciones 021–025, rol dedicado con login, secreto y una ejecución `succeeded`.
- El Worker de producción se actualiza mediante el entorno protegido `production`; la carga completa solo se considera terminada cuando una ejecución de ingestión aparece en `nodaltra_agro_ref_ingestion_runs` con estado `succeeded`.

## Referencias oficiales

- SIAP datos abiertos pecuarios: https://nube.agricultura.gob.mx/datosAbiertos/Pecuario.php
- SIAP cierre agropecuario y variables: https://www.gob.mx/agricultura/dgsiap/prensa/cierre-de-la-produccion-agropecuaria
- SNIIM: https://www.economia-sniim.gob.mx/Nuevo/


## Migración 026 — registro de fuente del cierre municipal

La migración 026 registra explícitamente `SIAP_PECUARIO_MUNI` en el catálogo de fuentes con su URL oficial y periodicidad anual. El registro es idempotente y debe existir antes de insertar una corrida en `nodaltra_agro_ref_ingestion_runs`, cuya clave foránea exige una fuente previamente catalogada.
