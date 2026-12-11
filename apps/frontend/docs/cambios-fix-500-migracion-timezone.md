# Corrección de errores 500 en producción por migración de timezone faltante

## Tarea General
Investigar y corregir los errores HTTP 500 que ocurren en producción pero no en localhost, sospechando de una migración de base de datos aplicada incorrectamente o nunca aplicada.

## Diagnóstico

### Síntoma
- Producción (`https://75-days-v2.vercel.app/`) devuelve HTTP 500 en múltiples endpoints.
- Localhost funciona correctamente.

### Entorno observado
- Proyecto Neon: `lively-hat-20069617` (`my-first-project`).
- Rama de producción: `br-blue-violet-bbml1xx3` (`production`, default).
- Bases existentes en producción: `neondb` (Core, usada por `DATABASE_URL`), `75days_health` (Health), `75days` (legacy, ya no usada).
- Localhost (`apps/frontend/.env.local`) apunta a otro endpoint Neon: `ep-polished-heart-bbb8qf6z` (base distinta a producción).

### Estado de migraciones (producción)
- `neondb`: 18 migraciones de Core aplicadas hasta `20261206230000_add_profile_themes`.
- `75days_health`: 5 migraciones aplicadas hasta `20261206010000_add_hydration_logs`.
- El historial `_prisma_migrations` está completo para ambas bases.

### Causa raíz (confirmada por introspección de `information_schema`)
- Se comparó cada modelo de `prisma/core.schema.prisma` y `prisma/health.schema.prisma` contra las columnas reales de las bases de producción.
- **Única diferencia detectada:** la tabla `User` de `neondb` **no tiene** las columnas:
  - `timezoneOffset` (Int?)
  - `timezoneUpdatedAt` (DateTime?)
- Estas columnas se agregaron al esquema en el commit `dae3db9` (feature Squad/timezone), pero **nunca se generó una migración SQL** (`grep` en `prisma/migrations-core/` no encuentra ninguna referencia a `timezone`).
- Producción aplica cambios con `prisma migrate deploy`, por lo que las columnas nunca llegaron a la base.
- Prisma genera `SELECT ... "timezoneOffset" ...` para cualquier `prisma.user.findUnique({ where })` sin `select`, y Postgres responde `column "timezoneOffset" does not exist`, produciendo el error 500.
- Endpoints afectados: login, `/api/auth/me`, actualización de perfil/contraseña y todo flujo que lea el `User` completo (incluye `resolveUserTimezoneOffset` en `challengeDate.ts`).
- Localhost no falla porque su base (`ep-polished-heart-bbb8qf6z`) ya tenía esas columnas (sincronizada de forma ad-hoc, fuera del historial de migraciones).

## Cambios

### Archivo creado: `apps/frontend/prisma/migrations-core/20261209180000_add_user_timezone_offset/migration.sql`
- Se creó la migración faltante que agrega las columnas `timezoneOffset` y `timezoneUpdatedAt` a `User` con `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, siguiendo el estilo idempotente de las migraciones existentes (p. ej. `20261206230000_add_profile_themes`).
- Motivo: alinear el historial de migraciones con `core.schema.prisma` para que `prisma migrate deploy` en producción agregue las columnas y los queries de `User` dejen de fallar con 500.

### Aplicación en producción
- Se verificó primero el drift con `prisma migrate diff --from-url <prod> --to-schema-datamodel prisma/core.schema.prisma`, que confirmó exactamente las dos columnas faltantes.
- Como las migraciones viven en `prisma/migrations-core` (no en el `prisma/migrations` por defecto), se creó un archivo de config **temporal** `prisma.deploy-core.config.ts` con `migrations.path: 'prisma/migrations-core'` para ejecutar `prisma migrate deploy` contra la base de producción.
- `prisma migrate status` mostró 19 migraciones detectadas y solo `20261209180000_add_user_timezone_offset` como pendiente (las 18 previas ya estaban aplicadas).
- `npx prisma migrate deploy --config=prisma.deploy-core.config.ts` aplicó la migración correctamente contra `neondb` en producción.
- El archivo temporal `prisma.deploy-core.config.ts` se eliminó después de aplicar (no se versiona).
- Verificación posterior:
  - `information_schema`: existen `timezoneOffset` (integer, nullable) y `timezoneUpdatedAt` (timestamp, nullable).
  - `_prisma_migrations`: registra `20261209180000_add_user_timezone_offset` con `finished_at` correcto.
  - `prisma migrate diff` contra prod: **"No difference detected"** tanto en Core (`neondb`) como en Health (`75days_health`).

### Verificación funcional en producción (`https://75-days-v2.vercel.app`)
- `GET /` → 200.
- `GET /api/auth/me` → 401 (no autenticado, comportamiento correcto; antes del fix esta ruta fallaba al leer el `User` completo).
- `POST /api/auth/login` con credenciales inválidas → 401 `{"error":"Invalid credentials"}`. Este endpoint ejecuta `prisma.user.findUnique({ where: { email } })` (trae todas las columnas, incluidas las faltantes); antes devolvía 500 por `column "timezoneOffset" does not exist`.
- `POST /api/auth/register` con payload vacío → 400 (validación), no 500.

