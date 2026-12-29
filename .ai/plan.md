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
