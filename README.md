# SloopHub

Biblioteca web para la comunidad del FM-1: canciones `.sloopsong`, listas públicas,
perfiles de creadores, vistas previas en el navegador y subida de canciones con cuenta.

> **Estado: fase 3 — cuentas propias, subida real y descarga verificada.** La app corre
> sobre **Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4** con
> **PostgreSQL (Supabase)** y **PGlite** como base local. Hay registro, login, logout y
> sesiones propias; los usuarios autenticados suben `.sloopsong` desde `/upload` y la
> descarga devuelve el archivo original byte a byte (comprobable por SHA-256). Los me
> gusta interactivos y las listas personales quedan para la siguiente fase.

## Stack

- **Next.js 16** (App Router, Server Components + islas cliente) y **React 19**
- **TypeScript** estricto y **Tailwind CSS v4** (`@tailwindcss/postcss`, tokens en `app/globals.css`)
- **PostgreSQL** (Supabase) con `postgres` (postgres.js)
- **PGlite** (`@electric-sql/pglite`) como base local de desarrollo/pruebas y fallback sin `DATABASE_URL`
- **Autenticación propia** sobre PostgreSQL/PGlite: `scrypt` + salt, sesiones con token aleatorio
  hasheado (SHA-256) y cookie `HttpOnly`/`SameSite=Lax`
- **Almacenamiento** (`lib/storage.ts`): local en `UPLOAD_DIR` o `data/uploads` por defecto, o
  **Cloudflare R2** con `@aws-sdk/client-s3` (carga diferida, solo servidor) si están las 5 variables `R2_*`
- Tests con el runner de Node + `tsx`

## Arranque local (PGlite, sin servicios externos)

Requisitos: Node.js >= 20.9 y npm.

```bash
npm install
npm run db:reset   # recrea data/pglite, aplica todas las migraciones y siembra los datos demo
npm run dev        # http://localhost:3000
```

`npm run db:reset` solo funciona con PGlite local: borra `data/pglite` y `data/uploads`,
vuelve a migrar y a sembrar. Se niega a ejecutarse si `DATABASE_URL` está definida.

Datos demo: 8 perfiles, 12 canciones, 53 likes, 3 listas (2 públicas; la lista
privada "Quiero hacerlas" existe en BD pero no se expone en la web pública),
13 canciones en listas. Assets en `public/covers` y `public/seeds`
(generados con `scripts/build_seed_assets.py`). `public/seeds/techno01.sloopsong` es copia
exacta del `techno01.sloopsong` real (5376 bytes, SHA-256
`fd765720688b6a66086004ace5632c5de6a8f8e2acebac02f988c6561ae7150f`).

### Scripts