### Pruebas
- `npm run test:unit`: 63 archivos, 464 pruebas aprobadas, sin fallos.

## Recomendación implementada: guardia de drift de esquema en CI

### Archivo creado: `apps/frontend/scripts/check-schema-drift.mjs`
- Script Node ESM (sin dependencias, con shebang y parseo de args como `load-test.mjs`) que ejecuta `prisma migrate diff --from-url <DB> --to-schema-datamodel <schema> --exit-code` para Core y Health.
- Interpreta el exit code de `migrate diff`: `0` = sin drift, `2` = hay drift (falta una migración), `1` = error. Con drift imprime las columnas/tablas/index que faltan y sale con código 1 para hacer fallar CI.
- Resuelve el binario local `node_modules/.bin/prisma` (con fallback a `npx --no-install prisma`), por lo que funciona tanto vía `npm run` como con `node scripts/...` directo.
- Flags `--skip-core` / `--skip-health` para poder validar una sola base; exige `DATABASE_URL` (Core) y `HEALTH_DATABASE_URL` (Health).
- Motivo: `prisma migrate status` no compara el esquema vivo contra el datamodel (bug F-07 en `docs/findings.md`), por eso la migración de timezone llegó a producción sin columnas. Este script cierra ese punto ciego.
- Verificación local de los tres caminos: con drift (base legacy `75days`) sale con código 1 e imprime las diferencias; sin drift (`neondb` + `75days_health`) sale con código 0; con env faltante sale con código 1.

### Archivo modificado: `apps/frontend/package.json`
- Se agregó el script `"check:schema-drift": "node scripts/check-schema-drift.mjs"` para invocar la guardia de drift desde CI y localmente.
- Motivo: exponer el chequeo como comando npm reutilizable, alineado con los demás scripts del proyecto (`test:unit`, `test:load`).

### Archivo modificado: `.github/workflows/ci.yml`
- Se agregó el job `schema-drift`, que corre solo en `push` a `main` (`if: github.event_name == 'push' && github.ref == 'refs/heads/main'`), donde están disponibles los secrets de producción.
- Pasos: checkout, setup-node, `npm ci` y `npm run check:schema-drift` con `DATABASE_URL`/`HEALTH_DATABASE_URL` inyectados desde `secrets.PROD_DATABASE_URL` y `secrets.PROD_HEALTH_DATABASE_URL`.
- Se dejó como job separado (no dentro de `frontend`) para: (1) no exponer secrets en PRs de forks, y (2) no ralentizar el job de lint/test/build con acceso a red de producción.
- Motivo: bloquear en CI el tipo de bug que causó los 500 (esquema de la base divergiendo del datamodel por una migración faltante), corriendo el chequeo justo sobre la rama de despliegue.

## Cierre global
- **Causa raíz:** migración faltante para las columnas `User.timezoneOffset` y `User.timezoneUpdatedAt`. El esquema Prisma y el código (feature Squad/timezone, commit `dae3db9`) las usaban, pero no existía migración SQL ni estaban en la base de producción, lo que rompía cualquier lectura del `User` completo con error de columna inexistente → HTTP 500. Local no fallaba porque su base (otro endpoint Neon) ya las tenía.
- **Archivos intervenidos:**
  - `apps/frontend/prisma/migrations-core/20261209180000_add_user_timezone_offset/migration.sql` — agrega las columnas faltantes de forma idempotente y deja el historial de migraciones consistente con `core.schema.prisma`.
  - `apps/frontend/docs/cambios-fix-500-migracion-timezone.md` — registra el diagnóstico, el cambio, la aplicación en producción y las verificaciones.
- **Relación entre archivos:** la migración es la fuente de verdad versionada del cambio de esquema; al aplicarse en producción vía `prisma migrate deploy`, las columnas quedan en la base y los queries de `User` del resto del código (`userController.ts`, `authController.ts`, `challengeDate.ts`, `http.ts`) vuelven a funcionar. La documentación deja trazabilidad del diagnóstico y de la operación ejecutada sobre producción.
- **Recomendación preventiva:** en CI/deploy conviene validar el drift (`prisma migrate diff --from-url $DATABASE_URL --to-schema-datamodel prisma/core.schema.prisma`) para detectar futuras migraciones faltantes antes de llegar a producción, dado que `prisma migrate status` no compara el esquema contra la base (ver F-07 en `docs/findings.md`).
