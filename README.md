# SloopHub

Biblioteca web para la comunidad del FM-1: canciones `.sloopsong`, listas públicas,
perfiles de creadores y vistas previas en el navegador.

> **Estado: fase 2 — interfaz pública migrada y en modo solo lectura.** La app corre
> sobre **Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4** con
> **PostgreSQL (Supabase)** y **PGlite** como base local. **No hay autenticación ni
> escritura**: los me gusta, las listas personales y la subida llegarán con las cuentas.

## Stack

- **Next.js 16** (App Router, Server Components + islas cliente) y **React 19**
- **TypeScript** estricto y **Tailwind CSS v4** (`@tailwindcss/postcss`, tokens en `app/globals.css`)
- **PostgreSQL** (Supabase) con `postgres` (postgres.js)
- **PGlite** (`@electric-sql/pglite`) como base local de desarrollo/pruebas y fallback sin `DATABASE_URL`
- **Cloudflare R2-ready** (`lib/storage.ts`): URLs públicas por entorno; la subida se añadirá con las cuentas
- Tests con el runner de Node + `tsx`

## Arranque local (PGlite, sin servicios externos)

Requisitos: Node.js >= 20.9 y npm.

```bash
npm install
npm run db:reset   # crea data/pglite, aplica la migración y siembra los datos demo
npm run dev        # http://localhost:3000
```

`npm run db:reset` solo funciona con PGlite local: borra `data/pglite` y vuelve a
migrar y sembrar. Se niega a ejecutarse si `DATABASE_URL` está definida.

Datos demo: 8 perfiles, 12 canciones, 53 likes, 3 listas (2 públicas; la lista
privada "Quiero hacerlas" existe en BD pero nunca se expone en la web pública),
13 canciones en listas. Assets en `public/audio`, `public/covers` y `public/seeds`
(generados con `scripts/build_seed_assets.py`).

### Scripts