| Script | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo (`next dev -p 3000`) |
| `npm run build` | Build de producción (no toca la BD; funciona sin variables de entorno) |
| `npm start` | Servidor de producción (`next start`; usa `PORT` si se define) |
| `npm test` | Tests (Node test runner + `tsx`, PGlite en memoria): parser, consultas/seed, storage, auth y subida/descarga |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:migrate` | Aplica `supabase/migrations/*.sql` en orden a la BD configurada |
| `npm run db:seed` | Trunca y siembra los datos demo en la BD configurada |
| `npm run db:reset` | Solo PGlite local: recrea `data/pglite`, borra `data/uploads`, migra y siembra |

## Cuentas y subida

- **Registro:** `POST /api/auth/register` con `{ username, displayName, password }`. Usuario
  de 3–24 caracteres (`a-z`, `0-9`, `_`), nombre visible de 1–40, contraseña de 8–200
  caracteres. Responde 201, cookie de sesión y `{ user }`; 409 si el usuario ya existe.
- **Login:** `POST /api/auth/login` con `{ username, password }`; 200 + cookie o 401 genérico.
- **Sesión:** `GET /api/auth/me` → `{ user }` o `{ user: null }`; `POST /api/auth/logout` → 204
  y cookie borrada. Cookie `sloophub_session` `HttpOnly`, `SameSite=Lax`, `Path=/`, 30 días.
- **Subida:** `POST /api/songs` (multipart `FormData`, requiere sesión) con `file` (`.sloopsong`),
  `title`, `genre`, `description`, `tags` (separadas por comas) y `cover` opcional. Si el
  multipart incluye un campo `audio`, la petición se rechaza con 400 `INVALID_FORM`.
  - `.sloopsong`: obligatorio, ≤ 6 MB, FUN6 (SLOOP 2.6+), validado con `parseSloopSong`
    (estructura, base64, `len`, CRC32, `order`). Se guarda el archivo original con nombre UUID.
  - Título 2–80, género de la lista, descripción ≤ 500, hasta 6 etiquetas de ≤ 24 caracteres.
  - Portada opcional JPEG/PNG/WebP ≤ 3 MB y mínimo 200×200 px (SVG rechazado); se convierte
    automáticamente en servidor a WebP (calidad 72, sin metadatos, centro-crop) y se ajusta a
    600×600 px como máximo. Si falta se genera una portada SVG determinista con la paleta del género.
  - No se sube audio de vista previa: la columna heredada de audio de `songs` se eliminó en la
    migración `0004` y toda la reproducción usa el motor nativo SLOOP (WASM) sobre el `.sloopsong`.
  - Los objetos se guardan en local (`data/uploads` o `UPLOAD_DIR`) o en R2 si está configurado.
  - Respuesta 201 `{ song: { id, slug, title, url } }`; errores `{ error, code }`.
- **Descarga:** `GET /api/songs/[slug]/download` devuelve el archivo original con
  `Content-Disposition: attachment; filename="<slug>.sloopsong"`, `Content-Type:
  application/octet-stream`, `Content-Length`, `ETag`/`X-Content-SHA256` si existe. Para subidas
  lee `songs/<id>.sloopsong` del almacenamiento; para semillas `/seeds/*.sloopsong` lee `public/`
  y, si no está en el filesystem de la función, redirige (302) a la URL estática.
- **Media:** `GET /api/media/[...key]` sirve las portadas almacenadas bajo `covers/` con
  `Content-Type` correcto y caché inmutable.
- **Límites conocidos:** Vercel limita el cuerpo de una función a ~4,5 MB; el formulario sirve
  para `.sloopsong` pequeños (techno01 = 5,3 KB). La subida firmada directa a R2 para cuerpos
  mayores queda pendiente.

## Interfaz

Todas las páginas que consultan BD son dinámicas (`force-dynamic`), así que
`npm run build` funciona sin `DATABASE_URL` ni base de datos.

| Ruta | Contenido |
| --- | --- |
| `/` | Inicio: destacado (primera tendencia), Tendencias, Recién subidas, Géneros y Creadores |
| `/library` | Biblioteca: búsqueda, filtros (género, BPM mín/máx, firmware), orden popular/reciente, grid/lista, sidebar escritorio y bottom sheet en móvil; estado sincronizado con la URL |
| `/song/[slug]` | Ficha: portada, creador y likes totales bajo la portada, **reproductor nativo SLOOP** (play/pausa/stop, volumen, progreso, Loop/secciones/Canción, mezclador con Mute/Solo, piano roll, rejilla de batería, exportar WAV), secciones, pistas con rejilla de pasos, INFO, descarga `.sloopsong`, contador de likes estático, nota de subida disponible, listas públicas donde aparece y relacionadas |
| `/explore` | Explorar: tendencias, recién subidas, géneros y creadores |
| `/library/lists` | Listas públicas de la comunidad (las listas personales llegarán en la siguiente fase) |
| `/library/lists/[id]` | Detalle de lista pública; una lista privada o inexistente responde 404 |
| `/u/[username]` | Perfil público: avatar, bio, likes recibidos, canciones y listas públicas |
| `/upload` | Subida real: con sesión muestra el formulario (`.sloopsong`, título, género, descripción, etiquetas y portada opcional); sin sesión muestra la puerta de acceso con «Entrar» y «Crear cuenta» |
| `/help` | Ayuda: cuentas, subida y límites, formato `.sloopsong`, reproductor, pendientes y créditos |
| `/api/auth/register` · `/api/auth/login` · `/api/auth/logout` · `/api/auth/me` | Registro, login, logout y sesión actual |
| `/api/songs` (`POST`) | Subida de canciones autenticada (multipart) |
| `/api/songs/[slug]/download` | Descarga del `.sloopsong` original con cabeceras de adjunto |
| `/api/songs/[slug]/source` | `.sloopsong` original servido inline (`application/json`) para el reproductor nativo del navegador |
| `/api/media/[...key]` | Portadas almacenadas (local o R2) |
| `not-found` / `error` | 404 amable y error con botón Reintentar |

**Cabecera:** logo, nav `LIBRARY / EXPLORE / UPLOAD / HELP` y zona de cuenta: «ENTRAR»
(abre el modal de acceso) o, con sesión, enlace `@usuario` al perfil y botón «SALIR».
En móvil (≤ 720 px) se muestra un enlace compacto con avatar al perfil y «SALIR».
El modal de acceso tiene pestañas «Entrar»/«Crear cuenta», foco atrapado, Escape y errores
visibles.

**Reproductor persistente:** un único motor nativo SLOOP global en `PlayerProvider`
(`context/PlayerContext.tsx`), compartido por tarjetas, filas, destacado, barra y ficha.
Descarga y decodifica el `.sloopsong` original (`fetchSloopSong`) y aplica la misma lógica de
transporte que la ficha (selección loop/sección/canción, mute/solo, volumen). La cola sobrevive a
la navegación con `next/link`; barra inferior de 76 px en escritorio, mini-reproductor de 66 px
sobre las pestañas en móvil; play/pausa, anterior/siguiente, volumen/silencio y atajo Espacio
(ignorando inputs, botones y diálogos). Sin búsqueda (seek), no soportada por el motor. La barra
se oculta en `/song/<slug>` de la canción actual. Enlaces por `/song/[slug]`.

**Pendiente en la interfaz:** los me gusta siguen siendo contadores estáticos y no hay
listas personales ni botón de eliminar/editar canciones.

## Motor musical nativo (SLOOP 2.8.5)

SloopHub reproduce los archivos `.sloopsong` en el navegador con el **motor real del firmware SLOOP
2.8.5 compilado a WebAssembly** (`public/sloop/sloop-preview.wasm`, con el AudioWorklet
`public/sloop/preview-worklet.js`), sin FM-1 física ni audio simulado. El archivo original se
decodifica en el cliente (`lib/sloopsong.ts` → `lib/sloop/`), no se modifica y se sirve inline
desde `/api/songs/[slug]/source`.

- **Controles:** play/pausa (suspensión real del `AudioContext`), stop, volumen, progreso y tiempo.
- **Selección:** Loop (objeto 0), secciones A–D presentes (objetos 2–5) y modo Canción siguiendo
  el `order` del archivo (reinicia las pistas en cada límite de compás y termina o repite según
  `loop`, como el firmware).
- **Mezclador:** 4 canales con motor/preset/kit, nivel y pan como dato, y Mute/Solo aplicados en
  vivo al motor.
- **Visualización:** piano roll y rejilla de batería (16 lanes, nivel y ratchet) sincronizados con
  el paso real del secuenciador; micro timing, fills, locks y acentos visibles.
- **Exportar WAV:** render offline con el mismo WASM (44,1 kHz, estéreo, PCM 16 bits) de la
  selección activa (un ciclo + 2 s de cola con fade-out). La descarga del `.sloopsong` original
  sigue disponible y es byte a byte el archivo subido.
- **Qué viaja en un `.sloopsong`:** loop, secciones no vacías y orden. **No** incluye samples de
  usuario USR1–USR4, banco FM6 de usuario ni kits SYN; si el proyecto los referencia, la ficha lo
  avisa. Proyectos FUN1–FUN5 no se admiten (el firmware 2.8.5 escribe FUN6).
- **Licencia:** el motor oficial (SLOOP/Felucca, `github.com/isod89/sloop-fm1`, commit
  `bac9c05`, versión 2.8.5) es **GPL-3.0-only**; por eso SloopHub se distribuye bajo
  **GPL-3.0-only** (`LICENSE`, `THIRD_PARTY.md`, `public/sloop/NOTICE.txt`).
- **Análisis y estrategia:** `docs/sloop-integration.md`.

## Variables de entorno

Copia `.env.example` a `.env.local` y define lo que necesites (todas son opcionales en local):

- `DATABASE_URL`: PostgreSQL/Supabase (**Transaction pooler**, puerto **6543**). Vacío → PGlite en `data/pglite`.
  `lib/db.ts` fija `max_pipeline: 1` en `postgres.js`: sin eso, el pipelining por defecto cuelga las
  consultas concurrentes contra el transaction pooler (verificado en local y en Vercel). El Session
  pooler (`5432`) no sirve para serverless: su `pool_size` de 15 conexiones de servidor se agota con
  las instancias de Vercel (`EMAXCONNSESSION`).
- `UPLOAD_DIR`: directorio local de subidas cuando no hay R2 (por defecto `data/uploads`).
- `COOKIE_SECURE`: vacío = cookie `Secure` en producción (`NODE_ENV=production`); `false` para forzarla desactivada.
- `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BASE_URL`:
  si están las cinco, `lib/storage.ts` escribe y lee en Cloudflare R2 con `@aws-sdk/client-s3`;
  si faltan, usa almacenamiento local.
- `NEXT_PUBLIC_SITE_URL`: URL pública del sitio.
- `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`: Cloudflare Turnstile opcional.
  Si el secreto está vacío, no se pide verificación anti-bots (flujo actual). La pública se fija
  en tiempo de build (requiere redeploy al cambiarla).
- `QUOTA_MAX_SONGS_PER_USER` (50), `QUOTA_MAX_STORAGE_MB_PER_USER` (500), `QUOTA_MAX_SONGS_TOTAL`
  (1000), `QUOTA_MAX_STORAGE_MB_TOTAL` (8000): cuotas de subida. Valores ausentes o inválidos usan
  el predeterminado.

## Supabase (PostgreSQL)

1. Crea un proyecto en Supabase.
2. Aplica las migraciones en orden (`0001_init.sql`, `0002_auth_upload.sql`, `0003_abuse_limits.sql`): pégalas en el
   SQL Editor **o** ejecuta `npm run db:migrate` con `DATABASE_URL` apuntando al proyecto.
   Las migraciones son idempotentes; crean tablas, índices, políticas RLS de lectura, las
   tablas `user_credentials` y `sessions`, la columna `songs.storage_bytes` y la tabla
   `public.rate_limits` (rate limit compartido).
3. Copia `.env.example` a `.env.local` y pega la cadena del **Transaction pooler** (puerto **6543**)
   en `DATABASE_URL`. La app usa `prepare: false`, `max_pipeline: 1` (sin pipelining), pool de 1
   conexión y SSL. Evita el Session pooler (`5432`): su límite de 15 conexiones de servidor se agota
   con funciones serverless (`EMAXCONNSESSION`).
4. Siembra los datos demo (opcional): `npm run db:seed`.

RLS: `profiles`, `songs` y `likes` tienen SELECT público; `lists` solo `is_public = true`;
`list_songs` solo si su lista es pública. `user_credentials`, `sessions` y `rate_limits` tienen RLS activo
**sin políticas**: las escrituras y lecturas de credenciales/sesiones y del rate limit pasan solo
por rutas server-side con la conexión de la app. Las consultas públicas filtran además
`is_public = true` de forma explícita.

La conexión real a Supabase se verificó contra el proyecto del usuario con el Transaction pooler
(6543) y `max_pipeline: 1`: migraciones, semilla (8/12/53/3/13), registro, subida y descarga;
producción en Vercel sirve la biblioteca con esos datos. El SQL se sigue validando además con
PGlite (PostgreSQL en WASM) y los tests.

## Cloudflare R2

Con las cinco variables `R2_*` definidas, `lib/storage.ts` usa `@aws-sdk/client-s3` para
`put/get/delete` de `.sloopsong` y portadas, y las URLs públicas usan
`R2_PUBLIC_BASE_URL`. Sin ellas se guarda en `UPLOAD_DIR`/`data/uploads` y se sirve por
`/api/media/<key>` y `/api/songs/[slug]/download`. El adaptador R2 está probado con un cliente
inyectado y **verificado contra un bucket R2 real** (acceso público R2.dev): `PutObject`, lectura pública de portada (con `Range`), descarga vía `GetObject` desde la app y `DeleteObject`. Requiere las cinco variables `R2_*` en `.env.local` (o en Vercel) para activarse.

## Vercel

1. Importa el repositorio en Vercel (framework detectado: Next.js).
2. Define `DATABASE_URL` (**Transaction pooler** de Supabase, puerto **6543**; `prepare: false` y
   `max_pipeline: 1` ya están configurados en `lib/db.ts`), las cinco variables `R2_*` (obligatorias
   para que las subidas no vayan al filesystem efímero de la función) y `NEXT_PUBLIC_SITE_URL`.
3. Build: `npm run build`, salida estándar de Next.js. El build no necesita base
   de datos; las páginas que consultan BD son dinámicas.
4. Aplica las migraciones antes del primer despliegue (`npm run db:migrate`).
5. En producción la cookie de sesión es `Secure` por defecto; define `COOKIE_SECURE=false`
   solo si pruebas sin HTTPS.

## Seguridad

- Contraseñas con **scrypt** + salt y comparación en tiempo constante (`timingSafeEqual`).
- Sesiones con token aleatorio (32 bytes base64url) guardado **hasheado** (SHA-256) en
  `public.sessions`; TTL de 30 días y limpieza de expiradas. `password_hash` y tokens nunca
  salen de las APIs.
- Cookies `HttpOnly`, `SameSite=Lax`, `Path=/` y `Secure` en producción; comprobación de
  `Origin` en mutaciones cuando el navegador la envía.
- **Rate limit compartido en Postgres** (`public.rate_limits`, upsert atómico con poda de claves
  expiradas): login 10/10 min por IP, registro 5/10 min por IP y subida 20/h por usuario.
  Respuestas 429 `RATE_LIMITED` con `Retry-After`.
- **Cuotas de subida** por cuenta y globales (`lib/quotas.ts`): 50 canciones y 500 MB por cuenta;
  1000 canciones y 8 GB en total (margen de 2 GB sobre los 10 GB gratis de R2). Se comprueban antes
  de escribir objetos y de nuevo dentro de la transacción con `pg_advisory_xact_lock`; al exceder
  la cuota se responde 403 `QUOTA_EXCEEDED` sin fila ni objetos residuales.
- **Caché de datos públicos** (`lib/cached-queries.ts`, `unstable_cache`, 60 s, tag `catalog`);
  `POST /api/songs` invalida el tag para que la canción aparezca al instante.
- **Turnstile opcional** en login, registro y subida cuando `TURNSTILE_SECRET_KEY` está definida.
- Tablas sensibles (`user_credentials`, `sessions`, `rate_limits`) con RLS activo y **sin políticas**;
  el resto mantiene solo políticas de lectura pública. No hay RLS de escritura con roles
  `anon`/`authenticated` porque las mutaciones pasan por rutas server-side.
- Validación estricta de archivos (tamaño, extensión, MIME y magic bytes; SVG no se acepta como
  portada subida) y nombres de almacenamiento derivados de UUID, nunca del nombre original.
  La subida de audio de vista previa está deshabilitada: solo se admiten `.sloopsong` y portada
  opcional (petición multipart con `audio` → 400 `INVALID_FORM`; tamaño máximo 10 MB). Toda la
  reproducción usa el motor nativo SLOOP sobre el `.sloopsong`.
- SQL siempre parametrizado; respuestas de error `{ error, code }` en español; nunca se
  devuelve `password_hash`, tokens ni rutas internas.
- Cabeceras básicas (`nosniff`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`).
- Objetos subidos a R2 con `Cache-Control: public, max-age=31536000, immutable` (portadas y
  `.sloopsong` inmutables por UUID; reduce operaciones Class B).

## Protección de cupo y abuso (Cloudflare)

La app ya aplica límites propios que no dependen de Cloudflare:

- Rate limit compartido en Postgres para login (10/10 min por IP), registro (5/10 min por IP) y
  subida (20/h por usuario).
- Cuotas de almacenamiento y canciones por cuenta y globales (ver Seguridad), configurables por
  entorno.
- Caché de 60 s de las consultas públicas con invalidación al subir una canción.
- Cloudflare Turnstile opcional en login, registro y subida (si hay secreto configurado).
- `CacheControl` inmutable en los objetos de R2.

Pasos manuales en Cloudflare (no automatizados en esta fase):

1. **Presupuesto / alertas de uso:** en el dashboard de Cloudflare, *Manage Account > Billing >
   Billable Usage > Create budget alert* para recibir un aviso por email. Es solo un aviso:
   R2 **no tiene spending cap duro**. Activa también las notificaciones de uso de R2.
2. **Widget de Turnstile:** en *Turnstile > Add widget*, añade el hostname
   `sloop-hub.vercel.app` (y `localhost` si quieres probar en local) y copia la site key y el
   secret key.
3. **Variables en Vercel:** define `NEXT_PUBLIC_TURNSTILE_SITE_KEY` y `TURNSTILE_SECRET_KEY` en
   Production y haz **redeploy** (`NEXT_PUBLIC_*` se fija en el build).
4. **Claves de prueba de Cloudflare para local:** Cloudflare publica site keys/secret keys de
   prueba que siempre pasan o siempre fallan; úsalas en `.env.local` si quieres probar el flujo
   sin crear un widget real. Con `TURNSTILE_SECRET_KEY` vacía el flujo local no cambia.
5. **WAF / rate limiting de borde:** solo aplica con un dominio propio detrás de Cloudflare
   (proxied). Hoy producción usa `sloop-hub.vercel.app`, sin proxy Cloudflare, así que no se
   aplica; los límites de la app cubren ese caso.

## Estructura

```
app/                       rutas App Router, páginas y route handlers (/api/auth, /api/songs, /api/media)
components/                UI (SongCard, PlayerBar, LibraryBrowser, Modal, AuthModal, UploadForm, Header, ui…)
context/                   PlayerProvider, ToastProvider y AuthProvider (cliente)
lib/                       db, queries, cached-queries, seed, migrate, counts, storage, sloopsong, auth, upload, http, rate-limit, quotas, turnstile, types, format
lib/sloop/                 motor nativo: constants, snapshot (FUN6→worklet), playback, firmware-audio, engine, render, wav, song-source
public/sloop/              sloop-preview.wasm + preview-worklet.js (SLOOP 2.8.5, GPL-3.0-only) y NOTICE.txt
scripts/db.ts              migrate / seed / reset (reset borra data/pglite y data/uploads)
supabase/migrations/       0001_init.sql (esquema, índices y RLS de lectura), 0002_auth_upload.sql (credenciales, sesiones, file_sha256) y 0003_abuse_limits.sql (storage_bytes, rate_limits)
tests/                     parser, consultas + seed + migración, storage, auth, subida/descarga
public/                    assets demo (seeds, covers, fuentes, iconos, motor SLOOP)
scripts/build_seed_assets.py  generador reproducible de assets demo
data/                      PGlite y subidas locales en desarrollo (ignorado por git)
.ai/                       plan, decisiones, revisión y capturas de auditoría
```

## Producción

- **URL:** https://sloop-hub.vercel.app
- **Repositorio:** GitHub `SantiagoCordobaG/SloopHub`, rama `master`. Un push a `master`
  despliega automáticamente en Vercel (integración Git; deploy key SSH con write access para
  el repo). El push por SSH usa la clave local `~/.ssh/sloophub_ed25519`.
- **Proyecto Vercel:** `sloop-hub` (plan Hobby, Node 26.x, Fluid activo, región `iad1`,
  timeout de función 300 s).
- **Variables en Vercel Production (solo nombres):** `DATABASE_URL` (Transaction pooler de
  Supabase, puerto **6543**, con `max_pipeline: 1` en `lib/db.ts`), `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`,
  `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BASE_URL`, `NEXT_PUBLIC_SITE_URL=https://sloop-hub.vercel.app` y,
  cuando se active Turnstile, `TURNSTILE_SECRET_KEY` y `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (las
  cuotas `QUOTA_*` son opcionales: sin ellas rigen los valores por defecto). No se define `COOKIE_SECURE=false` en
  producción: en HTTPS la cookie es `Secure` por defecto. Los cambios de variables requieren
  redeploy para aplicarse.
- **Estado verificado (2026-12-29):** fase 3 desplegada y verificada en producción
  (`dpl_CjLVgmNPBENMXUZoukJSFYc6HWVr` READY con el código de fase 3; después
  `dpl_2Ag1vbGiJNLxkP5iMo38xQMyUSaA` READY con el commit de docs `9107863`). Supabase con las
  migraciones `0001_init.sql` y `0002_auth_upload.sql` aplicadas (7 tablas con RLS) y los datos
  demo intactos: 8 perfiles, 12 canciones, 53 likes, 3 listas (2 públicas) y 13 canciones en
  listas. Bucket R2 verificado (acceso público R2.dev) y **con 0 objetos** al cierre de las
  pruebas. Detalle de rondas en `.ai/review.md`.

## Pendiente (fases siguientes)

- **Exportar desde la FM-1 y subir en un solo paso:** conectar la FM-1 al navegador (protocolo de backup
  por USB, como el editor oficial) para leer el loop, las secciones y el orden, armar el `.sloopsong`
  en `/upload` y subirlo directamente, sin descargar el archivo y volver a seleccionarlo.
- Me gusta interactivos y listas personales; «Tu biblioteca» personal; editar/eliminar canciones.
- Supabase Auth y RLS de escritura con roles `anon`/`authenticated` (hoy la auth es propia y las
  mutaciones pasan por rutas server-side).
- Recuperación de contraseña por email y verificación de email.
- Subida firmada directa a R2 para cuerpos > 4,5 MB en Vercel.
- CSP estricta con nonce para los scripts de hidratación de Next.
- Paginación de `/library` (hoy hasta 24 canciones; la consulta soporta `limit/offset` hasta 60).

## Notas y límites

- **`db:reset` es destructivo:** borra `data/pglite` y `data/uploads` (subidas locales) antes de
  recrear y sembrar.
- **Licencia GPL-3.0-only:** SloopHub incorpora el motor oficial de SLOOP/Felucca
  (`public/sloop/sloop-preview.wasm` y `preview-worklet.js`, commit `bac9c05`, SLOOP 2.8.5), por lo
  que la obra combinada se distribuye bajo GPL-3.0-only (`LICENSE`, `THIRD_PARTY.md`,
  `public/sloop/NOTICE.txt`). El decodificador FUN6 (`lib/sloopsong.ts`), el adaptador y la UI son
  código propio. Ver `docs/sloop-integration.md`.
- Toda la reproducción usa el `.sloopsong` con el motor nativo; no hay MP3 de vista previa. Si el
  archivo no se puede abrir, la ficha muestra el error y el enlace de descarga.
- El motor nativo exige un `AudioContext` a 44,1 kHz (si el dispositivo no lo ofrece, muestra un
  error claro). El WASM no incluye samples de usuario, banco FM6 ni kits SYN (no viajan en
  `.sloopsong`).
- Los perfiles demo son ficticios y no tienen contraseña; las cuentas nuevas se crean desde la web.
- La entrega Vite/Express anterior queda conservada en la etiqueta `v0.1-vite`
  (commit `6f53493`), accesible desde el historial de git.
