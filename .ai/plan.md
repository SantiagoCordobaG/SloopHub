# SloopHub — plan de trabajo

## Objetivo

Construir la primera entrega de **SloopHub**, una biblioteca web para la comunidad del FM-1 donde se pueden publicar, descubrir, escuchar y guardar canciones `.sloopsong`, con likes, listas personales y presencia del creador.

## Alcance

- Aplicación web full-stack ejecutable en local con un solo `npm run dev`.
- Frontend React + TypeScript + Vite; backend Node + Express + SQLite (`better-sqlite3`); almacenamiento local de archivos en `data/uploads`.
- Sin servicios externos obligatorios (ni auth de terceros, ni CDN, ni base de datos remota).
- Datos de demostración precargados + el archivo real `techno01.sloopsong` aportado por el usuario.

## Fuera de alcance (esta entrega)

- Reproducción fiel del motor FM-1 o streaming desde hardware FM-1.
- Comentarios, estrellas/ratings numéricos, follows, notificaciones, mensajería, edición de canciones publicadas.
- OAuth, recuperación de contraseña por email, verificación de email, panel de moderación/admin.
- Despliegue en producción, CDN, almacenamiento S3, backups automáticos.
- App nativa, PWA offline, i18n.

## Requisitos

### R1 — Stack y scripts
- Un solo `package.json` en la raíz. TypeScript en cliente y servidor.
- Scripts: `dev`, `build`, `start`, `test`, `typecheck`, `db:reset`.
- `build` genera cliente en `dist/client` y servidor en `dist/server`; `start` sirve ambos desde Express.
- Configuración por entorno (`PORT`, `DATA_DIR`, `COOKIE_SECURE`, `APP_ORIGIN`) con valores por defecto de desarrollo.

### R2 — Lenguaje visual
- Fondo casi negro, superficies con borde fino, acento verde neón, textos claros.
- Tipografía **Terminus** y **Terminus Bold** servidas localmente desde `public/fonts/terminus/` (con `COPYING` OFL).
- Iconos **Fukiai** (SVG vendorizados desde `public/fukiai/icons/`, con `LICENSE` y `NOTICE` HPL 1.0). Los iconos se pintan con `mask-image` + `currentColor`. No existe icono de corazón en Fukiai: se dibuja un corazón propio coherente con el set.
- Escritorio: barra superior + sidebar de filtros + grid de tarjetas, según referencia 1.
- Móvil: cabecera compacta, destacado, filas horizontales, mini-reproductor persistente sobre barra inferior de 3 pestañas (Inicio / Buscar / Tu biblioteca), según referencia móvil.
- Sin estilos genéricos de dashboard: estética tracker/pixel, bordes rectos (radio ≤ 4px), sin gradientes decorativos salvo portadas.

### R3 — Biblioteca y descubrimiento
- `/` Inicio: destacado, tendencias, novedades, accesos a géneros.
- `/library` Biblioteca: búsqueda por título/artista/género/tags, filtros de género, rango BPM y firmware, orden `Populares` / `Recientes`, vista grid/lista.
- `/explore` Explorar: tendencias, recién subidas, géneros y creadores destacados.
- Sidebar de escritorio con browse (All Songs, Trending, New Releases) y filtros funcionales; el filtro `.sloopsong` es un chip estático que indica el formato.
- Tarjetas con portada, botón play, título, creador · género, likes y BPM. Estados vacíos, carga y error.

### R4 — Cuentas y sesiones
- Registro con username (3–24, `[a-z0-9_]`), nombre visible y contraseña (mín. 8), login, logout y `GET /api/auth/me`.
- Contraseñas con `scrypt` + salt; sesiones con token aleatorio guardado hasheado en SQLite y cookie `HttpOnly`, `SameSite=Lax`, `Secure` según entorno.
- Modal de acceso desde cualquier acción protegida; mensajes de error claros y en español.
- Cuenta demo documentada en README.

### R5 — Subir canción `.sloopsong`
- Solo usuarios autenticados. Formulario en `/upload`.
- Archivo `.sloopsong` obligatorio, máx. 6 MB. Validación estricta: JSON `format: "sloop-song"`, `version >= 1`, `objects` con ids permitidos (0 y 2–5), base64, longitud `len`, CRC32 `crc`, objeto 0 presente, `order` de 36 bytes si existe. Proyecto del objeto 0 debe ser FUN6 (SLOOP 2.6+); si no, error 422 explicativo.
- Extraer del proyecto: BPM, tonalidad (root + escala del primer track), pistas (motor y pasos activos por track), longitud del patrón máximo, secciones/orden (A–D, barras), duración estimada, firmware, y matriz de pasos para visualización.
- Campos: título (obligatorio, 2–80), género (lista), descripción (opcional, ≤ 500), tags (hasta 6), portada opcional (JPEG/PNG/WebP ≤ 3 MB), audio de vista previa opcional (MP3/OGG/WAV/M4A ≤ 15 MB).
- Si no hay portada, se genera una portada SVG determinista con la paleta del género y el título.
- Si no hay audio, la canción se publica sin vista previa reproducible y la UI lo indica; no se inventa audio para subidas de usuarios.
- Texto de ayuda visible: la vista previa debe adjuntarse porque el navegador no reproduce `.sloopsong` directamente.
- Después de subir, redirigir a la ficha de la canción.

### R6 — Ficha de canción `/song/:id`
- Escritorio en tres zonas: portada + creador; título + reproductor + secciones + pistas; panel INFO + acciones.
- **Debajo de la portada**: avatar, nombre y username del creador y **likes totales recibidos** por ese creador (suma de likes de todas sus canciones), con enlace a su perfil.
- Reproductor de la vista previa (si existe), duración, volumen, cola.
- Pills de secciones A–D con compases; visualización de pistas por pasos con colores (bajo azul, lead verde, chord amarillo, drums naranja).
- INFO: género, BPM, tonalidad, duración, firmware, formato, secciones.
- Acciones: Descargar `.sloopsong` (attachment, nombre seguro), Like (toggle), Añadir a lista (popover con checkboxes y crear lista), Eliminar si eres el creador (con confirmación).
- Descripción, tags y canciones relacionadas (mismo género, excluyendo la actual).
- Si no hay audio, botón de play deshabilitado con explicación accesible.

### R7 — Likes
- Un like por usuario y canción. Endpoints autenticados para dar/quitar; contador recalculado desde BD. El estado `liked` viaja en las respuestas si hay sesión.
- Corazón en tarjetas y ficha; animación discreta al marcar. Requiere sesión (abre modal de acceso si no la hay).

### R8 — Listas / colecciones
- Cualquier usuario autenticado puede crear listas, renombrarlas, cambiar visibilidad (privada por defecto / pública), eliminarlas y añadir/quitar canciones.
- Listas del usuario demo: **Techno**, **Quiero hacerlas**, **Para cover**.
- `/library/lists` (mis listas) y `/library/lists/:id` (detalle). Listas públicas visibles en el perfil del creador; privadas solo para el dueño (404 para el resto).
- Añadir/quitar canción desde la ficha y desde la lista; sin duplicados.

### R9 — Perfil de creador `/u/:username`
- Avatar determinista (pixel art generado desde username), nombre, username, bio corta opcional, likes totales recibidos, número de canciones, canciones publicadas y listas públicas.

### R10 — Reproductor persistente
- Contexto global con un único elemento `<audio>` que no se desmonta al navegar.
- Cola de reproducción construida al pulsar play en una tarjeta o ficha; siguiente/anterior, play/pausa, seek, volumen/mute, tiempo actual/total.
- Escritorio: barra fija inferior con portada, título, creador, controles y barra de progreso.
- Móvil: mini-reproductor fijo encima de las pestañas inferiores, con portada, título, play/pausa y progreso; ampliable o con controles táctiles.
- Atajo `Espacio` para play/pausa cuando el foco no está en un input/textarea/select; no interferir con el scroll.
- Persistencia del estado de sonido/volumen en `localStorage`; la canción en reproducción no necesita sobrevivir a un refresh.

### R11 — Contenido inicial
- 12 canciones (incluida `techno01` como canción real del usuario en la cuenta demo), 8 creadores ficticios documentados como demo, 12 portadas generadas localmente y 12 vistas previas de audio generadas localmente a partir de los patrones del `.sloopsong` (etiquetadas como vista previa web aproximada).
- Géneros variados: Techno, Trance, Synthwave, Lo-Fi, House, Ambient, Progressive, Electro. BPM variados (80–145), firmwares variados (SLOOP 2.6–2.8.5), fechas escalonadas y likes realistas.
- `techno01.sloopsong` conserva su contenido real: BPM 132, pistas ANALOG/GRAIN/SAMPLE/DRUMS, orden A–D.