| Script | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo (`next dev -p 3000`) |
| `npm run build` | Build de producción (no toca la BD; funciona sin variables de entorno) |
| `npm start` | Servidor de producción (`next start`; usa `PORT` si se define) |
| `npm test` | Tests (Node test runner + `tsx`, PGlite en memoria) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:migrate` | Aplica `supabase/migrations/0001_init.sql` a la BD configurada |
| `npm run db:seed` | Trunca y siembra los datos demo en la BD configurada |
| `npm run db:reset` | Solo PGlite local: recrea `data/pglite`, migra y siembra |

## Interfaz (solo lectura)

Todas las páginas que consultan BD son dinámicas (`force-dynamic`), así que
`npm run build` funciona sin `DATABASE_URL` ni base de datos.

| Ruta | Contenido |
| --- | --- |
| `/` | Inicio: destacado (primera tendencia con audio), Tendencias, Recién subidas, Géneros y Creadores |
| `/library` | Biblioteca: búsqueda, filtros (género, BPM mín/máx, firmware, con vista previa), orden popular/reciente, grid/lista, sidebar escritorio y bottom sheet en móvil; estado sincronizado con la URL |
| `/song/[slug]` | Ficha: portada, creador y likes totales bajo la portada, reproductor, secciones, pistas con rejilla de pasos, INFO, descarga `.sloopsong`, contador de likes estático, listas públicas donde aparece y relacionadas |
| `/explore` | Explorar: tendencias, recién subidas, géneros y creadores |
| `/library/lists` | Tu biblioteca: listas públicas de la comunidad y aviso de que las personales llegarán con las cuentas |
| `/library/lists/[id]` | Detalle de lista pública; una lista privada o inexistente responde 404 |
| `/u/[username]` | Perfil público: avatar, bio, likes recibidos, canciones y listas públicas |
| `/upload` | Página «Próximamente» con los requisitos que se validarán; sin formulario |
| `/help` | Ayuda: qué se puede hacer, qué llegará con las cuentas, formato `.sloopsong`, créditos |
| `not-found` / `error` | 404 amable y error con botón Reintentar |

**Desactivado a propósito (sin controles falsos):** no hay botones `Entrar`,
`Crear cuenta`, like interactivo, `Añadir a lista`, `Nueva lista`, eliminar ni
subida. La cabecera muestra un chip `SOLO LECTURA`. No existen rutas `/api/auth/*`.
El único estado en `localStorage` es el volumen/silencio del reproductor.

**Reproductor persistente:** un único `<audio>` global en `PlayerProvider`
(`context/PlayerContext.tsx`). La cola sobrevive a la navegación con `next/link`;
barra inferior de 76 px en escritorio, mini-reproductor de 66 px sobre las pestañas
en móvil; play/pausa, anterior/siguiente, seek, volumen/silencio y atajo Espacio
(ignorando inputs, botones y diálogos). Enlaces por `/song/[slug]`.

## Supabase (PostgreSQL)

1. Crea un proyecto en Supabase.
2. Aplica el esquema: pega `supabase/migrations/0001_init.sql` en el SQL Editor
   **o** ejecuta `npm run db:migrate` con `DATABASE_URL` apuntando al proyecto.
   La migración es idempotente, crea tablas, índices, políticas RLS de solo
   lectura y no usa roles ni `CREATE DATABASE`.
3. Copia `.env.example` a `.env.local` y pega la cadena del **pooler de
   transacciones** (puerto 6543) en `DATABASE_URL`. La app usa `prepare: false`,
   pool de 1 conexión y SSL. (Next.js carga `.env.local` automáticamente; los
   scripts `tsx` también lo leen.)
4. Siembra los datos demo (opcional en producción): `npm run db:seed`.

RLS: `profiles`, `songs` y `likes` tienen SELECT público; `lists` solo
`is_public = true`; `list_songs` solo si su lista es pública. No hay políticas de
escritura: llegarán con Supabase Auth. Las consultas públicas filtran además
`is_public = true` de forma explícita.

La conexión real a Supabase **no se ha podido verificar** en este entorno al no
haber credenciales; el SQL se valida con PGlite (PostgreSQL en WASM) y con los tests.

## Vercel

1. Importa el repositorio en Vercel (framework detectado: Next.js).
2. Define `DATABASE_URL` (pooler de Supabase de transacciones; `prepare: false` ya
   está configurado en `lib/db.ts`) y, si aplica, `NEXT_PUBLIC_SITE_URL`.
3. Build: `npm run build`, salida estándar de Next.js. El build no necesita base
   de datos; las páginas que consultan BD son dinámicas.
4. Aplica la migración antes del primer despliegue (`supabase/migrations/0001_init.sql`
   o `npm run db:migrate`).

`R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` y
`R2_PUBLIC_BASE_URL` son opcionales y de servidor: sin ellas, `lib/storage.ts`
devuelve URLs locales root-relative (`/audio/...`, `/covers/...`, `/seeds/...`).
En esta fase no se escribe en R2 ni se instala su SDK; la integración real queda
pendiente de credenciales.

## Estructura

```
app/                       rutas App Router y páginas (Server Components)
components/                UI (SongCard, PlayerBar, LibraryBrowser, Modal, ui…)
context/                   PlayerProvider y ToastProvider (cliente)
lib/                       db, queries, seed, migrate, counts, storage, sloopsong, types, format
scripts/db.ts              migrate / seed / reset
supabase/migrations/       SQL de esquema, índices y RLS de lectura
tests/                     parser, consultas + seed + migración, storage
public/                    assets demo (seeds, covers, audio, fuentes, iconos)
scripts/build_seed_assets.py  generador reproducible de assets demo
.ai/                       plan, decisiones, diseño, revisión y capturas de auditoría
```

## Pendiente (fases siguientes)

- Autenticación con Supabase Auth, RLS de escritura, likes interactivos, listas
  personales y "Tu biblioteca" personal.
- Subida de canciones `.sloopsong` y almacenamiento en Cloudflare R2 (con SDK
  server-only y URLs firmadas).
- Verificación contra Supabase y R2 reales con credenciales del usuario.

## Notas y límites de esta fase

- **Sin paginación:** `/library` muestra hasta 24 canciones (las semillas son 12). Cuando la comunidad crezca habrá que añadir «Cargar más» o paginación; la consulta ya soporta `limit/offset` hasta 60.
- **Sin CSP estricta:** Next.js inyecta scripts de hidratación; se sirven cabeceras básicas (`nosniff`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`). Una CSP con nonce queda para la fase de auth/producción.
- El formato `.sloopsong` (SLOOP/FUN6) pertenece a SLOOP (GPL-3.0); el parser de
  `lib/sloopsong.ts` es una implementación propia basada en la descripción pública
  del formato, sin código GPL. Ver `THIRD_PARTY.md`.
- Las vistas previas de audio son una síntesis aproximada del patrón, no el motor
  FM-1.
- La entrega Vite/Express anterior queda conservada en la etiqueta `v0.1-vite`
  (commit `6f53493`), accesible desde el historial de git.