### R12 — Seguridad y robustez
- SQL con sentencias preparadas; sin concatenación de entradas.
- Validación de todos los cuerpos/params con Zod o equivalente; errores JSON `{ error, code }` con estado HTTP correcto.
- Archivos subidos con nombre UUID y extensión validada por MIME + magic bytes; nunca se usa el nombre original como ruta. SVG no se acepta como portada subida.
- Límites de tamaño y número de campos en multipart. Límite de cuerpo JSON.
- Cookies `HttpOnly`, `SameSite=Lax`; en producción `Secure`; comprobación de `Origin` en mutaciones cuando `APP_ORIGIN` esté definido.
- Rate limit básico en login/registro (en memoria) y respuestas genéricas para credenciales inválidas.
- Autorización: solo el dueño borra su canción/edita sus listas; listas privadas ajenas no se filtran; endpoints de mutación exigen sesión.
- Nunca devolver `password_hash`, tokens ni rutas internas.
- Descarga con `Content-Disposition: attachment` y nombre saneado; streaming de audio con soporte de `Range`.
- Cabeceras básicas de seguridad (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`).
- Limpieza de archivos si falla la transacción de subida; borrado de archivos al eliminar canción.
- Sin secretos hardcodeados; `.env` opcional y `.gitignore` para `data/`.

### R13 — Documentación y terceros
- `README.md`: qué es, cómo arrancar, scripts, credenciales demo, arquitectura, límites conocidos, cómo reponer datos.
- `THIRD_PARTY.md`: Fukiai (HPL 1.0, enlace, licencia incluida), Terminus (OFL 1.1, `COPYING` incluido), referencia al formato `.sloopsong` de SLOOP (sin copiar código GPL).
- Página `/help`: cómo subir, formato, listas, likes, reproductor y créditos.
- `.ai/plan.md`, `.ai/decisions.md`, `.ai/review.md` mantenidos.

### R14 — Accesibilidad y responsive
- HTML semántico, landmarks, un `h1` por página, labels asociados, `aria-label` en botones icono, estados `aria-pressed`/`aria-current`, foco visible.
- Contraste AA para texto y controles; no comunicar solo por color.
- Navegación completa por teclado; modales con foco atrapado, Escape y retorno de foco.
- Sin scroll horizontal a 360, 390, 768, 1024 y 1440 px. Objetivos táctiles ≥ 44px en móvil.
- `prefers-reduced-motion` respetado.

### R15 — Pruebas y verificación
- Pruebas de integración del servidor con Node test runner + `supertest` sobre BD temporal: auth, sesión, subida válida, rechazo de CRC corrupto, formato inválido, like toggle, listas y permisos, búsqueda/filtros, likes totales del creador, descarga.
- Pruebas unitarias del parser `.sloopsong`.
- `npm test`, `npm run typecheck`, `npm run build` en verde.
- Verificación en navegador real (Playwright) de los flujos principales y capturas en escritorio (1440×900) y móvil (390×844), guardadas en `.ai/screenshots/`.

## Criterios de aceptación (ejecutables)

1. `npm run db:reset` → termina con código 0 e imprime el conteo de canciones, usuarios y listas; la BD queda en `data/sloophub.db`.
2. `npm test` → todas las pruebas pasan, código 0; incluye al menos un test que sube `techno01.sloopsong` y otro que rechaza una copia con CRC alterado.
3. `npm run typecheck` → código 0.
4. `npm run build` → código 0; existen `dist/client/index.html` y `dist/server/index.js`.
5. `PORT=3001 DATA_DIR=/tmp/sloophub-check npm start` + `curl -s localhost:3001/api/health` → `{"ok":true,...}`; `curl -s localhost:3001/api/songs?sort=popular` lista ≥ 12 canciones con `techno01` presente.
6. Flujo manual/Playwright en `http://localhost:3001`:
   - `/library` muestra grid de canciones y filtros; buscar "techno" y filtrar por género/BPM reduce resultados.
   - Abrir ficha de `techno01`; se ven creador y likes totales debajo de la portada, secciones y pistas.
   - Login con la cuenta demo; dar like incrementa el contador y persiste tras recargar; quitar like lo devuelve.
   - Crear lista "Prueba", añadir canción, verla en `/library/lists`, quitarla y eliminarla.
   - En `/upload`, subir una copia de `techno01.sloopsong` con título y género; redirige a la ficha y permite descargar el archivo.
   - Subir el mismo archivo con CRC alterado → error visible y no se crea canción.
   - Reproducir una canción, navegar a otra página (p. ej. `/explore`) y comprobar que el audio y el mini-reproductor siguen activos.
   - A 390×844: sin scroll horizontal; mini-reproductor visible sobre las 3 pestañas; portada, creador y likes legibles.
7. `git status` no muestra secretos, `data/`, `node_modules/`, `dist/` ni archivos basura (`.orig`, backups).
8. Revisión de seguridad: `curl -i` a like sin sesión → 401; acceso a lista privada ajena → 404; borrar canción ajena → 403; respuesta de auth sin `password_hash`.

## Archivos previsiblemente afectados

- Raíz: `package.json`, `package-lock.json`, `tsconfig*.json`, `vite.config.ts`, `index.html`, `README.md`, `THIRD_PARTY.md`, `.gitignore`, `.env.example`.
- Servidor: `server/**` (app, db, schema, auth, songs, upload/parser, seed, tests).
- Cliente: `src/**` (main, App, rutas, páginas, componentes, hooks, estilos, tipos).
- Assets: `public/fukiai/**` (ya vendorizado), `public/fonts/terminus/**` (ya vendorizado), `public/sample/techno01.sloopsong` (ya copiado), `public/covers/**`, `public/audio/**`, `public/seeds/**` (generados).
- Scripts de assets: `scripts/**`.
- Documentación: `.ai/**`, `README.md`, `THIRD_PARTY.md`.
- Datos en ejecución (ignorados): `data/**`.

---

# Fase 2 — Migración a Next.js + Supabase Postgres + R2 (sin autenticación)

> Iniciada el 2026-12-29 a petición del usuario tras aprobar la entrega Vite/Express. La entrega anterior queda preservada en el commit etiquetado `v0.1-vite` y en la rama `main`; la migración se desarrolla en una rama/worktree aparte y se integra al validarla.

## Objetivo

Migrar SloopHub a **Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4 + PostgreSQL (Supabase) + Cloudflare R2-ready**, lista para desplegar en **Vercel**, **sin implementar autenticación todavía**.

## Decisiones de alcance (fase 2)

- **Sin autenticación:** no hay login, registro, sesiones, cookies ni Supabase Auth. La web pública es de **solo lectura**.
- **Qué sigue funcionando:** Inicio, Biblioteca con búsqueda/filtros/orden/grid-lista, ficha de canción con creador y likes totales bajo la portada, reproductor persistente, Explorar, perfiles, listas públicas, descarga `.sloopsong`, ayuda y 404.
- **Qué se desactiva con mensaje claro (no controles muertos):** likes interactivos (se muestran contadores estáticos), añadir a lista, subida de canciones, "Tu biblioteca" personal. `/upload` muestra una página "Próximamente" explicando que llegará con las cuentas; `/library/lists` muestra las listas públicas de la comunidad y avisa de que las personales llegarán con las cuentas.
- **Datos:** las semillas actuales (12 canciones, 8 perfiles, 53 likes, 3 listas —2 públicas—, 13 canciones en listas) se migran a PostgreSQL. La lista privada "Quiero hacerlas" existe en BD pero no se expone en la web pública.
- **Fuera de alcance:** Supabase Auth, RLS de escritura, subida a R2, API de escritura, moderación, despliegue real en Vercel (no hay credenciales), migración de pnpm.

## Requisitos

### M1 — Stack y estructura
- Next.js 16 App Router + React 19 + TypeScript estricto; Tailwind CSS v4 (`@tailwindcss/postcss`, `@import "tailwindcss"`, tokens en `@theme`); npm.
- `app/` para rutas, `components/`, `lib/`, `scripts/`, `supabase/`, `public/` para assets existentes.
- Eliminar la app Vite/Express/SQLite de la rama de migración (`src/`, `server/`, `vite.config.ts`, `tsconfig.server.json`, `index.html`, dependencias express/better-sqlite3/etc.).
- Scripts: `dev` (next dev, puerto 3000), `build`, `start`, `test`, `typecheck`, `db:reset`, `db:seed`, `db:migrate`.

### M2 — Base de datos PostgreSQL (Supabase) con fallback local PGlite
- Esquema en `supabase/migrations/0001_init.sql`: `profiles` (id uuid PK, username único, display_name, avatar_seed, bio, created_at), `songs` (id uuid PK, slug único, title, creator_id FK, genre, description, tags text[], bpm, musical_key, duration_sec, firmware, format_version, sections jsonb, tracks jsonb, pattern_length, file_url, file_bytes, cover_url, audio_url, file_crc?, created_at), `likes` (user_id, song_id, created_at, PK), `lists` (id uuid PK, user_id, name, description, is_public, created_at, updated_at), `list_songs` (list_id, song_id, added_at, PK). Índices para slug, género, BPM, firmware, likes y listas.
- RLS habilitado con políticas **solo de lectura pública**: profiles/songs/likes visibles; lists solo `is_public = true`; list_songs solo los de listas públicas. Sin políticas de escritura. La migración debe ser válida en Supabase SQL Editor y en PGlite.
- `lib/db.ts`: interfaz `Db` con consultas parametrizadas. Si `DATABASE_URL` está definida, usa `postgres` (postgres.js) con opciones compatibles con Supabase/Vercel (`prepare: false`, pool pequeño, SSL require). Si no, usa `@electric-sql/pglite` persistente en `data/pglite` para desarrollo local y pruebas. `serverExternalPackages` en `next.config.ts` para `postgres` y `@electric-sql/pglite`.
- `lib/queries.ts`: consultas server-side puras y testeables (reciben `Db`): listado con búsqueda (`q` en título, creador, género, tags, descripción), filtros de género/BPM/firmware/`hasAudio`, orden `popular|newest`, `limit` máx. 60; detalle por slug con likes, creador y `creatorTotalLikes`; relacionadas (mismo género, 4); explorar (trending 6, newest 6, géneros con conteo, creadores con likes totales); listas públicas con collage; detalle de lista pública (privada → null); perfil con canciones, listas públicas, totalLikes y songCount. Nada de SQL concatenado.
- Los datos de assets se guardan como URLs: `/audio/<slug>.mp3`, `/covers/<slug>.webp`, `/seeds/<slug>.sloopsong`; el modelo admite URLs absolutas de R2 para el futuro.
- `lib/storage.ts`: adaptador R2-ready (`R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BASE_URL`) con URL pública y subida S3; fallback local si no hay R2. En esta fase no se usa para escrituras; incluir tests de configuración/URL. No es obligatorio instalar SDK si se deja una interfaz y se documenta; si se instala, que sea dependencia server-only.
- Scripts `scripts/db.ts`/`scripts/seed.ts`: aplican migración y siembran desde `public/seed-manifest.json` + parser `.sloopsong` portado a `lib/sloopsong.ts` (key, secciones, pistas, patternLength, formatVersion). UUIDs deterministas para perfiles/canciones/listas. `npm run db:reset` recrea PGlite local y siembra; `npm run db:seed` siembra la BD configurada; `npm run db:migrate` aplica migración. Imprimen conteos.

### M3 — Carga de datos y render en servidor
- Todas las páginas que consultan BD usan `export const dynamic = 'force-dynamic'` (o equivalente) para que `next build` funcione **sin** `DATABASE_URL`/BD en tiempo de build.
- Consultas server-side directas; sin rutas `/api` de lectura salvo que sean necesarias (los assets de semillas se sirven desde `public/`).
- `npm run build` sin variables de entorno debe terminar en 0; `npm run start` con PGlite local sembrado debe servir la app.

### M4 — Interfaz (paridad visual y funcional de solo lectura)
- Mantener la identidad visual aprobada: negro/verde neón, Terminus/Terminus Bold, iconos Fukiai + corazón propio, páginas centradas en escritorio, sidebar en biblioteca y ficha ≥1200 px, móvil con 3 pestañas y mini-reproductor.
- Migrar estilos a Tailwind v4 de forma pragmática: tokens en `@theme` y utilidades Tailwind para layout/espaciado donde sea claro; conservar CSS de componentes para las visualizaciones específicas (rejilla de pasos, portadas, pistas). No romper el diseño.
- Rutas: `/` Inicio; `/library` Biblioteca (búsqueda, filtros, orden, grid/lista, sidebar escritorio, sheet móvil; estado vacío/error); `/song/[slug]` ficha (portada, **creador y likes totales bajo la portada**, reproductor, secciones, pistas, INFO, descarga, contador de likes estático, nota de que los likes/listas personales llegan con cuentas, relacionadas); `/explore`; `/library/lists` (listas públicas + aviso de cuentas); `/library/lists/[id]` (lista pública; privada o inexistente → 404); `/u/[username]` (perfil, canciones, listas públicas); `/upload` (página "Próximamente" con requisitos y explicación, sin formulario); `/help` (actualizada: solo lectura, migración, créditos, aviso de audio aproximado); `not-found` y `error` amables.
- Cabecera: logo, nav `LIBRARY / EXPLORE / UPLOAD / HELP`, sin `ENTRAR`/`Crear cuenta`; a la derecha un chip discreto `SOLO LECTURA` (y en móvil solo logo). Sin botones muertos.
- Tarjetas: portada, play, título, creador · género, **contador de likes estático** (no botón), BPM. Ficha: sin botón de like interactivo ni "Añadir a lista"; mostrar likes como dato y una nota clara. No mostrar formularios ni modales de auth.
- Reproductor persistente: portar `PlayerProvider` + `<audio>` único a cliente Next, con cola, play/pausa, siguiente/anterior, seek, volumen/mute en localStorage, atajo Espacio y mini-reproductor móvil; debe sobrevivir a la navegación cliente entre rutas y no romperse con `next/link`.
- Enlaces internos con `next/link`; rutas por slug en canciones. Metadatos (`title`, description) por página; `lang="es"`.
- Accesibilidad: un `h1` por página, landmarks, foco visible, `aria-current`/`aria-pressed`, `aria-labelledby` válidos, alt en portadas, sin overflow horizontal 360–1920, objetivos táctiles ≥44 px, contraste AA.

### M5 — R2-ready y Vercel
- `.env.example` con `DATABASE_URL`, variables R2 y `NEXT_PUBLIC_SITE_URL`; sin secretos reales.
- `README.md` actualizado: cómo arrancar en local (PGlite), cómo usar Supabase (crear proyecto, ejecutar `supabase/migrations/0001_init.sql` o `npm run db:migrate`, `DATABASE_URL` del pooler, `npm run db:seed`), cómo desplegar en Vercel (importar repo, env `DATABASE_URL`, build `npm run build`), qué queda pendiente (auth, RLS de escritura, subida R2) y límites.
- `next.config.ts` con cabeceras básicas de seguridad (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`); no imponer una CSP que rompa Next.
- Sin procesos en segundo plano ni credenciales en el repo. `next build` y `next start` verificados.

### M6 — Pruebas y auditoría
- Tests con Node test runner + `tsx` + PGlite en memoria: migración+seed (conteos 12/8/53/3/13; 2 listas públicas), consultas (búsqueda Techno, filtro género, BPM, firmware, hasAudio, orden), ficha `techno01` (BPM 132, 4 secciones, 4 pistas, 5 likes, creador `santi_c`, totalLikes 9), listas públicas (privada no accesible), perfil, explore, parser `.sloopsong` (6 tests existentes), storage R2 config/URL.
- `npm test`, `npm run typecheck`, `npm run build` (sin env) y `next start` local con PGlite verificados.
- Auditoría Playwright en 1440×900 y 390×844 (y overflow 360/768/1024/1920): mismas comprobaciones visuales/funcionales de la entrega anterior adaptadas a solo lectura; reproductor persistente en navegación cliente; sin errores JS; sin overflow; capturas en `.ai/screenshots/migration-*.png`.
- No se puede verificar contra Supabase ni R2 reales sin credenciales: dejarlo explícito en README y en `.ai/review.md`.

## Criterios de aceptación (fase 2)

1. `npm run db:reset` (sin `DATABASE_URL`) → exit 0; imprime 12 canciones, 8 perfiles, 53 likes, 3 listas (2 públicas), 13 canciones en listas.
2. `npm test` → todos los tests pasan (consultas, seed, parser, storage, seguridad de listas privadas).
3. `npm run typecheck` → exit 0.
4. `npm run build` **sin variables de entorno** → exit 0; genera `.next/`.
5. `npm start` (o `next start`) con PGlite local → `/`, `/library`, `/song/techno01`, `/explore`, `/library/lists`, `/u/santi_c`, `/help`, `/upload` responden 200; `/library/lists/<privada>` y `/song/inexistente` → 404; no existe `/api/auth/*`.
6. Navegador real: `/library` muestra 12 canciones; búsqueda "Techno" → `Techno01` y `Rumble Machine`; filtro género Techno → 2; ficha `techno01` muestra creador con 9 likes recibidos, 4 secciones, 4 pistas; reproductor suena y persiste al navegar en cliente a `/explore`; móvil 390 con mini-reproductor sobre las 3 pestañas; sin overflow 360–1920; no hay botones de login/registro/like interactivo/subida; consola sin errores JS.
7. `README.md` y `.env.example` permiten a un tercero: clonar, `npm install`, `npm run db:reset`, `npm run dev`; y desplegar en Vercel con Supabase `DATABASE_URL` y migración aplicada.
8. `git diff` sin `server/`, `src/` antiguos, `data/`, `.next/`, secretos ni artefactos.

## Riesgos y mitigaciones (fase 2)

- **Sin credenciales Supabase/R2:** se valida con PGlite (Postgres real en WASM) y tests de configuración; la conexión real a Supabase y R2 queda marcada como no verificada hasta que el usuario configure `DATABASE_URL`/R2.
- **PGlite bajo Next.js:** puede necesitar `serverExternalPackages` y carga dinámica; si da problemas en `next dev`/`next start`, usar un adaptador de datos en scripts y/o `pglite-socket`; documentar. Nunca debe afectar el build de Vercel con `DATABASE_URL`.
- **Tailwind v4 + CSS heredado:** preflight puede alterar estilos; encapsular el CSS existente y comprobar visualmente. No reescribir las 3.800 líneas a utilidades si no aporta; usar tokens/utilidades donde sea claro.
- **Next 16 cambios de API** (`params`/`searchParams` Promise): consultar Context7 antes de codificar.
- **Vercel serverless + Postgres:** usar pooler de Supabase, `prepare:false`, pool pequeño y páginas dinámicas; documentar límites.
- **Pérdida de la versión anterior:** rama `main` con etiqueta `v0.1-vite` conserva la entrega Vite/Express.

## Archivos previsiblemente afectados (fase 2)

`app/**`, `components/**`, `lib/**`, `scripts/**`, `supabase/**`, `public/**` (assets existentes), `next.config.ts`, `postcss.config.mjs`, `tsconfig.json`, `package.json`, `package-lock.json`, `.env.example`, `README.md`, `THIRD_PARTY.md`, `.ai/**`.

## Riesgos y mitigaciones

- **Fidelidad del audio:** el navegador no reproduce `.sloopsong`. Mitigación: campo opcional de audio; las semillas usan una síntesis aproximada del patrón, etiquetada como vista previa web; se documenta que no es el motor FM-1.
- **Formato `.sloopsong`:** solo FUN6 (SLOOP 2.6+). Mitigación: validación estricta y error 422 claro; el archivo aportado es FUN6.
- **Licencia Fukiai HPL 1.0:** permite uso comunitario no comercial; no autoriza comercialización restringida. Mitigación: incluir LICENSE/NOTICE, documentar en THIRD_PARTY.md y avisar al usuario si el sitio se monetiza.
- **Compilación de `better-sqlite3`:** requiere binario nativo para Node 22. Mitigación: fijar versión compatible (`13.x`); si falla la instalación, usar `node:sqlite` como plan B documentado.
- **Alcance grande para una entrega:** se divide en bloques (backend → frontend → pulido) con criterios ejecutables y auditoría en cada bloque.
- **Sesiones en desarrollo sin HTTPS:** `Secure=false` por defecto; en producción exigir HTTPS + `COOKIE_SECURE=true`.
- **Derechos de las canciones:** la comunidad puede subir material de terceros; fuera de alcance la moderación. Mitigación: dejar claro en `/help` que se sube con permiso y añadir reporte en una entrega futura (no incluido).

---

# Fase 3 — Cuentas, subida web real y descargas verificadas

> Iniciada el 2026-12-29 a petición del usuario: «incorporar canciones reales y comprobar sus descargas; quiero subir nuestra canción `techno01.sloopsong`». El usuario eligió el alcance **formulario web con cuentas**.

## Objetivo

Permitir que una persona cree una cuenta, inicie sesión y suba por la web canciones `.sloopsong` reales (empezando por `techno01.sloopsong`), conservando el archivo original byte a byte y sirviendo su descarga con cabeceras correctas y comprobable por SHA-256.

## Alcance

- Autenticación propia sobre PostgreSQL/PGlite: registro, login, logout, sesión (`GET /api/auth/me`), cookie `HttpOnly`/`SameSite=Lax`, contraseñas con `scrypt`, sesiones con token hasheado en BD, rate limit básico en login/registro.
- Formulario real en `/upload` (solo con sesión): archivo `.sloopsong` obligatorio + título, género, descripción, etiquetas; portada opcional (JPEG/PNG/WebP ≤ 3 MB) y audio de vista previa opcional (MP3/OGG/WAV/M4A ≤ 15 MB). Si no hay portada se genera una SVG determinista. Si no hay audio, la canción se publica sin vista previa.
- Validación estricta del `.sloopsong` reutilizando `lib/sloopsong.ts` (formato, objetos, base64, `len`, CRC32, `order`, FUN6). Rechazo con `{ error, code }` y HTTP correcto.
- Almacenamiento por adaptador: local en `data/uploads/` (por defecto, desarrollo/pruebas) o Cloudflare R2 si están las 5 variables (`@aws-sdk/client-s3`, solo servidor, carga diferida). Los objetos nuevos se sirven por rutas propias (`/api/songs/<slug>/download`, `/api/media/<key>`) con `Content-Disposition: attachment`, `Content-Type`, `Content-Length`, SHA-256 y soporte de `Range` para audio.
- `public/seeds/techno01.sloopsong` pasa a ser **copia exacta** del `techno01.sloopsong` real del usuario (5376 bytes, sha256 `fd765720688b6a66086004ace5632c5de6a8f8e2acebac02f988c6561ae7150f`); la semilla guarda `file_bytes` y `file_sha256` reales. La descarga de `techno01` debe devolver esos bytes exactos.
- Cabecera con «Entrar» / «@usuario» + «Salir», modal de acceso/registro accesible; `/upload` con puerta de acceso para anónimos.
- Actualizar `/help`, `README.md`, `THIRD_PARTY.md`, `.env.example` y `.ai/*` para reflejar el nuevo estado.

## Fuera de alcance (fase 3)

- Likes interactivos, listas personales, eliminar/editar canciones, edición de perfil, ajustes de cuenta.
- Recuperación de contraseña por email, verificación de email, OAuth, Supabase Auth, moderación, reportes.
- Subida directa firmada a R2 para cuerpos > 4,5 MB (límite de Vercel serverless); se documenta como pendiente.
- Paginación de `/library`, CSP estricta, notificaciones.

## Requisitos

### F3-R1 — Migración y sesiones
- `supabase/migrations/0002_auth_upload.sql` idempotente: `public.user_credentials` (`user_id` PK FK `profiles`, `password_hash`) y `public.sessions` (`token_hash` PK, `user_id` FK, `expires_at`, `created_at`) con RLS activo y **sin políticas**; `ALTER TABLE public.songs ADD COLUMN IF NOT EXISTS file_sha256 text`.
- `lib/migrate.ts` aplica todos los `supabase/migrations/*.sql` en orden alfabético (idempotente; sigue funcionando con PGlite y con `DATABASE_URL`).
- Nunca se selecciona ni devuelve `password_hash` en APIs públicas; las credenciales viven fuera de `profiles`.

### F3-R2 — Autenticación
- `lib/auth.ts`: `hashPassword`, `verifyPassword` (`scrypt` + salt, `timingSafeEqual`), `registerUser`, `loginUser`, `createSession`, `findSessionUser`, `destroySession`, validaciones de username `^[a-z0-9_]{3,24}$`, displayName 1–40, password 8–200. Sesiones: token aleatorio 32 bytes base64url; se guarda solo sha256; TTL 30 días; limpieza de expiradas.
- Rutas: `POST /api/auth/register` (201 + cookie; 409 username existente; 422 validación), `POST /api/auth/login` (200 + cookie; 401 genérico si falla; 429 rate limit), `POST /api/auth/logout` (204 y cookie borrada), `GET /api/auth/me` (200 `{ user }` o `{ user: null }`).
- Cookie `sloophub_session`: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age` 30 días, `Secure` si `COOKIE_SECURE=true` o (`NODE_ENV=production` y `COOKIE_SECURE!=='false'`). Comprobación de `Origin` en mutaciones cuando el navegador lo envía. Rate limit en memoria para login/registro.
- Formato de error JSON `{ error, code }`, mensajes en español, sin filtrar si el usuario existe en login.

### F3-R3 — Almacenamiento y descarga
- `lib/storage.ts`: configuración R2 existente + adaptador `ObjectStorage` con `put/get/delete`; local en `UPLOAD_DIR` o `data/uploads` por defecto, con claves `songs/<uuid>.sloopsong`, `covers/<uuid>.<ext>`, `audio/<uuid>.<ext>` y validación estricta de clave (sin path traversal); R2 con `@aws-sdk/client-s3` (cliente inyectable para tests) cuando esté configurado. Corregir `publicUrl`: las rutas root-relative (`/covers/...`) se devuelven tal cual; las claves relativas usan el adaptador (`/api/media/<key>` en local, base pública R2 si está configurado).
- `GET /api/songs/[slug]/download`: busca la canción por slug; para subidas lee `songs/<id>.sloopsong` del adaptador; para semillas root-relative `/seeds/*.sloopsong` lee `public/` con validación; responde `Content-Type: application/octet-stream`, `Content-Disposition: attachment; filename="<slug>.sloopsong"`, `Content-Length`, `ETag`/`X-Content-SHA256` si existe y los bytes exactos (200/404 JSON).
- `GET /api/media/[...key]`: sirve portadas/audio subidos con `Content-Type` correcto, cache inmutable, `Accept-Ranges: bytes` y `Range` (206/416) para audio.
- `lib/queries.ts`: `downloadUrl` de toda canción = `/api/songs/<slug>/download`.

### F3-R4 — Subida
- `POST /api/songs` (multipart `FormData`, `runtime = 'nodejs'`): exige sesión (401 JSON si no); límite de cuerpo y por archivo; campos `file` (`.sloopsong`, ≤ 6 MB, extensión obligatoria), `title` (2–80), `genre` (uno de `GENRES`), `description` (≤ 500), `tags` (hasta 6, cada una ≤ 24, sin control), `cover` opcional (JPEG/PNG/WebP ≤ 3 MB, magic bytes + extensión coherente; SVG rechazado), `audio` opcional (MP3/OGG/WAV/M4A ≤ 15 MB, magic bytes + extensión/MIME coherentes).
- Parseo con `parseSloopSong`; errores de `SloopError` → su status y code (CRC alterado → 422 `CRC_MISMATCH`, FUN5 → 422 `UNSUPPORTED_PROJECT`, etc.). `creator_id` sale de la sesión, nunca del cliente.
- Slug único derivado del título (`slugify` + sufijo `-2`, `-3`… si colisiona). `id = crypto.randomUUID()`; claves de almacenamiento derivadas del id, nunca del nombre original.
- Portada ausente → SVG determinista generado (paleta por género, XML escapado) guardado como `covers/<id>.svg`. Audio ausente → `audio_url = NULL`.
- Inserta la canción con BPM, tonalidad, duración, firmware, versión, secciones, pistas, `pattern_length`, `file_bytes`, `file_crc` (CRC del proyecto), `file_sha256` (sha256 del archivo original), `file_url = /api/songs/<slug>/download`, `cover_url`, `audio_url`; transacción + limpieza de objetos si falla. Respuesta 201 `{ song: { slug, ... } }`.

### F3-R5 — Interfaz
- `context/AuthContext.tsx` + `components/AuthModal.tsx`: carga inicial de `/api/auth/me`, `openAuth('login'|'register')`, login/registro/logout con toasts; modal accesible con pestañas, errores visibles, `autocomplete`, foco atrapado (reutiliza `Modal`).
- `components/Header.tsx`: sustituir el chip «Solo lectura» por «Entrar» (abre modal) o `@username` (enlace al perfil) + «Salir». En móvil sin overflow a 360 px.
- `app/upload/page.tsx`: anónimo → puerta con «Entrar» y «Crear cuenta»; con sesión → formulario real (dropzone/input de archivo, título, género, descripción, etiquetas, portada, audio) con requisitos visibles, estado de envío, errores del servidor y redirección a `/song/<slug>` al terminar. Sin controles muertos.
- Ficha `/song/[slug]`: actualizar la nota de solo lectura (la subida ya existe; likes/listas personales siguen pendientes).
- `/help` y `README.md`: explicar registro/login, subida, límites, almacenamiento local/R2, descarga y lo que sigue pendiente.

### F3-R6 — Pruebas
- `tests/auth.test.ts`: registro válido, username duplicado, validaciones, hash no es la contraseña, login correcto/incorrecto, sesión válida/expirada/revocada, limpieza.
- `tests/upload.test.ts`: subida de `techno01.sloopsong` real a PGlite memoria + directorio temporal; campos extraídos (BPM 132, 4 secciones, 4 pistas, CRC, `file_bytes` 5376, `file_sha256`); descarga devuelve bytes idénticos (sha256); CRC alterado → 422 y sin fila ni archivos; FUN5/no-JSON; validaciones de título/género/tags; slug duplicado; portada inválida y válida; audio válido; limpieza ante fallo; control de sesión.
- `tests/storage.test.ts`: adaptador local put/get/delete/clave inválida; `publicUrl` root-relative vs clave; R2 con cliente inyectado (put/get/delete llaman a las órdenes correctas).
- `tests/queries.test.ts`: actualizar `downloadUrl` a `/api/songs/techno01/download`; comprobar que el seed de `techno01` guarda `file_sha256` real y `file_bytes` 5376; `public/seeds/techno01.sloopsong` es byte a byte el archivo real del usuario.
- `npm test`, `npm run typecheck`, `npm run build` (sin env) en verde.

## Criterios de aceptación (fase 3)

1. `npm run db:reset` (sin `DATABASE_URL`) → exit 0; conteos 8 perfiles, 12 canciones, 53 likes, 3 listas (2 públicas), 13 en listas; `public/seeds/techno01.sloopsong` sha256 `fd765720688b6a66086004ace5632c5de6a8f8e2acebac02f988c6561ae7150f`.
2. `npm test` → todas las pruebas pasan (incluye auth, subida, descarga sha256, CRC alterado, storage); exit 0.
3. `npm run typecheck` → exit 0.
4. `npm run build` sin variables de entorno → exit 0.
5. Con `next start -p 3021` y PGlite local recién sembrado:
   - `curl -s -i -X POST http://localhost:3021/api/auth/register` con JSON válido → 201, `Set-Cookie: sloophub_session=...; HttpOnly; SameSite=Lax; Path=/`; `/api/auth/me` con cookie → usuario; sin cookie → `{"user":null}`.
   - `POST /api/auth/login` con contraseña incorrecta → 401; correcta → 200 y cookie nueva; `POST /api/auth/logout` → 204 y cookie vacía; `/api/auth/me` con la cookie antigua → `{"user":null}`.
   - `POST /api/songs` sin cookie → 401. Con cookie + `-F file=@techno01.sloopsong -F title=... -F genre=Techno` → 201 con `slug`; ficha `/song/<slug>` → 200; `curl -s -D - http://localhost:3021/api/songs/<slug>/download` → 200, `Content-Disposition: attachment; filename="<slug>.sloopsong"`, `Content-Type: application/octet-stream`; `sha256sum` del cuerpo = `fd765720688b6a66086004ace5632c5de6a8f8e2acebac02f988c6561ae7150f`.
   - Copia con CRC alterado → 422 `{"code":"CRC_MISMATCH"}` y el listado no gana canciones.
   - `curl -s http://localhost:3021/api/songs/techno01/download | sha256sum` → mismo sha256 real; cabecera `attachment`.
6. Navegador real (Playwright, 1440×900 y 390×844):
   - Anónimo: cabecera muestra «Entrar»; `/upload` muestra puerta de acceso sin formulario.
   - Registro desde el modal → sesión iniciada (cabecera `@usuario` + «Salir»), sin errores de consola.
   - `/upload` muestra formulario; subir `techno01.sloopsong` con título/género → redirige a `/song/<slug>`; la ficha muestra portada generada, BPM 132, 4 secciones, 4 pistas, creador = usuario logueado, botón de descarga; descarga real desde el botón → sha256 `fd76…150f`.
   - Descargar `techno01` de la semilla desde la ficha → sha256 `fd76…150f`.
   - «Salir» cierra sesión; `/upload` vuelve a la puerta; sin overflow horizontal a 360–1920; sin errores JS.
7. `git status` sin `data/`, `.next/`, secretos ni archivos basura; cambios limitados al alcance.

## Riesgos y mitigaciones (fase 3)

- **Supabase Auth no verificable sin credenciales:** se usa auth propia sobre PostgreSQL (funciona igual con PGlite y con `DATABASE_URL` de Supabase). Las tablas de credenciales/sesiones tienen RLS sin políticas; las escrituras pasan solo por rutas server-side. Se documenta que migrar a Supabase Auth queda como opción futura.
- **R2 real sin credenciales:** adaptador R2 con `@aws-sdk/client-s3` probado con cliente inyectado; la subida real a R2 queda marcada como **no verificada**.
- **Límite de 4,5 MB de Vercel en el cuerpo de funciones:** el formulario sirve para `.sloopsong` reales pequeños (techno01 = 5,3 KB) y audios moderados; para archivos mayores hará falta subida firmada directa a R2 (fuera de alcance, documentado).
- **Sesiones en memoria/BD y rate limit por instancia:** suficiente para desarrollo/una instancia; documentado.
- **`db:reset` borra subidas locales:** se limpia `data/uploads` junto con PGlite; documentado como operación destructiva de desarrollo.
- **Regresión de la fase 2:** los tests existentes (22) deben seguir en verde, ajustando solo lo que cambia por diseño (`downloadUrl`, `publicUrl` root-relative).

## Archivos previsiblemente afectados (fase 3)

`supabase/migrations/0002_auth_upload.sql`, `lib/{auth,upload,storage,queries,seed,migrate}.ts`, `scripts/db.ts`, `app/api/**`, `app/upload/page.tsx`, `app/song/[slug]/page.tsx`, `app/help/page.tsx`, `app/layout.tsx`, `app/globals.css`, `components/{Header,AuthModal,UploadForm}.tsx`, `context/AuthContext.tsx`, `public/seeds/techno01.sloopsong`, `tests/*.test.ts`, `package.json`, `package-lock.json`, `THIRD_PARTY.md`, `.env.example`, `README.md`, `.ai/*`.

### Diagnóstico acotado — timeout de `/library` con Supabase

**Objetivo:** aislar si las lecturas se atascan por el modo de conexión, sin depender de Next.js.

1. Leer `listSongs`, `getPublicLists` y `getLibraryFacets` mediante `createDb`, usando los filtros de `/library` sin parámetros. Comparar la ejecución en serie y en paralelo con el pooler configurado; usar en paralelo el puerto de sesión como control, solo en memoria.
2. Ejecutar el diagnóstico con `timeout --kill-after=2s 20s env -u DATABASE_URL node --env-file=.env.local --import tsx --input-type=module -`. Debe informar tiempo, resultado o timeout de cada caso, sin credenciales, y cerrar sus conexiones.
3. Registrar diferencias y límite de la evidencia en `.ai/review.md`. `git status --short` solo debe sumar los cambios de documentación a los ya existentes.

**Fuera de alcance:** escribir en Supabase/R2, resembra, cambios de código o de `.env.local`, reinicios y despliegue. Una prueba de lectura satisfactoria no valida por sí sola la autenticación ni la subida.

### Estado final de la fase 3 (2026-12-29)

- **Estado:** fase 3 completada, desplegada y verificada en producción en
  https://sloop-hub.vercel.app (commit de código `a3b771b`, commit de docs `9107863`, ambos en
  `origin/master`).
- **Verificación local:** `npm test` 55/55; `npm run typecheck` 0; `npm run build` 0 sin avisos.
- **Verificación HTTP:** local y producción (`/` 200, `/library` 200 con 12 tarjetas, `/upload`
  200, `/help` 200, `/api/auth/me` → `{"user":null}`). Sin errores de runtime en el deployment
  nuevo.
- **Navegador real (Playwright, 1440×900 y 390×844):** 59/61 PASS; los 2 fallos son del script
  (el 401 esperado del login incorrecto y prefetch `?_rsc=` cancelados). Flujo verificado:
  registro → subida de `techno01.sloopsong` → ficha con portada SVG en R2 → descarga con
  sha256 `fd765720688b6a66086004ace5632c5de6a8f8e2acebac02f988c6561ae7150f`; descarga de
  `techno01` semilla con el mismo sha256; logout/login; móvil sin overflow; a11y OK.
- **Servicios reales:** Supabase con migraciones `0001_init.sql` y `0002_auth_upload.sql`
  aplicadas (7 tablas con RLS) y datos demo (8 perfiles, 12 canciones, 53 likes, 3 listas —2
  públicas—, 13 canciones en listas); R2 real verificado (PutObject, lectura pública de
  portada/audio con `Range`, GetObject y DeleteObject) y con 0 objetos al cierre. Datos de
  prueba limpiados en Supabase y R2.
- **Configuración de producción:** Vercel `sloop-hub` (Hobby, Node 26.x, Fluid, región `iad1`,
  timeout 300 s); variables en Production: `DATABASE_URL` (Transaction pooler Supabase, puerto
  6543, `max_pipeline: 1` en `lib/db.ts`), `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`,
  `R2_PUBLIC_BASE_URL`, `NEXT_PUBLIC_SITE_URL`; sin `COOKIE_SECURE=false`. Deploy automático al
  hacer push a `master` (integración Git; deploy key SSH con write access). Detalle en
  `.ai/decisions.md` (D15, D16) y `.ai/review.md` (rondas 12–17).
- **Pendientes fuera de alcance:** me gusta interactivos, listas personales/«Tu biblioteca»
  personal, editar/eliminar canciones; Supabase Auth y RLS de escritura; recuperación y
  verificación por email; subida firmada directa a R2 para cuerpos >4,5 MB; CSP estricta con
  nonce; paginación de `/library`.

---

# Fase 4 — Portadas subidas: conversión automática a WebP y resolución reducida

> Iniciada el 2026-12-29 a petición del usuario: «cada imagen que se suba se convierta en WebP automáticamente para reducir al máximo el peso, y que la resolución también sea baja; si no podemos adaptar la resolución, que sea obligatoria para el usuario una resolución».

## Objetivo

Toda portada de canción subida por el usuario se convierte en el servidor a **WebP** (calidad 72, sin metadatos), redimensionada para no superar **600×600 px** y con un **mínimo obligatorio de 200×200 px**; la resolución se adapta automáticamente, así que el usuario no elige resolución.

## Alcance

- Única imagen que se sube hoy en la app: campo `cover` (portada) de `POST /api/songs` → `lib/upload.ts` (`prepareCover`). No hay avatares ni otras subidas de imagen.
- Conversión server-side con `sharp` (ya instalado como dependencia transitiva de `next@16.5.3`, versión 0.35.6; se declara dependencia directa `^0.35.6`).
- Reglas: entrada JPEG/PNG/WebP ≤ 3 MB por magic bytes (igual que antes); salida siempre `covers/<uuid>.webp` (`contentType: image/webp`), `cover_url` en BD y almacenamiento `.webp`; centro-crop para encajar en 600×600 sin ampliar imágenes pequeñas; orientación EXIF aplicada (`rotate()`); metadatos EXIF/GPS eliminados; límite de entrada 24 MP (`limitInputPixels`) contra bombas de descompresión; imágenes corruptas o con magia válida pero contenido ilegible → 400 `INVALID_COVER`; imágenes con lado menor < 200 px → 400 `INVALID_COVER` (mensaje claro).
- Aviso en el formulario `/upload`, página `/help` y `README.md`: la portada se convierte a WebP y se ajusta a 600×600 máx. (mín. 200×200).
- Portada SVG generada (cuando no se sube imagen) se mantiene igual: no es una imagen subida.
- Tests de `tests/upload.test.ts` actualizados y ampliados (conversión, redimensión, reducción de peso, PNG con alfa, corrupta, demasiado pequeña, límite de píxeles).

## Fuera de alcance

- Migrar portadas ya existentes (en producción solo hay una canción con portada SVG generada, no subida).
- Convertir el audio de vista previa (no es imagen) ni cambiar sus límites.
- Selector de resolución en el cliente (la adaptación automática lo hace innecesario).
- Cambios de esquema, de almacenamiento (R2/local), de auth, de UI más allá de textos de ayuda; despliegue o escritura en Supabase/R2 de producción.

## Requisitos

- **W1:** dependencia directa `sharp` en `package.json` (rango `^0.35.6`, coherente con el lock) y `'sharp'` en `serverExternalPackages` de `next.config.ts`.
- **W2:** `lib/upload.ts`: `prepareCover` asíncrona; convierte a WebP q72, effort 4, `resize({ width: 600, height: 600, fit: 'cover', position: 'centre', withoutEnlargement: true })`, `.rotate()`, sin metadatos; rechaza < 200×200 (`MIN_COVER_DIMENSION`), > 24 MP y decodificación fallida con 400 `INVALID_COVER`; conserva las validaciones de tamaño (3 MB), magic bytes, extensión y MIME; salida `keySuffix: 'webp'`, `contentType: 'image/webp'`.
- **W3:** manejo de errores de `sharp` sin filtrar detalles internos y sin residuos en storage/BD (se mantiene la limpieza existente).
- **W4:** textos de ayuda actualizados en `components/UploadForm.tsx` (hint del campo y lista de requisitos), `app/help/page.tsx` y `README.md` (sección de subida).
- **W5:** tests: los existentes siguen pasando (actualizando los que esperaban `.png` en portada subida); nuevos tests deterministas que generan imágenes reales con `sharp` en memoria y comprueban: salida WebP con cabecera RIFF/WEBP, dimensiones ≤ 600×600, peso reducido frente al original, alfa preservado, BD con `cover_url` `.webp`, y rechazos (corrupta, < 200×200, > 24 MP) sin filas ni archivos residuales.
- **W6:** documentación de trabajo: `.ai/decisions.md` (D19) y `.ai/review.md` (ronda de auditoría) actualizados; sin tocar datos de producción.

## Criterios de aceptación (ejecutables)

1. `npm test` → exit 0, todos los tests pasan, incluidos los nuevos de conversión WebP/redimensión/rechazos.
2. `npm run typecheck` → exit 0.
3. `npm run build` (sin variables de entorno) → exit 0.
4. Un test sube una portada PNG/JPEG grande (p. ej. 1600×1200) y verifica que el objeto guardado es `covers/<uuid>.webp`, `image/webp`, de dimensiones ≤ 600×600 y de menor tamaño que la entrada; y que `songs.cover_url` apunta a `.webp`.
5. Un test sube una portada de lado menor < 200 px y otro una imagen corrupta con cabecera PNG → 400 `INVALID_COVER`, sin fila nueva ni archivos en storage.
6. `git diff --stat` limitado a `package.json`, `package-lock.json`, `next.config.ts`, `lib/upload.ts`, `tests/upload.test.ts`, textos de ayuda (`components/UploadForm.tsx`, `app/help/page.tsx`, `README.md`) y `.ai/*`; sin archivos basura.

## Archivos previsiblemente afectados

`package.json`, `package-lock.json`, `next.config.ts`, `lib/upload.ts`, `tests/upload.test.ts`, `components/UploadForm.tsx`, `app/help/page.tsx`, `README.md`, `.ai/plan.md`, `.ai/decisions.md`, `.ai/review.md`.

## Riesgos

- `sharp` en Vercel (Node 26, linux-x64): ya lo usa Next.js 16 para optimización de imágenes; se declara dependencia directa y external package para evitar fallos de bundling. No verificable en Vercel sin desplegar (fuera de alcance).
- Imágenes WebP animadas: se decodifica solo el primer fotograma (salida estática), lo que reduce peso; aceptable para portadas.
- Imágenes con perfil de color/EXIF raro: `sharp` puede rechazarlas; se devuelve 400 explicativo.
- Calidad visual: q72 a 600 px puede mostrar artefactos en fotos con detalle; mitigable subiendo calidad si el usuario lo pide (parámetro único).

---

# Fase 4 — Protecciones de cupo y abuso (Cloudflare + límites propios)

> Iniciada el 2026-12-29 a petición del usuario: «implementa medidas de seguridad con Cloudflare», tras comprobar que los rate limits en memoria no son compartidos, no hay cuotas de almacenamiento y R2 cobra los excedentes del plan gratuito (10 GB-mes).

## Objetivo

Evitar que el uso normal o abusivo agote los planes gratuitos (Vercel Hobby, Supabase Free y sobre todo R2) con límites compartidos en Postgres, cuotas de subida, caché de datos públicos, Turnstile opcional de Cloudflare y mejor caché de objetos R2.

## Fuera de alcance

- Configurar la cuenta de Cloudflare (budget alerts, widget Turnstile, reglas WAF/rate limiting): requiere dashboard o API token que no está en esta máquina. Se documentan los pasos exactos en README.
- Dominio propio detrás de Cloudflare: producción sigue en `sloop-hub.vercel.app` (sin proxy Cloudflare).
- Subida firmada directa a R2, edición/borrado de canciones, panel admin.
- Hacer obligatorio Turnstile en local (sin claves se mantiene el flujo actual).
- Commit, push o despliegue: los cambios quedan en el árbol de trabajo (D19 — WebP — sigue sin commit y no debe perderse).

## Requisitos

### F4-R1 — Migración `0003_abuse_limits.sql` (idempotente)
- `songs.storage_bytes bigint NOT NULL DEFAULT 0`; backfill `COALESCE(file_bytes, 0)` para filas existentes.
- Tabla `public.rate_limits (key text PRIMARY KEY, count integer NOT NULL, reset_at bigint NOT NULL)` con índice por `reset_at`, RLS activo y sin políticas (escrituras solo server-side).
- Válida en PGlite y Supabase; `migrate()` la aplica en orden.

### F4-R2 — Rate limit compartido en Postgres
- Sustituir el limiter en memoria por uno respaldado por `rate_limits` con upsert atómico (ventana fija, reloj inyectable) y limpieza de claves expiradas.
- Límites: login 10/10 min por IP, registro 5/10 min por IP, subida 20/h por usuario; mismas respuestas 429 `RATE_LIMITED` + `Retry-After`.
- Sin estado en memoria: dos instancias contra la misma BD comparten el contador.

### F4-R3 — Cuotas de almacenamiento
- `lib/quotas.ts` con configuración por entorno (valores por defecto): `QUOTA_MAX_SONGS_PER_USER=50`, `QUOTA_MAX_STORAGE_MB_PER_USER=500`, `QUOTA_MAX_SONGS_TOTAL=1000`, `QUOTA_MAX_STORAGE_MB_TOTAL=8000` (margen de 2 GB sobre los 10 GB gratis de R2).
- `createSongFromUpload` calcula `storageBytes` (`.sloopsong` + portada + audio) y lo guarda en `storage_bytes`. Comprueba cuota por usuario y global antes de escribir objetos y de nuevo dentro de la transacción del INSERT con `pg_advisory_xact_lock` (sin carreras).
- Al excederla: HTTP 403 `QUOTA_EXCEEDED` con mensaje en español; sin fila ni objetos residuales.

### F4-R4 — Caché de datos públicos
- `lib/cached-queries.ts` con `unstable_cache` (revalidate 60 s, tag `catalog`) para las consultas de páginas públicas (inicio, explorar, biblioteca, ficha, perfiles, listas).
- Tras una subida, invalidar el tag en `POST /api/songs` (`revalidateTag('catalog', { expire: 0 })`) para que la canción aparezca de inmediato.
- `npm run build` sin variables de entorno sigue en 0 (las páginas siguen dinámicas; solo se cachean datos).

### F4-R5 — Turnstile de Cloudflare (opcional por entorno)
- `lib/turnstile.ts`: `isTurnstileEnabled` (solo si `TURNSTILE_SECRET_KEY` no está vacía) y `verifyTurnstileToken` contra `https://challenges.cloudflare.com/turnstile/v0/siteverify` con timeout de 5 s, `fetch` inyectable para tests. Sin secreto → `ok` (skip). Con secreto: token ausente → 400 `TURNSTILE_REQUIRED`; fallo de Cloudflare/red/JSON → 503 `TURNSTILE_UNAVAILABLE`; `success !== true` → 403 `TURNSTILE_FAILED`. Nunca registrar token ni secreto.
- Aplicar en `POST /api/auth/login`, `POST /api/auth/register` (campo JSON `turnstileToken`) y `POST /api/songs` (campo de formulario `turnstileToken`), después del rate limit y antes de la lógica sensible.
- Cliente: `components/TurnstileWidget.tsx` (script oficial explícito, tema oscuro, callbacks de token/expirado/error) en `AuthModal` y `UploadForm`; si `NEXT_PUBLIC_TURNSTILE_SITE_KEY` está vacía no renderiza nada y el flujo es el actual. Tras un envío fallido, remontar el widget para obtener token nuevo. `AuthContext` añade `turnstileToken?: string` a login/registro.
- `.env.example` documenta ambas variables; los pasos para crear el widget y añadirlo a Vercel quedan en README.

### F4-R6 — R2: caché de objetos
- `createR2Storage.put` añade `CacheControl: 'public, max-age=31536000, immutable'` al `PutObjectCommand` (portadas y audios inmutables; reduce operaciones Class B al servirse desde el borde de Cloudflare). Test del cliente inyectado lo comprueba.

### F4-R7 — Documentación y operación
- README: sección «Protección de cupo y abuso (Cloudflare)» con lo que hace la app y los pasos manuales en Cloudflare: budget alert (Billing > Billable Usage, solo aviso por email), notificaciones de uso R2 (R2 no tiene spending cap duro), creación del widget Turnstile y variables en Vercel + redeploy, y reglas WAF/rate limiting opcionales si se usa dominio propio proxied.
- `/help` y README reflejan cuotas (50 canciones / 500 MB por cuenta; límites globales) y verificación anti-bots cuando está activa. `.env.example` añade las variables nuevas.

## Criterios de aceptación (fase 4)

1. `npm test` → exit 0; incluye tests nuevos de: rate limiter BD (compartido, bloqueo, ventana, limpieza), cuotas (por usuario, global, bytes, sin residuos en storage/BD), Turnstile (skip, éxito, fallo, error de red, sin token), `CacheControl` en R2, y los 58 existentes siguen en verde.
2. `npm run typecheck` → exit 0; `npm run build` sin variables de entorno → exit 0.
3. `npm run db:reset` → exit 0; la BD contiene `songs.storage_bytes` y `rate_limits` (verificado por test/consulta).
4. Con Turnstile sin claves (entorno local/tests), login, registro y subida funcionan igual que antes (cubierto por tests existentes); con secreto y `fetch` simulado se aplican los códigos 400/403/503.
5. Código revisado: sin tokens/secretos en logs; limpieza de objetos si falla la cuota; tag `catalog` invalidado tras subir; páginas públicas usan las consultas cacheadas.
6. Documentación actualizada (README, `/help`, `.env.example`, `.ai/plan.md`, `.ai/decisions.md`, `.ai/review.md`).

## Archivos previsiblemente afectados

`supabase/migrations/0003_abuse_limits.sql`, `lib/{rate-limit,quotas,turnstile,cached-queries,upload,storage}.ts`, `app/api/auth/{login,register}/route.ts`, `app/api/songs/route.ts`, páginas públicas que consultan BD, `components/{AuthModal,UploadForm,TurnstileWidget}.tsx`, `context/AuthContext.tsx`, `app/globals.css`, `tests/*.test.ts`, `.env.example`, `README.md`, `app/help/page.tsx`, `.ai/*`.

## Riesgos y mitigaciones

- **Romper D19 (WebP sin commit):** el árbol ya tiene cambios sin commitear en `lib/upload.ts`, `tests/upload.test.ts`, etc.; hay que editar encima sin revertirlos.
- **Caché obsoleta tras subir:** `revalidateTag('catalog', { expire: 0 })` en la ruta de subida; TTL de 60 s como respaldo.
- **Turnstile sin claves en producción:** inactivo hasta que el usuario cree el widget en Cloudflare y defina las 2 variables en Vercel (redeploy obligatorio por `NEXT_PUBLIC_*`).
- **`unstable_cache` en Next 16.5:** API vigente para el modelo sin Cache Components; si falla en build o runtime, documentar y usar `revalidate` de datos o dejar las páginas sin cachear antes que romper.
- **Coste de rate limit en BD:** solo en login/registro/subida (bajo volumen), con limpieza de expirados por índice; las lecturas públicas se protegen con caché.

---

# Fase 4 — Integración del motor musical de SLOOP FM1 (SLOOP 2.8.5)

> Iniciada el 2026-12-29 a petición del usuario. Análisis completo en `docs/sloop-integration.md`.

## Objetivo

Que SloopHub cargue, valide, extraiga metadatos y **reproduzca nativamente** archivos `.sloopsong` reales (firmware SLOOP 2.8.5) en el navegador, reutilizando el motor DSP oficial compilado a WASM (GPL-3.0-only), sin hardware FM-1 y sin cambios de esquema en la base de datos.

## Referencia oficial fijada

- Repo `https://github.com/isod89/sloop-fm1`, rama `main`, commit `bac9c05ea7627449405aa10e48da21d75b6c8c56` (2026-11-03, versión 2.8.5).
- Clon de análisis fuera del repo: `/tmp/opencode/sloop-fm1`.
- Artefactos a vendorizar (verbatim, GPL-3.0-only):
  - `docs/webapp/editor/sloop-preview.wasm` → `public/sloop/sloop-preview.wasm` (796 155 bytes, sha256 `6cecf8ee73bfbc6f653e6dbdce2371183813083b1269af208109d45ee28c2fb0`; idéntico al servido en vivo).
  - `web/preview-worklet.js` → `public/sloop/preview-worklet.js` (idéntico al servido en vivo).

## Alcance

### Fase 1 (prioridad absoluta, en este orden)

- **R1 — Subida y validación**: se conserva la subida actual (auth + R2/local + descarga verificada). Se amplía la validación: contenedor `sloop-song` v1, objetos 0 y 2–5 con CRC32/len/base64 estricto, `order` de 36 bytes válido (`count` 1–16, `loop` 0/1, escenas 0–3, `bars` 1–64), proyecto FUN6 (magic/size/FNV-1a/BPM) validado también para cada sección presente. Archivo original intacto.
- **R2 — Metadatos**: decodificación completa de FUN6 (globals, sel, drdly, 4 pistas: motor, preset, 71 parámetros, pasos con notas/tiempos/flags/vel/level/ratchet, pasos de batería con 16 lanes, micro timing, fill conditions, parameter locks). Secciones A–D presentes (objetos 2–5) + orden. Duración real del loop por pista (según DIV/LEN) y de la canción solo si todas las escenas del orden existen. Referencias a recursos externos detectadas (samples USR1–4, parches FM6 de banco de usuario, kits USR/SYN). Sin inventar datos.
- **R3 — Reproducción nativa**: decodificador FUN6 propio (isomorfo navegador/servidor) → estado del motor (`previewSnapshot` compatible) → AudioWorklet con el WASM oficial en el navegador. Endpoint `GET /api/songs/[slug]/source` para obtener el `.sloopsong` original (inline, mismo `resolveDownload`, seeds con redirección). Componente cliente en `/song/[slug]` con play/pausa/stop, volumen y progreso básico; sin audio ficticio. SSR intacto (todo el motor es cliente, carga diferida tras gesto del usuario).

### Fase 2 (tras validar Fase 1)

- **R4 — Controles**: progreso real (transporte del worklet), play/pausa/stop, volumen, tiempo transcurrido/duración del loop o canción.
- **R5 — Canales y mezclador**: 4 canales con motor/preset/kit, nivel, pan, Mute y Solo en vivo (estado del motor, no solo UI).
- **R6 — Visualización**: piano roll (notas, acordes, TIE/REST, acentos, slide, micro, locks), rejilla de batería (16 lanes, level/ratchet), sincronizadas con el paso real del motor; secciones A–D y reproducción de sección individual (y orden de canción si el motor/adaptador lo permiten).
- **R7 — Exportación**: WAV por render offline del mismo WASM (sin tiempo real); descarga del `.sloopsong` original (ya existe, verificar sha256).

### Fuera de alcance

- Editor musical (editar patrones, sonidos, piano roll editable), grabación en vivo, SysEx/Web MIDI, hardware FM-1.
- Samples de usuario USR1–4, banco FM6 de usuario, kits SYN y ajustes que no viajan en `.sloopsong` (solo se detectan y se informan como no incluidos).
- Cambios de esquema en la base de datos (se usa el parser en cliente sobre el archivo original).
- Reescribir el reproductor global `<audio>` de vistas previas; likes, listas personales, auth.
- Soporte de proyectos FUN1–FUN5 (el firmware 2.8.5 escribe FUN6; se rechazan con mensaje claro).

## Licencias (decisión D21)

- Código de SLOOP/Felucca (firmware, `web/`, WASM): **GPL-3.0-only**. Incorporar el WASM/worklet obliga a distribuir SloopHub como obra combinada bajo GPL-3.0-only, con código fuente completo y avisos. Se añade `LICENSE` (GPL-3.0), `public/sloop/NOTICE.txt` (origen, commit, sha256, oferta de fuente) y se actualiza `THIRD_PARTY.md`, README y `/help`.
- Samples internos del WASM: CC0 1.0 (VSCO-2 CE, VCSL, Sonic Pi). msfa: Apache-2.0. DaisySP (modelos PHYS): MIT. CrispyZebra (PHASE): GPL-3.0.
- No se vendoriza la fuente del editor ni su interfaz; solo WASM + worklet verbatim y tablas de datos del formato (nombres de motores/presets/kits/parámetros/parches FM6 factory).

## Criterios de aceptación (ejecutables)

1. `npm test` → 0; incluye tests nuevos de decodificación FUN6 completa, secciones/orden, snapshot, render WASM real con `techno01.sloopsong` (energía > 0, muestras finitas y acotadas, transporte avanza), paridad TS vs worklet JS, WAV.
2. `npm run typecheck` → 0. `npm run build` sin variables de entorno → 0.
3. Auditoría de fidelidad (script en `/tmp/opencode`): estado construido por SloopHub vs estado del editor oficial (`previewSnapshot` del bloque PROTO de `web/editor.html` @ bac9c05) → audio idéntico muestra a muestra con el mismo WASM.
4. E2E local aislado (PGlite + `UPLOAD_DIR` temporal, sin tocar Supabase/R2 de producción): registro → subida de `techno01.sloopsong` → `/song/<slug>` 200 → `/api/songs/<slug>/source` y `/download` devuelven sha256 `fd765720688b6a66086004ace5632c5de6a8f8e2acebac02f988c6561ae7150f` → Playwright: clic en play inicia el motor (AudioContext running, transporte avanza, UI refleja progreso/paso), stop detiene, sin errores de consola; si el archivo incluye secciones, se pueden reproducir; Mute/Solo cambian el estado enviado al motor; export WAV produce RIFF/WAVE 44.1 kHz con audio no silencioso; descarga intacta.
5. Sin `.orig`, backups ni artefactos; `git status` limpio de secretos.
6. `LICENSE`, `THIRD_PARTY.md`, `public/sloop/NOTICE.txt`, README y `/help` con licencia y atribuciones correctas.

## Archivos previsiblemente afectados

- `lib/sloopsong.ts` (isomorfo, decodificación completa), `lib/sloop/*` (constantes, snapshot, motor, WAV), `public/sloop/*` (WASM, worklet, NOTICE), `components/Sloop*.tsx`, `app/song/[slug]/page.tsx`, `app/api/songs/[slug]/source/route.ts`, `tests/*`, `app/globals.css`, `docs/sloop-integration.md`, `THIRD_PARTY.md`, `LICENSE`, `README.md`, `app/help/page.tsx`, `.ai/*`.

## Riesgos

- **GPL-3.0-only**: cambio de licencia del proyecto; decisión registrada en D21; si el usuario no la acepta, retirar `public/sloop/*` y los módulos `lib/sloop/*` deja el resto intacto.
- **AudioContext a 44.1 kHz**: algunos navegadores/dispositivos no permiten fijar 44100; se detecta y se muestra error claro (no se resamplea el motor).
- **Recursos no incluidos en `.sloopsong`**: samples USR, banco FM6, kits SYN → se detectan y se avisa; el motor reproduce lo incluido.
- **Sections/song**: el WASM oficial no incluye `arranger.c`; el orden se orquesta en el adaptador (reinicio de transporte en límite de compás), con posible micro-hueco en el cambio.
- **Peso**: WASM 796 KB + JS; carga diferida solo en la ficha al pulsar play.
- **Sin Supabase/R2 de producción en pruebas**: se valida en local con PGlite y storage local; no se toca producción.

## Bloque 2026-12-30 — Eliminar la subida de audio de vista previa (solo .sloopsong + portada)

**Objetivo:** quitar por completo la opción de subir audio en `/upload` y en el pipeline de subida; solo se acepta `.sloopsong` y portada opcional, porque la ficha ya reproduce el formato con el motor SLOOP nativo.

**Alcance:**
- R1 `components/UploadForm.tsx`: eliminar estado, preview, validación, campo `audio` del FormData y JSX del campo «Audio de vista previa»; actualizar textos de ayuda y lista de requisitos. Eliminar CSS muerto `.chosen-audio*` en `app/globals.css`.
- R2 `app/api/songs/route.ts`: dejar de leer `audio`; si el multipart trae el campo `audio` rechazar con 400 `INVALID_FORM` («El audio de vista previa no está permitido; solo se admite .sloopsong y portada opcional»). Bajar `MAX_REQUEST_BYTES` a 10 MB (6 + 3 + margen).
- R3 `lib/upload.ts`: eliminar `MAX_AUDIO_BYTES`, `DetectedAudio`, `detectAudio`, `prepareAudio`, `CreateSongInput.audio` y toda escritura/validación de audio; `storageBytes` = `.sloopsong` + portada; insertar `audio_url` siempre `NULL`.
- R4 Documentación: `app/upload/page.tsx` (metadata), `app/help/page.tsx` (sección de subida), `README.md` (API, tabla de rutas, subida, seguridad) y `.env.example` (menciones a audios subidos). Sin afirmar que se sube audio.
- R5 Pruebas: actualizar `tests/upload.test.ts` (quitar casos de audio y `detectAudio`, ajustar test de portada/bytes ligeros, límites sin audio) y añadir evidencia de que una subida nueva deja `audio_url IS NULL` y no crea archivos `audio/`. Test de ruta para el rechazo del campo `audio` si es viable.

**Fuera de alcance (se conserva solo lectura heredada):**
- `context/PlayerContext.tsx`, `components/SongPlayer.tsx`, fallback de `SloopPlayer.tsx`, `lib/queries.ts` (`hasAudio`/filtro `preview`), `public/audio`, `public/seed-manifest.json`, `lib/seed.ts`, `public/audio/*.mp3`.
- No migrar/borrar la columna `songs.audio_url` ni objetos R2 existentes; `/api/media/audio/...` y `lib/storage.ts` siguen permitiendo leer claves `audio/` heredadas.
- No tocar el reproductor nativo ni la exportación WAV.

**Criterios de aceptación:**
1. `npm test` → todos los tests pasan, 0 fallos.
2. `npm run typecheck` → exit 0.
3. `npm run build` sin variables de entorno → exit 0.
4. `grep -rn "prepareAudio\|detectAudio\|MAX_AUDIO_BYTES" lib app components tests` → sin resultados; `grep -n "audio" components/UploadForm.tsx app/upload/page.tsx app/api/songs/route.ts` → solo la línea de rechazo en la ruta.
5. Subida normal sin audio → 201, `audio_url IS NULL`, archivos solo en `songs/` y `covers/`; subida con campo `audio` → 400.

**Riesgos:** clientes antiguos en caché que envíen `audio` reciben 400 claro; datos/objetos de audio heredados siguen accesibles en solo lectura (documentado en `.ai/decisions.md`).

## Bloque 2026-12-30 (2) — Toda la reproducción con el motor nativo SLOOP desde `.sloopsong`

**Objetivo:** eliminar el reproductor HTMLAudio y los MP3 heredados; toda reproducción (tarjetas, filas, hero, barra global y ficha) usa el motor nativo SLOOP (`SloopEngine` + `fetchSloopSong`) sobre el `.sloopsong` original.

**Alcance:**
- R1 `context/PlayerContext.tsx` → reproductor nativo global único: un solo `SloopEngine` en el provider; estado `current/queue/playing/time/duration/volume/muted`, `parsed/loadState/loadError/engineError`, `selection`, `positions`, `currentEntry`, `trackMuted/soloMask`, acciones `playSong/play/openSong/toggle/stop/next/prev/setVolume/toggleMute/setSelection/toggleTrackMute/toggleTrackSolo`. Portar la lógica de transporte de `SloopPlayer` (selección loop/sección/canción, reinicio en límites de sección, mezcla mute/solo, rAF de tiempo, teclado espacio, volumen/mute en localStorage). `playSong` debe crear/reanudar el `AudioContext` dentro del gesto del usuario antes de awaits de red.
- R2 Helpers de transporte a `lib/sloop/playback.ts` (puros): `applyMix`, `stateForSelection`, `safeDuration`, `localElapsed`, `activeProjectFor`, `barSec`, etc., compartidos por provider y UI.
- R3 `components/SloopPlayer.tsx` consume el provider (sin motor propio ni `fetchSloopSong` propio ni estados duplicados); al montar llama `openSong(song)` si el slug actual difiere; conserva piano roll, rejilla de batería, selección loop/sección/canción, mute/solo por pista, exportar WAV y errores; elimina fallback a `SongPlayer` (`if song.hasAudio`) y la prop `queue` si deja de usarse.
- R4 Eliminar `components/SongPlayer.tsx`; `components/PlayerBar.tsx` usa el provider (sin `seek`: la barra de progreso pasa a no interactiva; se mantienen play/pausa, anterior/siguiente, volumen/mute y miniplayer) y se oculta en `/song/<slug>` del `current`.
- R5 Retirar todo rastro de audio heredado: `app/page.tsx` (destacado sin `hasAudio`), `lib/types.ts` (`audioUrl`, `hasAudio`, `SongFilters.hasAudio`), `lib/queries.ts` (no seleccionar/mappear `audio_url`, sin cláusulas `hasAudio`), `lib/library-params.ts`, `components/LibraryBrowser.tsx` y `components/SongSidebar.tsx` (quitar filtro `preview`/«Con vista previa»), `lib/seed.ts` y `public/seed-manifest.json` (sin campo `audio`; `audio_url` sin valor), borrar `public/audio/*.mp3` y retirar la generación de audio de `scripts/build_seed_assets.py`, `lib/storage.ts` (claves `audio/` y MIME de audio fuera), `app/api/media/[...key]/route.ts` (solo `covers/`), `app/help/page.tsx` y `README.md`. La columna `songs.audio_url` y las migraciones NO se tocan.
- R6 Tests: actualizar `tests/queries.test.ts` (fuera test/asserts de `hasAudio`/`audioUrl`), `tests/storage.test.ts` (fuera claves/MIME de audio), cualquier test que dependa del manifiesto con audio; añadir tests puros de `lib/sloop/playback.ts` si aplica. `tests/songs-route.test.ts` se mantiene (rechazo de `audio` en subida).

**Fuera de alcance:** migraciones/borrar columna `audio_url`; cambios en el parser FUN6, WASM o worklet; rediseño visual; nuevas dependencias; commit/push/deploy.

**Criterios de aceptación:**
1. `npm test` → 0 fallos; `npm run typecheck` → exit 0; `npm run build` sin entorno → exit 0.
2. `grep -rn "audioUrl\|hasAudio\|<audio\|new Audio\|\.mp3\|public/audio\|/audio/" app components context lib tests README.md .env.example` → sin resultados (salvo textos históricos de `docs/`).
3. `ls public/audio` → no existe; `grep -rn "audio_url" app components context lib` → solo `lib/upload.ts` (NULL literal).
4. Verificación en navegador (director): play desde tarjeta, ficha y barra usa `/api/songs/<slug>/source` + WASM; sin peticiones `.mp3`; un solo motor; pausa/volumen/next-prev funcionan.

**Riesgos:** refactor grande de estado de reproducción; la búsqueda (seek) no existe en el motor nativo y se retira de la barra; abrir otra ficha cambia la canción actual (un solo motor).

## Bloque 2026-12-30 (3) — Eliminar `songs.audio_url` y conservar la reproducción al abrir otra ficha

**Objetivo:** (A) retirar del esquema y del código la columna `songs.audio_url` y su índice, ya sin uso, y (B) hacer que abrir la ficha de otra canción no detenga la reproducción en curso.

**Alcance A — eliminar `audio_url`:**
- Nueva migración `supabase/migrations/0004_drop_audio_url.sql`: guarda con `DO $$` que lanza excepción si existe alguna fila con `audio_url IS NOT NULL`; luego `DROP INDEX IF EXISTS public.idx_songs_audio;` y `ALTER TABLE public.songs DROP COLUMN IF EXISTS audio_url;`. No editar `0001_init.sql` (historial aplicado).
- `lib/upload.ts`: quitar `audio_url` del INSERT y renumerar placeholders; actualizar comentario de cabecera.
- `tests/upload.test.ts`: quitar `audio_url` de INSERT/SELECT/asserts afectados (los tests siguen verificando que no hay audio).
- `README.md`: actualizar mención a `songs.audio_url` (columna eliminada por 0004).
- Verificado por el director antes del bloque: Supabase producción tiene 1 canción con `audio_url IS NULL` (0 filas con audio) y R2 tiene 2 objetos, 0 bajo `audio/`. Aplicar la migración a producción con MCP Supabase tras validar en PGlite local.

**Alcance B — no detener la reproducción al abrir otra ficha:**
- `context/PlayerContext.tsx`: eliminar `openSong` de la API (ya no se usa); `playSong(song, nextQueue?, initialSelection?)` acepta selección inicial opcional (por defecto `loop`) y `loadSong` la aplica. El resto del transporte no cambia.
- `components/SloopPlayer.tsx`: dejar de llamar `openSong`; cargar el `.sloopsong` de la página con `fetchSloopSong(song.slug)` en estado local (`pageParsed`, `pageLoadState`, `pageLoadError`) para mostrar ficha/tracks/piano roll aunque el motor global esté reproduciendo otra canción. Si `current?.slug === song.slug`, usar el estado/acciones del provider; si no, mostrar la canción de la página en estado listo (tiempo 0, sin posiciones), chips de selección locales (para visualización/export WAV), MUTE/SOLO deshabilitados, STOP deshabilitado. El botón Play: si es la canción actual → `toggle()`; si no → `playSong(song, undefined, selection)` (cambia la canción del motor y empieza a reproducir la de la página). `PlayerBar` sigue mostrando la canción que suena en otras fichas (y se oculta solo en la ficha de la actual).
- `lib/sloop/playback.ts`: sin cambios salvo reutilizar `initialTrackMute` para el estado local de mezclador si hace falta.

**Fuera de alcance:** tocar `0001`–`0003`; cambiar el motor/WASM; añadir seek; borrar objetos R2 (no hay audio); cambios de UI no relacionados.

**Criterios de aceptación:**
1. `npm test` → 0 fallos; `npm run typecheck` → exit 0; `npm run build` sin entorno → exit 0.
2. `grep -rn "audio_url\|idx_songs_audio" lib app components context tests README.md` → solo la migración histórica `0001` y la nueva `0004` (en `supabase/migrations`).
3. Migración 0004 aplicada en PGlite de tests (`migrate` la ejecuta) y en Supabase producción; `list_migrations` la registra; `list_tables` de `songs` sin `audio_url`.
4. E2E en copia aislada con ≥2 canciones (PGlite sembrado): reproducir A en `/library`; entrar en la ficha de B → A sigue sonando, `PlayerBar` visible con A y sin `<audio>`; pulsar Play en B → cambia a B y suena B, `PlayerBar` se oculta; volver a A → B sigue sonando en la barra.

## Bloque 2026-12-30 (4) — Navegación instantánea y ahorro de cuota (loading.tsx + caché + consultas)

**Objetivo:** que LIBRARY y EXPLORE respondan visualmente al instante al pulsar, y reducir invocaciones de Vercel/egreso de Supabase y R2 para alargar los planes gratuitos, sin romper el build sin base de datos ni la frescura tras subir una canción.

**Alcance:**
- R1 `loading.tsx` con esqueletos coherentes con la UI existente (clases `.skeleton*`, `CardSkeleton`, `.library-layout`, etc.):
  - `app/library/loading.tsx`: sidebar de filtros (solo escritorio), breadcrumb/toolbar y grid de 12 `CardSkeleton`.
  - `app/explore/loading.tsx`: breadcrumb/título/lead y secciones de tendencias y novedades con 6 `CardSkeleton` cada una, más placeholders de géneros y creadores.
  - `app/library/lists/loading.tsx` y `app/library/lists/[id]/loading.tsx`: esqueletos propios para que las rutas hijas de `/library` no hereden el esquema de filtros de la biblioteca.
  - Sin `app/loading.tsx` raíz (evita prefetch masivo de todas las fichas de canción; ahorra invocaciones).
  - Marcado accesible (`role="status"`/texto `sr-only` «Cargando…»), sin `'use client'` innecesario.
- R2 Caché de datos (`lib/cached-queries.ts`): subir `REVALIDATE_SECONDS` de 60 a 300 s manteniendo tag `catalog` y la invalidación inmediata `revalidateTag(CATALOG_TAG, { expire: 0 })` en `POST /api/songs`; actualizar comentario.
- R3 Consultas (`lib/queries.ts`):
  - Separar `SONG_SUMMARY_SELECT` (solo columnas que usa `SongSummary`: id, slug, title, genre, tags, bpm, musical_key, duration_sec, firmware, cover_url, created_at, creador y likes) de `SONG_DETAIL_SELECT` (añade description, format_version, sections, tracks, pattern_length). Listados, explore, perfil, listas y relacionadas usan solo el summary; la ficha usa el detail. No seleccionar `file_url` si ningún consumidor lo usa.
  - En `listSongs` y `getExplore`, lanzar sus consultas independientes con `Promise.all` (lecturas en paralelo; compatible con `max_pipeline: 1` según D17), conservando exactamente la forma y el orden de los resultados.
- R4 ISR bajo demanda en rutas de detalle (`app/song/[slug]/page.tsx`, `app/u/[username]/page.tsx`, `app/library/lists/[id]/page.tsx`): sustituir `dynamic = 'force-dynamic'` por `revalidate = 300` + `generateStaticParams()` que devuelve `[]`, para que no se consulte la BD en `next build` y las páginas se generen y cacheen en la primera visita (ISR on-demand). No tocar `/`, `/explore`, `/library`, `/library/lists` (siguen dinámicas: `/` y `/explore` no pueden prerenderizarse en build sin tocar BD; `/library` depende de `searchParams`).
- R5 Pruebas/verificación: `npm test`, `npm run typecheck`, `npm run build` con `DATABASE_URL=''` (sin tocar BD en build). Añadir/ajustar pruebas solo si aportan regresión real; los tests de `queries.test.ts` ya cubren las formas de `listSongs`, `getExplore`, `getSongBySlug`, `getProfile` y listas.

**Fuera de alcance:** no tocar autenticación, subida, reproductor SLOOP, almacenamiento, migraciones, dependencias ni configuración de Vercel/Cloudflare/Supabase; no commit/push/deploy; no habilitar `cacheComponents`; no convertir `/library` a cliente.

**Criterios de aceptación:**
1. `npm test` → 0 fallos; `npm run typecheck` → exit 0.
2. `DATABASE_URL='' npm run build` → exit 0; el resumen de rutas no muestra prerender de datos de BD y las rutas de detalle quedan ISR on-demand.
3. `grep -rn "force-dynamic" app` → solo en `/`, `/explore`, `/library`, `/library/lists`, APIs y las rutas que ya lo requerían; ninguno de los 3 detalles (`song/[slug]`, `u/[username]`, `library/lists/[id]`) lo conserva; cada uno declara `revalidate = 300` y `generateStaticParams` → `[]`.
4. `ls app/library/loading.tsx app/explore/loading.tsx app/library/lists/loading.tsx 'app/library/lists/[id]/loading.tsx'` → existen; `test ! -f app/loading.tsx`.
5. `grep -n "REVALIDATE_SECONDS" lib/cached-queries.ts` → 300; `revalidateTag(CATALOG_TAG, { expire: 0 })` sigue en `app/api/songs/route.ts`.
6. `lib/queries.ts`: los listados no seleccionan `sections`, `tracks`, `description` ni `format_version`; `getSongBySlug` sigue devolviendo `sections`, `tracks`, `description`, `formatVersion`, `patternLength`, `creatorTotalLikes`, `creatorSongCount` y `publicLists` (tests existentes verdes).

**Riesgos:** el TTL de 300 s puede mostrar datos cambiados fuera de la app hasta 5 min (las subidas por la app invalidan tag al instante); las rutas ISR de detalle pueden quedar obsoletas hasta 5 min si un cambio de perfil no propaga el tag (aceptable, se verifica); `loading.tsx` habilita prefetch parcial de las rutas `/library` y `/explore`, que es el objetivo.

## Bloque 2026-12-30 (5) — Auditoría técnica y documentación de SLOOP FM1 2.8.5 para SloopHub

**Objetivo:** crear una fuente de verdad técnica y verificable sobre SLOOP FM1 2.8.5 (límites del firmware, estructura de canciones, formato `.sloopsong`, MIDI del editor oficial, estándar MIDI recomendado, propuesta de conversor futuro y licencias), sin modificar la aplicación ni implementar el conversor.

**Alcance:**
- R1 Límites del firmware 2.8.5: pistas, motores, steps, polifonía, notas/step, batería, DIV, resolución, BPM, notas MIDI, velocity, duraciones/ties, swing/ratchet/nudge, transposición, parameter locks, presets/instrumentos, samples, memoria/almacenamiento y restricciones; separar almacenamiento, secuenciación y reproducción simultánea.
- R2 Estructura de canciones: loop, secciones A–D, información independiente, modo Song, entradas de arreglo, repeticiones/duración, cambios entre secciones, sincronización, patrones de distinta longitud, duración máxima teórica y diferencias entre conceptos; diagramas Mermaid.
- R3 Especificación `.sloopsong`: contenedor JSON/base64, cabecera, versiones, FUN6 binario little-endian, offsets/tamaños, campos obligatorios/opcionales, pasos/notas/instrumentos/batería/samples, secciones/orden, checksums, serialización/deserialización, funciones exactas y validación; tablas y ejemplos.
- R4 Importación/exportación MIDI del editor oficial: formatos, Type 0/1/2, pistas/canales, GM, eventos, BPM/tempo, métrica, PPQ, cuantización, ticks→steps, redondeo, solapes, ties, polifonía, descartes, >64 steps, batería GM, velocity, patrón existente, exportación, pérdidas y funciones exactas.
- R5 Estándar MIDI recomendado para SloopHub (restricciones obligatorias vs recomendaciones) con condiciones de adaptación, pérdida e imposibilidad.
- R7 Propuesta técnica del futuro conversor MIDI → `.sloopsong` (15 pasos), reutilización del editor oficial, lógica nueva y riesgos; sin implementarlo.
- R8 Licencias de firmware, editor, motor/WASM, presets, samples, dependencias y assets; reutilización, obligaciones, compatibilidad con GPL-3.0-only de SloopHub y SaaS.

**Fuera de alcance:**
- No modificar interfaz, reproductor, base de datos, arquitectura, dependencias de producción ni firmware original; no implementar el conversor; no desplegar ni hacer commit; no exponer credenciales ni variables de entorno. Sin cambios de código de producción.

**Criterios de aceptación ejecutables:**
1. `test -f docs/sloop-fm1-audit.md` y el documento contiene las secciones 1, 2, 3, 4, 5, 7 y 8 (grep de encabezados) con tablas, referencias a archivo/función y diagramas Mermaid.
2. `grep -n 'sloop-fm1-audit' docs/sloop-fm1-audit.md` (autorreferencia/índice) y `grep -c '```mermaid' docs/sloop-fm1-audit.md` ≥ 3.
3. `git status --short` solo muestra `docs/sloop-fm1-audit.md` y los `.ai/*.md` editados (más los untracked preexistentes ajenos); `git diff --stat` sin cambios en `app/ components/ context/ lib/ public/ supabase/` ni en `docs/sloop-integration.md`.
4. `npm test` → 0 fallos; `npm run typecheck` → exit 0 (sin cambios de código; comprueba que no se rompió nada).
5. Evidencia de análisis: script temporal `/tmp/opencode/smf-audit.cjs` ejecutado con Node sobre `SMF`/`ROLL` extraídos de `web/editor.html` @ bac9c05 y `techno01.sloopsong` inspeccionado; resultados incorporados en el documento.
6. Sin secretos: `grep -nEi 'password|secret|token|DATABASE_URL|R2_ACCESS|TURNSTILE_SECRET' docs/sloop-fm1-audit.md` sin valores reales (solo nombres genéricos si aparecen).

**Archivos previsiblemente afectados:**
- `docs/sloop-fm1-audit.md` (nuevo), `.ai/plan.md`, `.ai/decisions.md`, `.ai/review.md`.

**Riesgos:**
- Fuente oficial fijada a un clon local de `isod89/sloop-fm1` tag `v2.8.5` (commit `bac9c05`); no se verificaron releases por red ni hardware real.
- El script temporal `/tmp/opencode/smf-audit.cjs` no queda en el repo; el documento cita sus resultados.
- Posibles diferencias futuras si el firmware cambia; el documento fija versión/commit.
- Hallazgos de licencias (p. ej. iconos HPL 1.0 de SloopHub) son observaciones documentales, no asesoría legal.

## Pendientes declarados (backlog) — 2026-12-30

- **Exportación directa FM-1 → `/upload` (D28):** conectar la FM-1 al navegador (protocolo de backup por USB del firmware 2.8.5, `BK_LIST/GET`, objetos 0 y 2–5 y `order` del objeto 1), construir el `.sloopsong` en cliente y subirlo desde la propia página en un solo paso, sin descargar el archivo y volver a seleccionarlo. **Estado:** pendiente; no implementado en este bloque. Requiere hardware FM-1 físico para verificar. Referencia: `docs/sloop-fm1-audit.md` §3.6. Anotado también en `README.md` y `/help`.

## Bloque 2026-12-30 (6) — Vídeo en bucle en el hero de la homepage (D29)

**Objetivo:** sustituir la portada estática del hero de la homepage por el vídeo «SloopHub Intro» (`https://youtu.be/Z-14n1dynnc`) autoalojado y reproducido en bucle, sin romper la información de la canción destacada ni la accesibilidad.

**Alcance:**
- R1 Asset: `public/hero/sloophub-intro.mp4`, codificado por el director con `ffmpeg -i videohero.mp4 -c:v libx264 -profile:v high -pix_fmt yuv420p -crf 22 -preset slow -an -movflags +faststart public/hero/sloophub-intro.mp4` a partir del archivo aportado por el usuario `videohero.mp4` (raíz del repo; 1280×720 H.264 3,9 Mbps + AAC, 5 075 746 bytes): H.264 High yuv420p, 1280×720, 24 fps, 192 frames, 8,000 s, sin pista de audio, 2 363 285 bytes, `moov` antes de `mdat`, SHA-256 `911b27eca36a0949218539b14d6fc8f629ee76965546f4cf724490d7f29ffacb`, SSIM 0,9908 frente al original. Origen del contenido: «SloopHub Intro», canal Santiago Córdoba (obra del autor del proyecto; el usuario aprobó el autoalojamiento). Nota: primero se usó una descarga de YouTube (yt-dlp formato 136, 1,8 MB, SHA-256 `55795074…f70b`), descartada al aportar el usuario `videohero.mp4` (D29).
- R2 `components/Hero.tsx`: mantener `<img className="hero__img">` con la portada como capa base/fallback (reduced-motion, error o carga lenta) y añadir encima `<video className="hero__video">` decorativo (`aria-hidden="true"`, sin controles, sin audio, `muted`, `loop`, `playsInline`, `preload="auto"`, `tabIndex={-1}`, `disablePictureInPicture`) con `/hero/sloophub-intro.mp4`. Asegurar arranque fiable del autoplay tras hidratación (ref + `useEffect`: `muted = true`, `play().catch(() => {})`, pausa si `prefers-reduced-motion: reduce`, reanudar/pausar si cambia la preferencia, `pause()` al desmontar). No debe quedar controles, sonido ni PiP.
- R3 `app/globals.css`: `.hero__video` con el mismo encuadre que `.hero__img` (`position:absolute; inset:0; width/height:100%; object-fit:cover; display:block; pointer-events:none`) y `display:none` en `@media (prefers-reduced-motion: reduce)` para mostrar la portada. No tocar el resto de estilos del hero salvo que la verificación visual lo exija.
- R4 Mantener intactos badges, género, kicker, título, creador, likes, `PlayButton`, progreso y textos accesibles. Solo se cambia la capa de media del hero (usado únicamente en `/`).
- R5 Documentación: registrar D29 en `.ai/decisions.md` y la auditoría en `.ai/review.md` (lo hace el director).

**Fuera de alcance:**
- No tocar `app/page.tsx`, reproductor, API, BD, dependencias, `next.config.ts`, retención/copyright de YouTube (no se conserva descarga aparte en el repo), ni añadir iframes/cookies de terceros. No commit, push ni despliegue.
- No recortar, reencodear con pérdida ni editar el vídeo (se conserva el original 720p remuxado).

**Criterios de aceptación:**
1. `ls -l public/hero/sloophub-intro.mp4` → existe (2 363 285 bytes); `ffprobe -v error -show_entries format=duration:stream=codec_type,codec_name,width,height,nb_frames -of default=nw=1 public/hero/sloophub-intro.mp4` → solo un stream `video` `h264` 1280×720, 192 frames, duración 8.000000.
2. `grep -n "hero__video" components/Hero.tsx app/globals.css` → presentes en ambos; `grep -nE "autoPlay|loop|muted|playsInline|aria-hidden" components/Hero.tsx` → atributos/efecto presentes; `grep -n "prefers-reduced-motion" app/globals.css` → incluye la regla que oculta `.hero__video`.
3. `npm test` → 0 fallos; `npm run typecheck` → exit 0; `DATABASE_URL='' npm run build` → exit 0.
4. Humo local (`PORT=3137 npm start` con el PGlite existente): `curl -s localhost:3137/ | grep -c "hero/sloophub-intro.mp4"` ≥ 1; `curl -sI localhost:3137/hero/sloophub-intro.mp4` → `200` + `content-type: video/mp4`; parar el servidor y dejar el puerto libre.
5. `git diff --stat` → solo `components/Hero.tsx` y `app/globals.css` modificados + `public/hero/sloophub-intro.mp4` nuevo (y `.ai/*` del director); `git diff package.json package-lock.json` vacío.
6. Verificación visual (director, Playwright): en `/` escritorio 1440×900 y móvil 390×844 el hero muestra el vídeo reproduciéndose en bucle (currentTime avanza y `loop`/`muted`/`paused=false`), la portada queda debajo como fallback, el título/creador/play siguen legibles y clicables, y con `prefers-reduced-motion: reduce` el `<video>` está oculto y se ve la portada.

**Archivos previsiblemente afectados:**
- `components/Hero.tsx`, `app/globals.css`, `public/hero/sloophub-intro.mp4` (nuevo), `.ai/plan.md`, `.ai/decisions.md`, `.ai/review.md`.

**Riesgos:**
- El bucle no es perfecto: el vídeo termina en el logo SloopHub y reinicia en la rejilla oscura (corte intencional del original; no se edita).
- El degradado inferior del hero y la info superpuesta pueden atenuar/tapar parte del logotipo final del vídeo; se revisará en la captura y solo se ajustará si es necesario.
- En navegadores con ahorro de datos o sin autoplay permitido se verá la portada de la canción (fallback), no un hueco roto.

## Bloque 2026-12-30 (7) — Hero solo con el vídeo, sin overlay de la canción (D30)

**Objetivo:** dejar el hero de la homepage como un banner de vídeo en bucle limpio, quitando todo el overlay de la canción destacada (duración, género, «DESTACADO», título, creador/BPM, corazón/likes, botón play, barra de progreso y degradado).

**Alcance:**
- R1 `components/Hero.tsx`: eliminar del JSX y de los imports todo el overlay de la canción (`hero__gradient`, `hero__badge`, `hero__genre`, `hero__kicker`, `hero__body`, `hero__info`, `hero__title`, `hero__creator`, `hero__actions`, `hero__like`, `hero__progress`) y las dependencias `song`, `queue`, `usePlayer`, `Link`, `formatCount`, `formatTime`, `genreColor`, `HeartIcon`, `PlayButton`. `Hero` pasa a no recibir props. Mantener: `<section className="hero" aria-label="SloopHub Intro">` (sin `aria-labelledby="hero-title"`), `<div className="hero__media">`, `<img className="hero__img" src="/hero/sloophub-intro-poster.webp" alt="SloopHub — Made for the Sloop community" />` como capa base/fallback, `<video className="hero__video" ...>` con `<source src="/hero/sloophub-intro.mp4" type="video/mp4">` y los mismos atributos (`muted loop playsInline autoPlay preload="auto" aria-hidden="true" tabIndex={-1} disablePictureInPicture`) y el mismo `useEffect` de sincronización con `prefers-reduced-motion`.
- R2 `app/page.tsx`: renderizar `<Hero />` sin props (siempre, independiente de la BD) y eliminar la variable `featured` que deja de usarse; no tocar el resto de secciones.
- R3 `app/globals.css`: eliminar las reglas muertas del overlay del hero en escritorio (`.hero__gradient`, `.hero__badge`, `.hero__genre`, `.hero__kicker`, `.hero__body`, `.hero__info`, `.hero__title`, `.hero__title a`, `.hero__title a:hover`, `.hero__creator`, `.hero__creator a`, `.hero__creator a:hover`, `.hero__actions`, `.hero__like`, `.hero__like:hover`, `.hero__like.is-liked`, `.hero__progress`, `.hero__progress span`), sus variantes del `@media` móvil (`.hero__body`, `.hero__title`, `.hero__creator`, `.hero__actions`, `.hero__like`, `.hero__kicker`, `.hero__badge`, `.hero__genre`) y `.hero__like--static`. Mantener `.hero`, `.hero__media` (escritorio y móvil), `.hero__img`, `.hero__video` y la regla de `prefers-reduced-motion` que oculta el vídeo. No tocar ninguna otra regla CSS.
- R4 Asset ya creado por el director: `public/hero/sloophub-intro-poster.webp` (frame a 7,5 s, 1280×720 WebP, 33 670 bytes). No tocar `public/hero/sloophub-intro.mp4` ni `videohero.mp4`.

**Fuera de alcance:**
- No tocar otras páginas, componentes, API, BD, dependencias, `next.config.ts` ni el resto de estilos de la homepage. No cambiar el encuadre del hero (16/7, max-height 420 en escritorio; 16/10, max-height 300, min-height 200 en móvil) ni las reglas de `.hero__video`. No commit, push ni despliegue.

**Criterios de aceptación:**
1. `grep -nE "DESTACADO|hero__title|hero__badge|hero__genre|hero__kicker|hero__body|hero__actions|hero__progress|hero__gradient|PlayButton|usePlayer|formatTime|formatCount|genreColor|HeartIcon" components/Hero.tsx` → 0 coincidencias.
2. `grep -nE "hero__(gradient|badge|genre|kicker|body|info|title|creator|actions|like|progress)" app/globals.css components/Hero.tsx app/page.tsx` → 0 coincidencias.
3. `grep -n "Hero\|featured" app/page.tsx` → `<Hero />` y `import Hero...`, sin `featured`.
4. `grep -n "hero__video\|hero__img\|sloophub-intro-poster\|sloophub-intro.mp4\|prefers-reduced-motion" components/Hero.tsx app/globals.css` → presentes (y `aria-label="SloopHub Intro"` en Hero).
5. `npm test` → 0 fallos; `npm run typecheck` → exit 0; `DATABASE_URL='' npm run build` → exit 0.
6. Humo local con `PORT=3137 npm start` (BD de `.env.local`; la PGlite local está vacía y no importa porque Hero ya no depende de datos): `curl -s localhost:3137/ | grep -c "sloophub-intro.mp4"` ≥ 1; `curl -s localhost:3137/ | grep -cE "hero__body|hero__title|DESTACADO"` = 0; `curl -sI localhost:3137/hero/sloophub-intro-poster.webp` → 200 + `content-type: image/webp`; parar el servidor y dejar el puerto 3137 libre. No ejecutar `db:reset`.
7. `git diff --stat` → solo `components/Hero.tsx`, `app/page.tsx` y `app/globals.css` modificados (más `public/hero/sloophub-intro-poster.webp` nuevo y `.ai/*` del director); `git diff package.json package-lock.json` vacío.

**Archivos previsiblemente afectados:**
- `components/Hero.tsx`, `app/page.tsx`, `app/globals.css`, `public/hero/sloophub-intro-poster.webp` (nuevo), `.ai/plan.md`, `.ai/decisions.md`, `.ai/review.md`.

**Riesgos:**
- El título «Superstarman» sigue apareciendo en la sección Tendencias de la homepage, pero ya no en el hero.
- Al no haber overlay, el vídeo se ve sin atenuación; el fallback estático (poster) muestra el logotipo final.
