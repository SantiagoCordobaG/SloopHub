# SloopHub — auditorías

> Registro append-only de revisiones. Ronda, hallazgos con severidad y estado.

## Ronda 0 — preparación del plan
- Fecha: 2026-12-29.
- Estado: plan y decisiones creados; assets base vendorizados (`public/fukiai`, `public/fonts/terminus`, `public/sample/techno01.sloopsong`).
- Verificado: CRC32 y longitud del objeto 0 de `techno01.sloopsong` coinciden; cabecera FUN6; BPM 132; pistas ANALOG/GRAIN/SAMPLE/DRUMS; orden A–D × 4 compases.
- Pendiente: implementación (bloques 1–3).

## Ronda 1 — backend (bloque 1 + ajustes para la interfaz)
- Fecha: 2026-12-29 11:09 -05.
- Archivos auditados: `server/app.ts`, `server/auth.ts`, `server/songs.ts`, `server/sloopsong.ts`, `server/seed.ts`, `server/tests/*.test.ts`, `scripts/build_seed_assets.py`, `README.md`, `THIRD_PARTY.md`, `package.json`.
- Verificado por el director:
  - `npm test` → 14/14 pasan (exit 0).
  - `npx tsc -p tsconfig.server.json --noEmit` → exit 0.
  - `npm run typecheck` → exit 0 (con el shell mínimo de `src` antes del bloque 2).
  - `npm run build` → exit 0; `dist/client/index.html` y `dist/server/index.js` generados.
  - `npm run db:reset` → 12 canciones, 8 usuarios, 53 likes, 3 listas, 13 canciones en listas; cuenta demo `santi_c / sloophub-demo`.
  - Spot-check API con sesión: `GET /api/me/likes` devuelve 9 canciones; `GET /api/lists?songId=1` devuelve `Techno: true`, `Quiero hacerlas: false`, `Para cover: false`; sin `songId` el campo `containsSong` se omite; sin cookie → 401.
- Hallazgos:
  - **[BLOQUEANTE → RESUELTO]** `server/app.ts:267`: la CSP inicial `style-src 'self'` habría bloqueado todos los estilos inline de React (máscaras de iconos Fukiai, portadas, colores de pistas) en producción. Corregido a `style-src 'self' 'unsafe-inline'`, manteniendo `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'self'`; añadidos `blob:` a `img-src`/`media-src`. Test de cabecera añadido.
  - **[RESUELTO]** Faltaban `GET /api/me/likes` (necesario para la pestaña "Me gusta" de Tu biblioteca) y `containsSong` en `GET /api/lists?songId=` (para el diálogo Añadir a lista). Implementados con tests y documentados en README; forma estable: campo presente solo cuando se pasa `songId` válido; `songId` inválido → 400.
  - **[MAYOR — ABIERTO]** `server/app.ts:517`: `app.post('/api/songs', uploadFields, ...)` ejecuta `multer` (memoria, hasta 15 MB por archivo, 3 archivos) **antes** de `requireUser`, que está dentro del handler. Un cliente anónimo puede obligar al servidor a bufferizar multipart grandes antes de recibir 401 (desgaste de memoria). Corrección propuesta: middleware de autenticación antes de `uploadFields` (o `requireUser` en un middleware previo) y test de que sin cookie no se consume el cuerpo; alternativa adicional: límite específico para `file` de 6 MB y aplicar rate limit a uploads. No bloquea la interfaz; corregir en la próxima ronda de backend.
  - **[MENOR — ABIERTO]** `POST /api/songs` no valida que la extensión de la portada coincida con el contenido (sí valida magic bytes y guarda con la extensión detectada), a diferencia del audio. No hay impacto de seguridad porque el nombre y la extensión se derivan del contenido; se puede homogeneizar.
  - **[SUGERENCIA]** `server/auth.ts`: rate limit en memoria por IP es suficiente para esta entrega; detrás de proxy habría que configurar `trust proxy` y un almacén compartido. Documentar en README.
  - **Verificado correctamente:** contraseñas con `scrypt` + salt y comparación `timingSafeEqual`; token de sesión aleatorio guardado como SHA-256; cookie HttpOnly/SameSite=Lax/Secure configurable; todas las consultas usan sentencias preparadas; rutas de archivo generadas con UUID y `resolveStoredPath` impide path traversal; SVG de portada por defecto escapa el título (`escapeXml`); descarga con `Content-Disposition: attachment` y nombre saneado; streaming con `Range`; borrado de canción solo dueño y solo archivos `uploads/`; parser CRC32 + FNV-1a + límites de tamaño; test de CRC alterado, objeto inválido, FUN5 rechazado.
- Estado: backend aprobado con una corrección mayor pendiente (orden auth/multer) para la siguiente ronda; interfaz en curso por otro agente.

## Ronda 1b — corrección backend (auth antes de multer / portada)
- Fecha: 2026-12-29 11:15 -05.
- Verificado por el director:
  - `server/app.ts:302` define `requireAuth` y `server/app.ts:526` monta `app.post('/api/songs', requireAuth, uploadFields, ...)`: un anónimo recibe 401 antes de que multer parsee el cuerpo.
  - Portada: extensión si existe debe coincidir con el tipo detectado (`.jpg/.jpeg`, `.png`, `.webp`); sin extensión se acepta y se guarda con la extensión detectada.
  - `npm test` → **16/16 pasan** (exit 0), con tests nuevos de anónimo con dos `file` → 401, multipart malformado anónimo → 401, y portada PNG con extensión falsa → 400 `INVALID_COVER`, PNG válida → 201 y `/cover` `image/png`.
  - `npx tsc -p tsconfig.server.json --noEmit` → exit 0.
- Hallazgos:
  - **[MAYOR → RESUELTO]** `POST /api/songs` autentica antes de multer y no consume multipart de anónimos.
  - **[MENOR → RESUELTO]** Validación de extensión de portada homogeneizada con la de audio.
- Estado: backend aprobado sin hallazgos bloqueantes/mayores abiertos. Pendiente auditoría del frontend y verificación visual.

## Ronda 2 — frontend (bloque 2) y verificación en navegador real
- Fecha: 2026-12-29 11:45 -05.
- Archivos auditados: todo `src/**`, `index.html`, `vite.config.ts`, capturas `.ai/screenshots/*.png`.
- Verificado por el director:
  - `npm test` → 16/16 (exit 0). `npm run typecheck` → exit 0. `npm run build` → exit 0 (cliente 69 módulos, CSS 45.59 kB, JS 350.91 kB; servidor compilado).
  - Arranque real: `DATA_DIR=/tmp/sloophub-audit npx tsx server/seed.ts --reset` + `PORT=3110 DATA_DIR=/tmp/sloophub-audit node dist/server/index.js`; `/api/health` → `{"ok":true,"songs":12,"users":8}`.
  - **Auditoría Playwright propia** (`/tmp/opencode/e2e/audit.cjs`): **138 comprobaciones, 135 OK**; 0 `pageerror`; 0 errores CSP; únicos mensajes de consola: 20 × 401 esperados de `/api/auth/me` sin sesión y 1 × 422 esperado del CRC alterado. Fallos: solo los 3 de `aria-labelledby` de abajo (misma causa).
  - Flujos verificados con evidencia: home, library (12 canciones; búsqueda "Techno" → `["Techno01","Rumble Machine"]`; filtro Genre=Techno → 2; vista lista 12 filas), ficha de `Techno01` (creador `santi_c`, `9 likes recibidos`, `2 canciones`, 4 secciones, 4 pistas), like sin sesión → modal, Escape cierra, login demo, like 5→6 y creador 9→10, persiste tras recargar, se quita, diálogo de listas con Techno/Quiero hacerlas/Para cover y toggle, reproductor en ficha, navegación SPA a `/explore` mantiene `paused:false` y `src=/api/songs/1/audio`, perfil, listas demo, edición de lista, registro de usuario nuevo, crear/añadir/quitar/eliminar lista, subida con portada+audio → ficha, portada carga, descarga `auditoria-upload.sloopsong`, borrar canción propia → `/library`, subida sin audio → aviso + play deshabilitado, CRC alterado → error visible, campos conservados y sin crear canción.
  - Seguridad API comprobada: like sin sesión 401; login sin `password_hash`; lista privada ajena 404; borrar canción ajena 403; subida sin sesión 401 (auth antes de multer).
  - Móvil 390×844: 3 pestañas (`Inicio`, `Buscar`, `Tu biblioteca`), play en hero inicia audio y mini-reproductor; mini-reproductor 66 px exactamente encima de pestañas (`y 714`, tabs `y 780`); persiste sonando al navegar en SPA a Buscar y a la ficha; sheet de filtros con cierre visible y funcional; overflow horizontal 0 en 360/768/1024/1440 para `/`, `/library`, `/song/1`, `/library/lists`, `/upload`.
  - Fuentes: `document.fonts.check('16px Terminus')` y `('700 16px Terminus')` true, ambas `loaded`. CSP: `style-src 'self' 'unsafe-inline'`, `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'self'`.
  - Capturas revisadas visualmente: `desktop-library`, `desktop-song`, `desktop-home`, `desktop-upload`, `mobile-home`, `mobile-song`, `mobile-library`, `mobile-lists`, `mobile-library-sheet` + capturas propias `audit-*`. La interfaz es coherente con las referencias: negro/verde neón, Terminus, iconos Fukiai, sidebar + grid, ficha en 3 columnas con creador y likes totales bajo la portada, píldoras A–D y pistas de colores, móvil con mini-reproductor sobre 3 pestañas.
- Hallazgos:
  - **[MENOR — EN CORRECCIÓN]** `aria-labelledby` roto: `SectionTitle` no emite `id`; en `Home.tsx` (`home-trending`, `home-newest`, `home-genres`, `home-creators`) y `Lists.tsx` (`likes-title`, `mysongs-title`) los ids no existen. En `Song.tsx:437`, `related-title` está en `.related-grid`, por lo que la región se nombra con los títulos de las tarjetas. Afecta a lectores de pantalla; no al uso visual.
  - **[MENOR — EN CORRECCIÓN]** `/library` con el bottom sheet de filtros abierto duplica ids (`_r_0_-genre`, `_r_0_-fw`) y los `<label for>` del modal apuntan a los controles ocultos del sidebar (`targetVisible:false`). Confirmado con Playwright.
  - **[MENOR — EN CORRECCIÓN]** Contraste: `--fg-dim #6c786f` = 4.38 sobre `--bg`, 4.21 sobre `--surface`, 3.98 sobre `--surface-2` (<4.5 AA) en placeholders, hints 13 px, descripciones de listas y footer.
  - **[MENOR — EN CORRECCIÓN]** Objetivo táctil `.card .likebtn` = 32×44 px a 390 px (ancho <44). El resto de controles medidos cumplen (play 44×44, chip 44, toggle 46×44, input 46, tabs 51 de alto).
  - **[SUGERENCIA — ABIERTO]** La captura `CancionPage.png` incluye el sidebar BROWSE/FILTERS a la izquierda en escritorio y la ficha actual no lo muestra; se ha pedido como mejora P2 si cabe en el plazo de corrección. El layout actual sin sidebar es funcional y legible.
  - **[SUGERENCIA — ABIERTO]** El hero de Home usa `trending[0]` aunque no tenga audio (una subida sin audio con muchos likes quedaría con play deshabilitado); se pide preferir la primera con `hasAudio`.
  - **[SUGERENCIA]** El footer de escritorio puede quedar tapado por la barra del reproductor al final del scroll; no afecta a contenido principal.
  - **Verificado correctamente:** React escapa todo (sin `dangerouslySetInnerHTML`), sin `console.log` de depuración, reproductor con un único `<audio>` en contexto global, cola, volumen/mute en `localStorage`, atajo Espacio ignorando campos/botones/modales, modales con foco atrapado/Escape/retorno de foco, formulario de subida accesible con dropzone + botón, imágenes con `alt`, sin overflow en los anchos probados, estados de carga/vacío/error en todas las páginas.
- Estado: frontend aprobado condicionado a la corrección de los 4 hallazgos menores (en curso). Calificación funcional: cumple R2–R14 salvo los puntos de accesibilidad citados.

## Ronda 2b — verificación tras correcciones de interfaz
- Fecha: 2026-12-29 11:55 -05.
- Cambios verificados en código: `SectionTitle` acepta `id` (aplicado en Home, Lists y `related-title` en Song); `Library.renderFilters(prefix)` usa `side-*` y `sheet-*` sin colisiones; `--fg-dim: #7b897e`; `.card__meta .likebtn` 44×44 en móvil; nuevo `src/components/LibrarySidebar.tsx` usado por `/song/:id` (visible ≥1200 px, oculto por debajo); hero de Home prefiere canción con `hasAudio`.
- Reconstruido y re-auditado por el director:
  - `npm run typecheck` → exit 0.
  - `npm run build` → exit 0 (cliente CSS 46.31 kB / JS 354.78 kB; servidor compilado).
  - `npm test` → 16/16 (exit 0).
  - **Auditoría Playwright final sobre build real y BD recién sembrada: 155/155 comprobaciones OK**, 0 fallos, 0 `pageerror`, 0 errores CSP/JS. Mensajes de consola: 30 × 401 esperados de `/api/auth/me` en contextos sin sesión y 1 × 422 esperado del CRC alterado.
  - Nuevas comprobaciones específicas que pasan: `--fg-dim` = `#7b897e`; hero de Home con play habilitado; `aria-labelledby` válido en Home, Lists y Song (`related-title` en `<h2>`); bottom sheet de filtros sin ids duplicados y con labels apuntando a controles visibles; like de tarjeta móvil 44×44; sidebar de ficha visible 236 px a 1440 px y oculto a 390 px; overflow 0 en 360/768/1024/1200/1279/1440 para `/`, `/library`, `/song/1`, `/library/lists`, `/upload`.
  - Capturas nuevas revisadas: `desktop-song-r2.png` (sidebar + 3 columnas + creador bajo portada), `desktop-library-r2.png`, `audit-mobile-library-playing.png`, `audit-mobile-song-top.png`. La ficha ya coincide estructuralmente con `CancionPage.png`.
- Hallazgos abiertos:
  - **[SUGERENCIA]** El footer de escritorio puede quedar tapado por la barra del reproductor al final del scroll; no afecta a contenido principal.
  - **[SUGERENCIA]** Rate limit y sesiones en memoria/local; suficientes para una instancia, a revisar antes de producción. Documentado en README.
- Estado: **APROBADO** para la primera entrega. Criterios de aceptación R1–R15 cumplidos con evidencia; pendientes solo sugerencias no bloqueantes.

## Ronda 3 — centrado de páginas en escritorio (feedback del usuario)
- Fecha: 2026-12-29 12:05 -05.
- Hallazgo del usuario: en su pantalla (1920×1080 con escalado), Inicio y Ayuda se veían pegadas a la izquierda, con un hueco grande a la derecha; en móvil se veían bien.
- Causa: `.page` tenía `max-width` pero no `margin-inline: auto`; `.site-footer p` tampoco estaba alineado al contenedor. Solo `.page--song` tenía `margin: 0 auto`.
- Corrección (director, CSS trivial): `.page { margin-inline: auto; }` y `.site-footer p { max-width: 1360px; margin: 0 auto; }` en `src/styles.css`. No afecta a `.library-layout` (biblioteca) ni a `.song-shell` (ficha ≥1200, que conserva su sidebar y `margin: 0`).
- Verificado contra el servidor de desarrollo del usuario en `localhost:5173`:
  - Home 1920×1080: `.page` x=280, ancho 1360 (márgenes 280/280); hero x=308, ancho 1304.
  - Home 1536×864: `.page` x=88, ancho 1360 (márgenes 88/88).
  - Ayuda 1920: `.page` x=440, ancho 1040 (márgenes 440/440); Ayuda 1536: x=248.
  - Móvil 390×844: `scrollWidth=390`, `innerWidth=390`, biblioteca ocupa 390 px; sin cambios en móvil.
  - Capturas nuevas: `.ai/screenshots/centered-home-1920.png`, `centered-help-1920.png` (y variantes 1536). Revisadas visualmente: contenido centrado y equilibrado.
- `npm run typecheck` → exit 0; `npm run build` → exit 0 (CSS 46.35 kB, JS 354.78 kB).
- Estado: corregido y verificado.

## Ronda 4 — Fase 2 / bloque 1: base Next.js + PostgreSQL + seed + parser
- Fecha: 2026-12-29 12:30 -05. Worktree: `SloopHub-next-migration`, rama `migration/next-supabase` (base commit `6f53493`, etiqueta `v0.1-vite` en la entrega anterior).
- Verificado por el director en el worktree:
  - `npm run db:reset` sin `DATABASE_URL` → PGlite local recreado en `data/pglite`; **8 perfiles, 12 canciones, 53 likes, 3 listas (2 públicas), 13 canciones en listas**.
  - `npm test` → **22/22** (6 parser + tests de storage y consultas con migración SQL real y seed en PGlite en memoria).
  - `npm run typecheck` → exit 0.
  - `npm run build` sin variables de entorno → exit 0; `.next/BUILD_ID` generado; el build no crea `data/`.
  - `next start -p 3010` con PGlite sembrado → `GET /` 200 con cabeceras de seguridad básicas y conteos de BD.
- Archivos auditados: `package.json`, `next.config.ts`, `postcss.config.mjs`, `tsconfig.json`, `.env.example`, `app/globals.css`, `lib/db.ts`, `lib/queries.ts`, `lib/types.ts`, `lib/sloopsong.ts`, `lib/seed.ts`, `lib/migrate.ts`, `lib/storage.ts`, `scripts/db.ts`, `supabase/migrations/0001_init.sql`, `tests/*.test.ts`, `README.md`, `THIRD_PARTY.md`.
- Fortalezas: SQL 100 % parametrizado con `ILIKE ... ESCAPE '\'` y test de `%`/`_`; listas privadas filtradas explícitamente en todas las consultas públicas; RLS habilitado con 5 políticas SELECT (lists solo públicas; list_songs solo de listas públicas) y sin políticas de escritura; UUIDs deterministas para seeds; PGlite/postgres cargados dinámicamente; `next build` no toca BD; parser GPL-free portado con sus tests; migración SQL re-aplicable; `db:reset` se niega a correr con `DATABASE_URL`.
- Hallazgos:
  - **[NO VERIFICADO — esperado]** Conexión real a Supabase (`DATABASE_URL`, pooler, SSL, SQL Editor) y RLS con roles `anon`/`authenticated`: no hay credenciales. Verificado el mismo SQL en PGlite y el catálogo RLS (`relrowsecurity` + políticas); `postgres.js` con `prepare:false/max:1/ssl:'require'`.
  - **[NO VERIFICADO — esperado]** R2 real: sin SDK/credenciales; `lib/storage.ts` solo configuración/URLs (tests). Subida R2 queda para la fase de auth.
  - **[MENOR — ABIERTO]** `lib/storage.ts::publicUrl` interpreta como clave del bucket cualquier ruta que no sea URL absoluta cuando R2 está configurado; si en el futuro conviven assets locales `/covers/...` y R2, revisar (el seed usa rutas root-relative). No afecta a esta fase (R2 no se usa en lecturas).
  - **[MENOR — ABIERTO]** `next dev` no se probó en este bloque (sí `next build` + `next start` con PGlite); se verificará en el bloque 2.
  - **[NOTA]** En Vercel con PGlite no es viable (filesystem efímero): en producción debe existir `DATABASE_URL` de Supabase. Documentado en README.
- Estado: bloque 1 aprobado; bloque 2 (interfaz Next.js solo lectura) en curso.

## Ronda 5 — Fase 2 / bloque 2: interfaz Next.js solo lectura y verificación final
- Fecha: 2026-12-29 13:15 -05. Worktree: `SloopHub-next-migration` (rama `migration/next-supabase`), luego integrado en `master`.
- Verificado por el director en el worktree:
  - `npm run db:reset` (sin env) → 8 perfiles, 12 canciones, 53 likes, 3 listas (2 públicas), 13 en listas.
  - `npm test` → **22/22**; `npm run typecheck` → exit 0; `npm run build` sin variables de entorno → exit 0 (páginas con BD marcadas `force-dynamic`; el build no toca la BD).
  - `next start -p 3010` con PGlite sembrado: 200 en `/`, `/library`, `/song/techno01`, `/explore`, `/library/lists`, `/u/santi_c`, `/upload`, `/help`; 404 en `/song/no-existe`, `/u/no_existe`, lista privada `Quiero hacerlas` (sin filtrar su nombre) y `/api/auth/me`; cabeceras `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`; sin `X-Powered-By`.
  - `next dev -p 3015/3016` con PGlite → arranca en ~0.9 s y sirve `/library` 200. Detectado que Next 16 generaba `AGENTS.md` en `next dev`; corregido con `agentRules: false` + `experimental.agentUpgrade: false` en `next.config.ts` y `AGENTS.md` eliminado; re-probado: no se regenera.
  - **Auditoría Playwright propia sobre el build real** (`/tmp/opencode/e2e/migration-audit.cjs`): **193/193 comprobaciones OK**, 0 `pageerror`, 0 errores JS; 4 respuestas 404 esperadas por las URLs inexistentes consultadas a propósito (`/api/auth/me`, canción/perfil inexistentes, lista privada). 0 overflow horizontal en 360/390/768/1024/1200/1279/1440/1920 para `/`, `/library`, `/song/techno01`, `/library/lists`, `/upload`, `/help`.
  - Flujos verificados: Home con hero reproducible; play en Home → barra inferior y audio; navegación cliente con `next/link` a `/explore` mantiene `audio.paused === false` y misma fuente; Espacio pausa/reanuda; `/library` 12 cards, búsqueda "Techno" → `Techno01` y `Rumble Machine`, filtro género Techno → 2, vista lista 12 filas, "Con vista previa", chip limpia filtros, sidebar solo listas públicas (Techno, Para cover; sin Quiero hacerlas); ficha `techno01` con creador `Santiago Cárdenas @santi_c`, `9 likes recibidos`, `2 canciones`, 4 secciones, 4 pistas, `download` → `/seeds/techno01.sloopsong`, descarga real, likes estáticos, nota de solo lectura, enlace a lista pública Techno, sidebar 236 px; enlace en sidebar de ficha → `/library?genre=Techno` con 2 cards; listas públicas 2 (sin Quiero hacerlas), detalle Techno 3 canciones, sin botones de edición; perfil `santi_c` (9 likes, 2 canciones, 2 listas públicas, sin acciones de cuenta visibles); `/upload` sin `<form>`, input file ni submit; `/help` sin credenciales de la entrega anterior, con aviso de solo lectura y créditos; metadatos `Techno01 · Santiago Cárdenas — SloopHub`.
  - Móvil 390×844: 3 pestañas (`Inicio`, `Buscar`, `Tu biblioteca`), cabecera compacta sin login, mini-reproductor 66 px encima de pestañas (y 714+66=780), audio persiste al navegar a Buscar y a la ficha; bottom sheet de filtros sin ids duplicados, labels visibles y cierre funcional; ficha sin sidebar; overflow 0 en 360/390/768.
  - Home y Help centradas a 1920 (márgenes iguales: Home `.page` x=280 ancho 1360; Help x=440 ancho 1040). A11y: un `h1` por página, `aria-labelledby` válidos, sin ids duplicados (incluido sheet abierto), imágenes con `alt`, botones/enlaces con nombre accesible.
  - Sin auth ni escritura: sin botones `Entrar`/`Crear cuenta`/`Cerrar sesión`, likes interactivos, `Añadir a lista`, `Nueva lista`, editar/eliminar; sin `/api/auth/*`; `localStorage` solo volumen/mute; la lista privada no aparece en consultas públicas y su URL da 404.
  - Capturas revisadas visualmente: `migration-desktop-home|library|song|upload|help|home-1920|help-1920`, `migration-mobile-home|song|library|lists|filters`, `audit-migration-*`. La identidad visual se mantiene: negro/verde neón, Terminus, Fukiai, sidebar + grid, ficha con sidebar ≥1200 y creador/likes bajo la portada, pistas de colores, mini-reproductor sobre pestañas.
- Hallazgos:
  - **[MENOR → RESUELTO]** `next dev` de Next 16 generaba `AGENTS.md` y avisos de upgrade; desactivado en `next.config.ts`; verificado que no se regenera.
  - **[MENOR → RESUELTO]** `scripts/db.ts` no cargaba `.env.local` (Next sí); añadido `process.loadEnvFile('.env.local'|'.env')` con prioridad para variables del shell; documentado en README.
  - **[MENOR → RESUELTO]** `public/seed-manifest.json` conservaba `demoPassword` de la fase con auth; eliminado del manifiesto, del generador y del tipo de seed.
  - **[MENOR — ABIERTO/documented]** `/library` no tiene paginación visible: muestra hasta 24 canciones (semilla 12); la consulta soporta `limit/offset` hasta 60. Documentado en README; añadir «Cargar más» cuando crezca la comunidad.
  - **[MENOR — ABIERTO/documented]** Sin CSP estricta (Next inyecta scripts de hidratación); se mantienen cabeceras básicas. Documentado en README para la fase de auth/producción.
  - **[SUGERENCIA]** `NEXT_PUBLIC_SITE_URL` está en `.env.example` pero aún no se usa en el código; reservado para metadata/canonical.
  - **[NO VERIFICADO — esperado]** Supabase real (conexión `postgres.js`, pooler, SQL Editor, RLS con roles `anon`/`authenticated`) y R2 real/subida: sin credenciales. Verificado el mismo SQL/seed/consultas con PGlite y tests de config de storage.
- Estado: **fase 2 aprobada** para integrar y desplegar en Vercel con Supabase `DATABASE_URL`; pendientes de credenciales Supabase/R2 y de la siguiente fase (auth, RLS de escritura, subida R2, paginación y CSP).

## Ronda 6 — Fase 3 / bloque 1: migración, servicio de auth y rutas /api/auth/*
- Fecha: 2026-12-29 14:20 -05.
- Auditado sobre el árbol de trabajo (sin commit): `supabase/migrations/0002_auth_upload.sql`, `lib/migrate.ts`, `lib/auth.ts`, `lib/rate-limit.ts`, `lib/http.ts`, `app/api/auth/{register,login,logout,me}/route.ts`, `tests/auth.test.ts`.
- Verificado por el director:
  - `npm test` → **37/37** (22 previos + 15 nuevos de auth), exit 0.
  - `npm run typecheck` → exit 0; `env -u DATABASE_URL npm run build` → exit 0 (rutas `/api/auth/*` dinámicas).
  - Migración 0002 idempotente con RLS activo y 0 políticas en `user_credentials`/`sessions`; `songs.file_sha256` añadida; `migrate()` aplica todos los `*.sql` ordenados y sigue siendo compatible con `migrate(db, file)`.
  - Auth: scrypt + salt 16 bytes, `timingSafeEqual`, scrypt ficticio para usuario inexistente, token de 32 bytes base64url guardado solo como sha256, TTL 30 días, expiradas se borran al consultar, cookie `HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000` y `Secure` según `COOKIE_SECURE`/`NODE_ENV`, rate limit 5/10 min registro y 10/10 min login con `Retry-After`, comprobación de `Origin`, cuerpo JSON limitado a 8 KB, errores `{ error, code }` sin filtrar detalles, 500 genérico.
  - `registerUser` y `loginUser` nunca devuelven `password_hash`; validaciones de username/displayName/password y 409 `USERNAME_TAKEN` (también captura 23505).
- Hallazgos: ninguno bloqueante ni mayor. Sugerencias no bloqueantes: `errorResponse` no registra el error inesperado en logs del servidor (solo devuelve 500 genérico) — anotado para el bloque de operación; el rate limit es por instancia en memoria (documentado en README).
- Estado: **bloque 1 aprobado**. Siguiente: bloque 2 (storage, subida, descarga, seed real de techno01).

## Ronda 7 — Fase 3 / bloque 2: storage, subida, descarga y seed real
- Fecha: 2026-12-29 14:30 -05.
- Auditado: `lib/storage.ts`, `lib/upload.ts`, `app/api/songs/route.ts`, `app/api/songs/[slug]/download/route.ts`, `app/api/media/[...key]/route.ts`, `lib/seed.ts`, `lib/queries.ts`, `scripts/db.ts`, `next.config.ts`, `package.json`, `public/seeds/techno01.sloopsong`, `tests/upload.test.ts`, `tests/storage.test.ts`, `tests/queries.test.ts`.
- Verificado por el director:
  - `npm test` → **55/55** (37 previos + 18 nuevos), exit 0; `npm run typecheck` → exit 0; `env -u DATABASE_URL npm run build` → exit 0.
  - `sha256sum techno01.sloopsong public/seeds/techno01.sloopsong public/sample/techno01.sloopsong` → los tres `fd765720688b6a66086004ace5632c5de6a8f8e2acebac02f988c6561ae7150f`.
  - Seed guarda `file_sha256` real y `file_bytes` 5376; `queries.ts` expone `downloadUrl = /api/songs/<slug>/download`; `db:reset` limpia también `data/uploads`.
  - Storage: claves estrictas `songs|covers|audio/<id>.<ext>` sin path traversal; local con `UPLOAD_DIR`; R2 con `@aws-sdk/client-s3` en `serverExternalPackages`, carga diferida y cliente inyectable probado con `Put/Get/DeleteObjectCommand`; `publicUrl` corregido (root-relative intactas, claves relativas → `/api/media/<key>` o base R2).
  - Subida: sesión antes del cuerpo (401), same-origin, rate limit 20/h por usuario, límite de cuerpo 26 MB, límites por archivo (6/3/15 MB), magic bytes de imagen/audio, extensión/MIME coherentes, SVG de portada rechazado, SVG determinista generado si falta portada, tags normalizadas, slug único `-2`, inserción en transacción con `creator_id` de sesión, limpieza de objetos ante fallo. Parser reutilizado (CRC/FUN6/`order`).
  - Descarga: bytes exactos, `Content-Disposition: attachment`, `Content-Type: application/octet-stream`, `Content-Length`, `ETag` + `X-Content-SHA256`; semillas leídas de `public/seeds` con regex y comprobación de path; subidas desde `songs/<id>.sloopsong`. Media: solo `covers/` y `audio/`, cache inmutable, `Range` 206/416, traversal → 404.
  - Tests cubren: tecnox01 real (BPM 132, 4 secciones, 4 pistas, CRC 2476984695, 5376 bytes, sha256 real, bytes idénticos en descarga), CRC alterado → 422 `CRC_MISMATCH` sin residuos, FUN5/no-JSON, validaciones de metadatos, slug duplicado, portada/audio inválidos y válidos, fallo de storage a mitad limpia objetos, límites de tamaño, SVG escapado; storage local/R2; seed real.
- Hallazgos:
  - **[MENOR — CORREGIR EN BLOQUE 3]** `npm run build` emite aviso de Turbopack: `lib/storage.ts:299 Dynamic filesystem access causes tracing of the whole project` por `path.resolve(uploadDir || …)`; añadir `/*turbopackIgnore: true*/` y comprobar que desaparece.
  - **[MENOR — CORREGIR EN BLOQUE 3]** En Vercel el handler de descarga de semillas lee `public/seeds` con `fs`; si el archivo no está en el bundle de la función debe caer a redirección 302 a `file_url` (`/seeds/<slug>.sloopsong`) en vez de 404.
  - **[SUGERENCIA]** Colisión concurrente de slug (`23505`) devolvería 500 en vez de reintentar; aceptable para el volumen actual.
  - **[SUGERENCIA]** `errorResponse` no registra errores 500 en logs; anotado para operación.
  - **[NO VERIFICADO — esperado]** R2 real y PostgreSQL/Supabase remoto sin credenciales; probado con cliente S3 inyectado y PGlite.
- Estado: **bloque 2 aprobado**; pendiente bloque 3 (interfaz de cuentas/subida, help/README y verificación en navegador).

## Ronda 8 — Fase 3 / bloque 3: interfaz de cuentas/subida, docs y verificación final
- Fecha: 2026-12-29 14:25 -05.
- Auditado: `context/AuthContext.tsx`, `components/AuthModal.tsx`, `components/Header.tsx`, `components/UploadForm.tsx`, `app/upload/page.tsx`, `app/layout.tsx`, `app/song/[slug]/page.tsx`, `app/help/page.tsx`, `app/library/lists/page.tsx`, `app/globals.css`, `README.md`, `.env.example`, `THIRD_PARTY.md`, `lib/storage.ts` (ignore de Turbopack), `app/api/songs/[slug]/download/route.ts` (fallback 302) y `app/icon.svg` (añadido por el director).
- Cambios triviales del director: `components/UploadForm.tsx` (aceptar `File.type` vacío en cliente y dejar la verdad al magic bytes del servidor), `app/icon.svg` (elimina el 404 de `/favicon.ico` en consola), `app/library/lists/page.tsx` (texto obsoleto de «cuentas y listas personales llegarán pronto» → «listas personales»).
- Verificado por el director:
  - `npm test` → **55/55**, exit 0; `npm run typecheck` → exit 0; `env -u DATABASE_URL npm run build` → exit 0 **sin aviso de Turbopack**.
  - `npm run db:reset` → 8 perfiles, 12 canciones, 53 likes, 3 listas (2 públicas), 13 en listas; borra `data/uploads` (2 archivos de la prueba previa desaparecieron).
  - **HTTP real** (`next start -p 3021`, `COOKIE_SECURE=false`, PGlite sembrado): `/api/auth/me` anónimo `{"user":null}`; registro 201 + `Set-Cookie: sloophub_session=…; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`; me autenticado; logout 204 y token viejo → `{"user":null}`; login incorrecto 401 `INVALID_CREDENTIALS` genérico; login correcto 200; registro duplicado 409 `USERNAME_TAKEN`; `POST /api/auth/login` con `Origin` ajeno → 403 `CROSS_ORIGIN`; `POST /api/songs` sin sesión → 401 `AUTH_REQUIRED`; subida real de `techno01.sloopsong` con cookie → 201 `slug: techno01-copia-curl`; descarga → 200 `Content-Disposition: attachment; filename="techno01-copia-curl.sloopsong"`, `Content-Type: application/octet-stream`, `ETag`/`X-Content-SHA256` y sha256 `fd765720688b6a66086004ace5632c5de6a8f8e2acebac02f988c6561ae7150f`; descarga de semilla `/api/songs/techno01/download` → mismo sha256 y `attachment`; CRC alterado → 422 `CRC_MISMATCH` y `/song/bad-crc` 404; portada generada `/api/media/covers/<uuid>.svg` → 200 `image/svg+xml`, cache inmutable, `Range: bytes=0-3` → 206 `bytes 0-3/4380`; archivos en `data/uploads/{songs,covers}`.
  - **Playwright real** (`/tmp/opencode/e2e/phase3-audit.cjs`, 1440×900 y 390×844): **61/61 comprobaciones PASS**, 0 `pageerror`, 0 respuestas inesperadas ≥400, único error de consola el 401 esperado del login incorrecto. Flujo completo: anónimo ENTRAR y `/upload` con puerta sin form/input file; modal con título, foco en usuario y pestañas; registro → `@usuario` + SALIR + toast; `/upload` con formulario; archivo real → título prerrellenado «Techno01»; subida → `/song/techno01-2` con BPM 132, 4 secciones A–D, PISTAS (4), creador `@pw_user_…`, portada SVG cargada, aviso de sin audio y play deshabilitado; descarga desde el botón (nombre `techno01-2.sloopsong`, sha256 exacto `fd76…150f`); descarga de la semilla `techno01` (sha256 exacto); `/api/auth/me` con sesión; logout → ENTRAR y `/upload` gate; login incorrecto (error visible en modal, sigue abierto) y correcto; `/help` con 6 MB/15 MB/cuentas y sin «solo lectura»; `/library` con 13 canciones; móvil 390: cabecera, modal cabe en 390, formulario sin overflow, botón publicar 50 px de alto; a11y (1 h1, ids únicos, imágenes con alt, botones con nombre) en `/`, `/upload` anónimo y autenticado, `/song/techno01-2`.
  - Capturas revisadas visualmente: `phase3-upload-gate.png`, `phase3-header-auth.png`, `phase3-upload-form-filled.png`, `phase3-song-uploaded.png`, `phase3-mobile-home.png`, `phase3-mobile-modal.png`, `phase3-mobile-upload.png`. Diseño coherente con la identidad (negro/verde, Terminus, bordes rectos).
- Hallazgos:
  - **[MENOR → RESUELTO]** Aviso de Turbopack por tracing de todo el proyecto en `lib/storage.ts`: corregido con `turbopackIgnore`; build sin aviso.
  - **[MENOR → RESUELTO]** `/favicon.ico` 404 en consola: añadido `app/icon.svg`.
  - **[MENOR → RESUELTO]** Texto obsoleto en `/library/lists` («Las cuentas y listas personales llegarán pronto»): actualizado.
  - **[MENOR — ABIERTO/documented]** La subida multipart en Vercel está limitada a ~4,5 MB por función; para `.sloopsong` y audios moderados sirve; audio grande requerirá subida firmada directa a R2 (documentado en README).
  - **[NO VERIFICADO — pendiente de credenciales del usuario]** R2 real y PostgreSQL/Supabase remoto: el usuario está creando el bucket; en cuanto rellene `.env.local` se prueba la subida real a R2.
- Estado: **fase 3 aprobada en local** (PGlite + storage local). Pendiente únicamente la prueba real con R2 cuando el usuario configure sus credenciales.

## Ronda 9 — Fase 3: verificación real con Cloudflare R2
- Fecha: 2026-12-29 14:40 -05.
- Contexto: el usuario creó el bucket `sloophub-assets` con acceso público R2.dev y rellenó `.env.local` (R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_PUBLIC_BASE_URL, `COOKIE_SECURE=false` para http local; `.env.local` está ignorado por git).
- Verificado por el director con `next start -p 3021` (R2 activo, `storage.kind = r2`):
  - Subida real de `techno01.sloopsong` sin portada ni audio (`title=Techno01 R2 SVG`) → 201; portada SVG generada en R2 accesible por `https://pub-…r2.dev/covers/<id>.svg` (200 `image/svg+xml`, 4372 bytes); objeto `songs/<id>.sloopsong` público (200, sha256 `fd76…150f`); descarga por `/api/songs/techno01-r2-svg/download` (200, `attachment`, `ETag`/`X-Content-SHA256`, sha256 `fd76…150f`). `data/uploads` vacío (0 archivos locales).
  - Subida real con portada WebP y audio MP3 → 201 `techno01-r2-media`; ficha con URLs R2 públicas; cover público 200 `image/webp` (sha256 igual a `public/covers/techno01.webp`); audio público 200 `audio/mpeg` (sha256 igual a `public/audio/techno01.mp3`) y `Range: bytes=0-3` → 206 `bytes 0-3/349875`; canción pública y descarga app con sha256 `fd76…150f`.
  - Playwright real sobre la ficha con R2: imagen cargada (`naturalWidth > 0`) desde `pub-….r2.dev`; botón Reproducir habilitado; audio reproduce desde la URL R2 (`paused:false`, `readyState:4`, duración 29,09 s); 0 errores de consola/red.
  - Borrado real (`DeleteObject` con `getStorage().delete`): los 5 objetos de prueba desaparecen y las URLs públicas devuelven 404; después `npm run db:reset` deja la BD local en 8/12/53/3/13 y `data/uploads` vacío. Bucket limpio para las subidas del usuario.
- Hallazgo corregido durante la prueba:
  - **[MENOR → RESUELTO]** `lib/upload.ts::prepareCover` rechazaba `Content-Type: application/octet-stream` en la portada (curl lo envía así aunque el archivo sea WebP/PNG válido). Ahora acepta `application/octet-stream` (mandan magic bytes + extensión); test añadido en `tests/upload.test.ts`; `npm test` → **55/55**, `npm run typecheck` → 0, build → 0 sin avisos.
- Docs actualizados: README y THIRD_PARTY reflejan que R2 real quedó verificado; `COOKIE_SECURE=false` es solo para pruebas locales por http (en Vercel dejar vacío/true).
- Estado: **R2 real verificado**. Pendiente para desplegar: proyecto Supabase (`DATABASE_URL` + migraciones) y Vercel.

## Ronda 10 — Supabase MCP conectado + migración 0002 aplicada en remoto
- Fecha: 2026-12-29 14:30 -05.
- Configuración: `opencode mcp add supabase --global --url 'https://mcp.supabase.com/mcp?project_ref=qfembmgopoigviytlqwy&features=…'` añadió el servidor remoto a `~/.config/opencode/opencode.jsonc` (backup `opencode.jsonc.bak.20261229-142313`); `opencode mcp list` → `✓ supabase connected`. Skills oficiales `supabase` y `supabase-postgres-best-practices` instaladas en `~/.agents/skills` con `npx skills add supabase/agent-skills -g -a opencode -s '*' -y`.
- Estado inicial del proyecto Supabase (`qfembmgopoigviytlqwy`): 5 tablas de `0001_init.sql` ya existían (0 filas), RLS activo y 5 políticas SELECT; faltaban `user_credentials`, `sessions` y `songs.file_sha256` (0002).
- Acción: aplicada migración `0002_auth_upload` vía MCP `apply_migration` → `success: true`.
- Verificado vía MCP `execute_sql`: 7 tablas en `public` con RLS activo (`profiles, songs, likes, lists, list_songs, user_credentials, sessions`); `songs.file_sha256` existe (text); siguen exactamente 5 políticas SELECT públicas; `list_migrations` registra `0002_auth_upload`. Advisors de seguridad: solo INFO `rls_enabled_no_policy` en `sessions` y `user_credentials` (intencional: acceso solo server-side, sin políticas para anon/authenticated).
- Pendiente: falta `DATABASE_URL` (pooler de transacciones, puerto 6543) en `.env.local`/Vercel para sembrar (`npm run db:seed`) y probar la app contra Supabase; después, despliegue en Vercel.

## Ronda 11 — Supabase sembrado; verificación HTTP detenida por timeout
- Fecha: 2026-12-29.
- `npm run db:migrate` y `npm run db:seed` conectaron a PostgreSQL y terminaron con código 0. Lectura posterior por MCP: 8 perfiles, 12 canciones, 53 likes, 3 listas (2 públicas) y 13 canciones en listas. `techno01` tiene 5376 bytes y la huella del original. `db:seed` es destructivo; no repetir para diagnosticar.
- **[MAYOR — ABIERTO]** `app/library/page.tsx:22` y otras páginas con BD: `/library` en el servidor del usuario (3000) no respondió en 25 s (`HTTP 000`); `/library`, `/explore` y `/song/techno01` agotaron 45 s en el servidor temporal (3022). El acceso a datos desde un script sí devolvió 12 canciones y la ficha de `techno01`. Causa no aislada; próxima comprobación propuesta: una sola ruta de lectura con plazo explícito para distinguir render de espera en la conexión.
- Verificación de registro/subida/descarga con Supabase + R2: **no completada**. Cancelado el grupo del servidor temporal (`SIGTERM`, salida 143); `ss -ltnp` confirmó que el puerto 3022 dejó de escuchar y el 3000 siguió activo. No desplegar aún.

## Ronda 12 — Causa del timeout reproducida sin Next.js
- Fecha: 2026-12-29. Solo lectura en Supabase. Ejecutadas las mismas tres lecturas de `app/library/page.tsx:22` con `lib/db.ts:104–110`, usando conexiones independientes y 12 s de plazo por caso; proceso acotado por `timeout --kill-after=2s 20s`, salida 0.
  - Pooler de transacciones, `6543` **en serie**: `OK` en 5230 ms, 12 canciones (incluida `techno01`), 2 listas públicas y filtros completos.
  - Mismo `6543` **en paralelo**: `PROBE_TIMEOUT` en 12083 ms, sin completar las lecturas de canciones ni filtros. El único resultado parcial (1 lista) tampoco coincide con ambos controles.
  - Mismo host y credenciales, puerto de sesión `5432` **en paralelo**, cambiado solo en memoria: `OK` en 4544 ms, las mismas 12 canciones, 2 listas y filtros.
- **[MAYOR — CAUSA AISLADA, CORRECCIÓN PENDIENTE]** `lib/db.ts:104–110` + `app/library/page.tsx:22`: la combinación de lecturas concurrentes con el pooler compartido de transacciones falla incluso fuera del render. La [guía oficial de Postgres.js](https://supabase.com/docs/guides/database/postgres-js) documenta el bloqueo o mezcla de resultados con pipelining en ese modo. Corrección propuesta: usar el URI del pooler de sesión (`5432`) para el servidor local y validar `/library` por HTTP; elegir y probar una estrategia compatible antes de usar el modo de transacciones en producción.
- No se modificaron `.env.local`, código, datos, R2 ni el servidor en ejecución. HTTP con puerto `5432` y registro/subida/descarga contra Supabase + R2 siguen sin verificarse.

## Ronda 13 — Incidencia en la URL pública de Vercel
- Fecha: 2026-12-29. URL confirmada por el campo `homepage` del repo GitHub: `https://sloop-hub.vercel.app`.
- GET públicos sin escritura, `curl --connect-timeout 5 --max-time 14`: `/` → HTTP 200 en 1,30 s; `/help` → HTTP 200 en 0,51 s; `/library` → `curl: (28) Operation timed out after 14002 milliseconds with 0 bytes received`. No se observó un código 504 de Vercel: fue el límite del cliente.
- La URL pública muestra «Solo lectura». `git ls-remote origin HEAD refs/heads/master` apunta a `bbe0e64` (fase 2) y los cambios de fase 3 siguen locales. En ese commit, `app/library/page.tsx` ya ejecuta las tres lecturas con `Promise.all` y `lib/db.ts` usa una conexión. Patrón compatible con la ronda 12, pero el valor efectivo de `DATABASE_URL` y el log de ejecución de Vercel no están verificados.
- **[MAYOR — ABIERTO]** Recuperación propuesta si Production usa el pooler de transacciones: usar el URI de sesión (`5432`) y redesplegar el mismo código; comprobar `/library` en la URL pública. No se cambiaron variables, despliegues ni datos.

## Ronda 14 — Revisión con MCP de Vercel: timeouts de 300 s en producción
- Fecha: 2026-12-29. Solo lectura vía MCP de Vercel (equipo `team_gXHIYwfaPFHPaTr6RDDi3QcL`, proyecto `prj_1kW1WI3AhnFHX7GBzC70bDTCr9pS`).
- Producción: `sloop-hub.vercel.app` → `dpl_Hyfs3nR9xvppHNseFoU16EgEBc53`, estado READY, target production, commit `bbe0e64` (fase 2, solo lectura, `master` remoto). Node 26.x, Fluid activo, región `iad1`, timeout por defecto 300 s. Los cambios de fase 3 siguen sin commitear ni subir.
- Variables del proyecto Vercel: **solo `DATABASE_URL`** (tipo sensitive, targets production y preview); no están las 5 `R2_*` ni `COOKIE_SECURE` (correcto no definirla en prod). No se descifró el valor.
- `get_runtime_errors` (3 h): 1 grupo, **63 errores**, 4 usuarios, ruta `/library` y otras (`/`, `/explore`, `/song/[slug].rsc`, `/u/[username].rsc`, `/index.rsc`); primer evento 18:47:18Z, último 19:53:59Z; mensaje: `Vercel Runtime Timeout Error: Task timed out after 300 seconds`. En `get_runtime_logs` (últimos 50 min) aparecen timeouts de `GET /`; el rango de 3 h falló por retención de 1 h del plan Hobby.
- **[MAYOR — CAUSA PROBABLE, FALTA CONFIRMAR PUERTO EN VERCEL]** El patrón coincide con la ronda 12: lecturas en paralelo con `postgres.js` sobre el pooler compartido de transacciones (`6543`), que se cuelgan en vez de fallar. El `DATABASE_URL` local sigue en `6543`; el de Vercel no se descifró. Corrección propuesta: poner el URI de **Session pooler (`5432`)** en Production y redesplegar el mismo commit; después subir fase 3 (commit/push) y añadir las 5 variables `R2_*` a Vercel (sin ellas las subidas irían a `data/uploads`, efímero/read-only en Vercel). No se modificaron variables, despliegues ni datos.

## Ronda 15 — Recuperación de producción tras cambiar a Session pooler
- Fecha: 2026-12-29. El usuario actualizó `DATABASE_URL` en Vercel Production y redesplegó el mismo commit `bbe0e64` → nuevo deployment `dpl_9YBoseMFarW6NgNZc6yxMxSk4czu` (READY, creado 20:04:51Z; variable actualizada 20:04:45Z).
- Verificado con `curl` contra `https://sloop-hub.vercel.app`: `/` 200 en 1,37 s (12 tarjetas), `/library` 200 en 0,74 s (12 tarjetas, `Techno01` presente), `/song/techno01` 200 en 1,56 s, `/help` 200 en 0,41 s; sin códigos de timeout en el HTML.
- Verificado con MCP de Vercel: logs de error del nuevo deployment (`dpl_9YBoseM…`) en los últimos 15 min → ninguno. El grupo de 61 timeouts de `get_runtime_errors` corresponde al deployment anterior (`dpl_Hyfs3nR9…`, último evento 19:53:59Z). Variables del proyecto: solo `DATABASE_URL` (sensitive, production+preview), actualizada en el redeploy; no hay `R2_*`.
- La página pública sigue siendo la fase 2 («Solo lectura»): los cambios de fase 3 siguen locales sin commit ni push. Próximo paso: verificar fase 3 contra Supabase (sesión 5432) + R2, añadir las 5 `R2_*` a Vercel Production, commit/push y deploy.

## Ronda 16 — Fase 3 verificada contra Supabase (5432) + R2 real; docs de pooler corregidas
- Fecha: 2026-12-29. `.env.local` actualizado por el usuario a Session pooler `5432`.
- `npm test` → 55/55; `npm run typecheck` → 0; `npm run build` → 0 sin aviso de tracing.
- E2E con `next start -p 3023` (Supabase 5432 + R2 real): `/library` 200 en 3,14 s; `/song/techno01` 200 en 3,81 s; `POST /api/auth/register` 201; `POST /api/songs` con `techno01.sloopsong` + portada WebP + audio MP3 → 201 `techno01-supa-e2e`; ficha 200 con URLs R2 públicas de portada/audio; descarga `/api/songs/techno01-supa-e2e/download` → 200 `attachment`, `ETag`/`X-Content-SHA256` y sha256 `fd76…150f`; objetos R2 públicos: cover 200 `image/webp` (sha256 = `public/covers/techno01.webp`), audio 200 `audio/mpeg` (sha256 = `public/audio/techno01.mp3`) con `Range: bytes=0-3` → 206, `songs/<id>.sloopsong` 200 sha256 `fd76…150f`; fila en Supabase con `file_bytes` 5376 y `file_sha256` real.
- Limpieza: borrados canción y perfil de prueba (MCP SQL) y los 3 objetos R2 (`DeleteObject`); Supabase vuelve a 12 canciones, 8 perfiles, 53 likes, 3 listas (2 públicas), 13 en listas, 0 sesiones/credenciales; URLs públicas R2 → 404. Servidor de prueba 3023 detenido.
- Docs corregidas: README y `.env.example` ahora indican **Session pooler (5432)** y advierten de que `6543` con `postgres.js` cuelga consultas concurrentes; Supabase real pasa de «no verificado» a verificado.
- Estado: fase 3 lista para commit/push y despliegue; pendiente añadir `R2_*` a Vercel Production y desplegar.

## Ronda 17 — Fase 3 desplegada en producción y verificada
- Fecha: 2026-12-29. Commit `a3b771b` subido a GitHub `master` (deploy key `sloophub_ed25519` con write access) → Vercel `dpl_CjLVgmNPBENMXUZoukJSFYc6HWVr` READY en 20 s, alias `sloop-hub.vercel.app`, Node 26, regiones `iad1`.
- Variables Vercel Production: `DATABASE_URL` (5432), `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BASE_URL`, `NEXT_PUBLIC_SITE_URL`; sin `COOKIE_SECURE=false`.
- HTTP producción: `/` 200 2,38 s, `/library` 200 1,38 s (12 tarjetas), `/upload` 200 0,81 s, `/help` 200 0,38 s, `/api/auth/me` → `{"user":null}`; sin rastro de «Solo lectura».
- Playwright real contra `https://sloop-hub.vercel.app` (1440×900 y 390×844): **59/61 PASS**; los 2 fallos son del script: el 401 esperado del login incorrecto (Vercel lo registra sin «(Unauthorized)») y cancelaciones `net::ERR_ABORTED` de prefetch `?_rsc=` de Next al navegar. Flujo verificado: cabecera ENTRAR sin «Solo lectura»; `/upload` con puerta sin formulario; registro → `@pw_user_…` + SALIR; subida de `techno01.sloopsong` → `/song/techno01-2` con BPM 132, 4 secciones, 4 pistas, creador correcto, portada SVG en R2 pública cargada; botón de descarga → `techno01-2.sloopsong` sha256 `fd76…150f`; descarga de `techno01` semilla sha256 `fd76…150f`; logout/login (error visible + correcto); `/help` con 6/15 MB y sin «solo lectura»; `/library` 13 canciones tras la subida; móvil sin overflow y botón publicar ≥44 px; a11y sin duplicados/h1 únicos.
- Limpieza: borrados `techno01-2` y los dos usuarios `pw_user_my95cj13`/`pw_mob_my95cj13` en Supabase; borrados `songs/<id>.sloopsong` y `covers/<id>.svg` de R2 (URLs públicas → 404; bucket con 0 objetos). Supabase de vuelta a 12 canciones, 8 perfiles, 53 likes, 3 listas (2 públicas), 13 en listas, 0 sesiones/credenciales. `/library` sigue 200.
- Estado: **fase 3 aprobada y en producción**. Pendientes fuera de alcance: likes interactivos, listas personales, recuperación de contraseña, subida firmada directa a R2 para >4,5 MB y CSP estricta.

## Ronda 18 — Cierre documental de la fase 3
- Fecha: 2026-12-29. Sin cambios de código ni verificaciones nuevas: se alineó la documentación con el estado verificado en las rondas 16–17 (README con sección «Producción», pendientes actualizados, `.ai/plan.md` con estado final, D16 en `.ai/decisions.md`). El estado de datos y bucket R2 al cierre se mantiene: 8 perfiles, 12 canciones, 53 likes, 3 listas (2 públicas), 13 canciones en listas; bucket R2 con 0 objetos.

## Ronda 19 — Registro con 500 por agotamiento del Session pooler; cambio a Transaction pooler + max_pipeline 1
- Fecha: 2026-12-29. Incidencia del usuario: al registrarse veía «Error interno». Diagnóstico con MCP de Supabase: 16 conexiones idle de `Supavisor` (límite `pool_size: 15` en Session pooler); prueba directa con `lib/auth.ts::registerUser` contra Supabase → `PostgresError code=XX000 "(EMAXCONNSESSION) max clients reached in session mode - max clients are limited to pool_size: 15"`. En Vercel no había errores de runtime porque `errorResponse` no registraba el 500.
- Estado de la cuenta del usuario: `chanti` (display «chantilly») sí existe en `public.profiles` + `user_credentials` + 1 sesión (creada 20:22:34Z) y tiene la canción `techno01-2` (20:23:42Z, 5376 bytes, sha256 `fd76…150f`, portada SVG en R2). No se tocaron esos datos.
- Prueba de opciones contra Supabase real (6543, en memoria):
  - `postgres.js` default y `max_pipeline: 5`: `TEST_TIMEOUT` a 10 s en lecturas paralelas.
  - `max_pipeline: 1`: lecturas paralelas + transacción + rollback OK (9,6 s desde Colombia); `max_pipeline: 0` rompe `sql.begin()` (no se usa).
- Corrección: `lib/db.ts` añade `max_pipeline: 1`; `lib/http.ts` registra solo el código del error inesperado en logs (`[api] unexpected error <code>`); README, `.env.example`, `.ai/plan.md` vuelven a recomendar Transaction pooler 6543. `DATABASE_URL` de Vercel Production/Preview actualizado a 6543 (sin mostrar el valor). `.env.local` local cambiado a 6543.
- Verificación local con 6543 + `max_pipeline: 1`: `npm test` 55/55, typecheck 0, build 0; `/library` 200 (5,8 s desde Colombia), `/song/techno01` 200, registro 201, subida 201 `pool-test-song`, descarga sha256 `fd76…150f`, 10 `/api/auth/me` concurrentes 200; 15 `/library` concurrentes en un solo proceso local tardaron >25 s por latencia serializada (no cuelgan). Datos de prueba borrados (canción, perfil y objetos R2 → 404).
- Verificación en producción (`dpl_Q3bxLPnFM2tP8hLre3Tz2qGE6286`, commit `0df04df`, READY): `/library` 200 en 2,27 s (13 tarjetas: 12 semilla + `techno01-2`), `/song/techno01` 200 3,31 s, `/song/techno01-2` 200 1,82 s (portada R2 del usuario carga), descarga de `techno01` y `techno01-2` sha256 `fd76…150f`; registro `prodfix_test` 201; subida `prod-fix-test` 201; descarga `attachment` sha256 `fd76…150f`; login 200; 5 `/library` concurrentes 200 (1,04–2,35 s). Limpieza de `prod-fix-test`/`prodfix_test` y sus objetos R2. BD final: 13 canciones (incluye `techno01-2` de `chanti`), 9 perfiles, 53 likes, 3 listas (2 públicas), 13 en listas, 1 sesión, 1 credencial; R2 con 2 objetos (los de `techno01-2`, del usuario).
- Estado: **corregido y verificado en producción**; la causa raíz queda documentada en D17.

## Ronda 21 — Fase 4: portadas subidas → WebP 600×600 máx. (mín. 200×200)
- Fecha: 2026-12-29 16:10 -05. Encargo único a `dev` (sesión `ses_d3c63544cffe4L7G49JN3iE7l6`), estado COMPLETO.
- Archivos auditados (`git diff` real): `lib/upload.ts`, `next.config.ts`, `package.json`, `package-lock.json`, `tests/upload.test.ts`, `components/UploadForm.tsx`, `app/help/page.tsx`, `README.md`; `.ai/*` solo por el director. `git status --short` sin archivos basura ni fuera de alcance.
- Verificado por el director:
  - `npm test` → 58/58 pasan, exit 0 (antes 55; +3 tests nuevos y 1 actualizado).
  - `npm run typecheck` → exit 0. `npm run build` (sin variables de entorno) → exit 0, 18 rutas generadas.
  - `lib/upload.ts:330-404`: `prepareCover` async; mantiene orden de validaciones (3 MB → 413; magic bytes, extensión y MIME → 400 `INVALID_COVER`); `sharp(bytes, { limitInputPixels: 24_000_000, animated: false }).rotate()`; mínimo 200×200; `resize({ width: 600, height: 600, fit: 'cover', position: 'centre', withoutEnlargement: true })`; `webp({ quality: 72, effort: 4 })`; sin `withMetadata()`; errores de `sharp` → 400 `INVALID_COVER` genérico (re-lanza `HttpError` propios); salida `{ keySuffix: 'webp', contentType: 'image/webp' }`; `createSongFromUpload` hace `await prepareCover`. Portada SVG generada (`renderCoverSvg`) intacta.
  - `next.config.ts`: `'sharp'` en `serverExternalPackages`. `package.json`/lock: `sharp@^0.35.6` pasa a dependencia directa sin cambio de versión (los flags `optional` del lock se ajustan solos).
  - Prueba propia con `sharp` del host: orientación EXIF 6 en JPEG 800×400 → salida WebP 400×600 (rotación aplicada); ejemplo con ruido 1600×1200 JPEG 1546 KB → WebP 600×600 136 KB.
  - Tests nuevos (deterministas, con imágenes reales generadas por `sharp`): PNG 800×800 → `covers/<id>.webp` `image/webp`, cabecera RIFF/WEBP, `format=webp`, dimensiones ≤ 600, `cover_url` `.webp`, audio MP3 intacto; JPEG 1600×1200 con detalle → 600×600 y `bytes` de salida < entrada, solo objetos `songs/<id>.sloopsong` y `covers/<id>.webp`; PNG RGBA → WebP con `hasAlpha=true`; rechazos 400 `INVALID_COVER` sin fila ni archivos residuales para 120×120, PNG corrupto con cabecera válida y 7000×4000 (> 24 MP).
  - Textos actualizados en `components/UploadForm.tsx` (hint + lista de requisitos), `app/help/page.tsx` y `README.md`: JPEG/PNG/WebP ≤ 3 MB, mínimo 200×200, conversión automática a WebP máx. 600×600.
- Seguridad/robustez: sin cambios en límites de cuerpo, auth ni rate limit; nombre de objeto UUID y tipo fijado por el servidor; metadatos EXIF/GPS eliminados al no usar `withMetadata()`; límite de 24 MP contra bombas de descompresión; SVG sigue rechazado; sin secretos.
- Hallazgos: ninguno bloqueante, mayor ni menor.
- No verificado: despliegue real en Vercel con `sharp` nativo (fuera de alcance; `next build` local en verde y sharp ya es dependencia de Next 16 en ese runtime); no había portadas subidas previas que migrar (la única canción de producción tiene portada SVG generada).
- Estado: **aprobado**. Criterios de aceptación de Fase 4 cumplidos (1–6).


## Ronda 23 — Despliegue de Fase 4 (portadas subidas → WebP)
- Fecha: 2026-12-29 16:40 -05. Commit `a4bba82` (`feat: convert uploaded covers to WebP (max 600x600, min 200x200)`) publicado en `origin/master` con push SSH (`sloophub_ed25519`); el resto de cambios del árbol de trabajo (otro agente: cuotas/Cloudflare, motor SLOOP WASM, GPL) quedó sin incluir.
- Contenido del commit verificado en árbol aislado (`git archive` + `node_modules` enlazado): `npm test` 58/58, `npm run typecheck` 0, `npm run build` 0.
- Vercel: deployment `dpl_4EDoNQEphh3JWJX8NBwcfiDsFYaR` (proyecto `sloop-hub`, production, commit `a4bba8237e691c805f1607c918a53a65b9e10b2e`) en estado **READY**, alias `sloop-hub.vercel.app`.
- Verificado en producción: `/upload` 200 y chunk cliente `1bisv9hv-ucft.js` contiene «Se convierte automáticamente a WebP (máx. 600×600 px)»; `/help` 200 contiene «se convierte automáticamente a <strong>WebP</strong>» y «600×600 px</strong> como máximo»; `/api/songs/techno01-2/download` 200, 5376 bytes, sha256 `fd76…150f` (carga `lib/upload` → `sharp` en runtime Vercel sin error); `/library` 200; runtime logs del deployment sin errores.
- No verificado: subida real con portada en producción (no se escribió en BD/R2 de producción para no dejar residuos ni interferir con el otro agente); la conversión está cubierta por los tests locales con la misma versión fijada de `sharp` (0.35.6) y el runtime de Vercel carga `sharp` correctamente.
- Estado: **desplegado y verificado** (salvo subida real en prod, indicada arriba).

## Ronda 24 — Bloque A (parser FUN6 completo, snapshot, FirmwareAudio, endpoint /source)
- Fecha: 2026-12-29. Auditado el código real, no el informe.
- `git status`: solo `lib/sloopsong.ts`, `tests/parser.test.ts` modificados y `lib/sloop/{constants,snapshot,firmware-audio}.ts`, `app/api/songs/[slug]/source/route.ts`, `tests/sloop-engine.test.ts`, `tests/source-route.test.ts` nuevos (más `public/sloop/*`, `LICENSE`, `docs/`, `THIRD_PARTY.md` del director). No se tocaron archivos de la sesión paralela.
- Pruebas ejecutadas por el director: `node --import tsx --test tests/parser.test.ts tests/sloop-engine.test.ts tests/source-route.test.ts tests/upload.test.ts` → **38/38 pass**; `npm run typecheck` → 0.
- Paridad con el editor oficial (script `/tmp/opencode/official-parity-real.ts`): estado de `buildWorkletState(techno01)` cargado en `makeMockDevice` + `previewSnapshot` de `web/editor.html` @ bac9c05 y renderizado con el mismo WASM vs nuestro `FirmwareAudio` → **maxDiff = 0**, energía 13269.6 en 1 s, transporte idéntico `[8,8,8,8]`.
- Revisión de código: base64 estricto canónico propio, sin `Buffer`/`node:*` en `lib/sloopsong.ts` ni `lib/sloop/*`; validación estricta de `order` y de FUN6 de secciones; `externalResources` detecta SAMPLE/GRAIN USR, FM6 banco, kits USR/SYN; G_TXSRC no es detectable porque FUN6 solo guarda globales 0–31 (documentado, no defecto). `dstep.on` como `boolean[16]` en el proyecto y máscara en el snapshot (correcto para el worklet).
- **[SUGERENCIA — no bloqueante]** `lib/sloop/constants.ts`: el comentario de `TRACK_PARAMS` dice «P_LEVEL..P_POL»; el rango real es «P_LEVEL..P_VLEAD».
- **[SUGERENCIA — no bloqueante]** `lib/sloop/firmware-audio.ts::sync` serializa con `JSON.stringify` por paso en cada sincronización; aceptable (sync sólo al cambiar estado), vigilar si se llama por frame.
- Estado: **bloque A aprobado**. Siguiente: bloque B (motor de navegador, WAV, reproductor nativo).

## Ronda 25 — Bloque B (motor de navegador + reproductor nativo) y ronda de corrección 1
- Fecha: 2026-12-29. Auditado el código real, no el informe.
- Archivos propios: `lib/sloop/{engine,song-source,wav,render}.ts`, `components/SloopPlayer.tsx`, `tests/sloop-wav.test.ts`, `app/song/[slug]/page.tsx` (solo cambio de componente y nota de PISTAS; se conservaron los cambios de `cached-queries` de la sesión paralela), `app/globals.css` (bloque `.sloop-*` al final).
- Pruebas del director: `npm test` → **89/89 pass**; `npm run typecheck` → 0; `npm run build` sin variables de entorno en copia aislada (`/tmp/opencode/sloophub-e2e`) → 0.
- E2E Chromium headless (Playwright, copia aislada con PGlite + storage local, puerto 3117): **37/37 PASS** (detalle en `docs/sloop-integration.md` §10.2). Capturas: `.ai/screenshots/sloop-native-desktop.png`, `sloop-native-mobile.png`.
- **[MENOR — CORREGIDO por el director]** `app/globals.css`: `.sloop-volume { width: 76px }` perdía frente a `input[type=range] { width: 100% }` (especificidad 0,1,1) → el input medía 175 px y desbordaba 18 px a 768 px. Cambiado a `.sloop-controls__vol .sloop-volume`.
- **[MENOR — CORREGIDO por el director]** `components/SloopPlayer.tsx`: «A (1 compases)» → helper `barsText` («1 compás» / «N compases»).
- **[MAYOR — CORREGIDO en ronda 1 con dev]** modo Canción: al cambiar de entrada se hacía `sync()` sin reiniciar el transporte; el firmware hace `arrangement_apply` + `seq_reset_tracks(phase)` (`seq.c:3335-3343`) → ahora `eng.restart(st)` (cada pista arranca en el paso 0 en el límite del compás).
- **[MAYOR — CORREGIDO en ronda 1 con dev]** modo Canción: los globales de cada sección sustituían a los del loop; el firmware con `all=0` solo copia `G_DRLVL`(25), `G_DRREV`(26) y `G_DRDLY`(32) (`project.c:489-500`). Añadido `buildSongEntryState` en `snapshot.ts` + test (BPM del loop se conserva; 25/26/32 salen de la sección).
- **[MENOR — CORREGIDO en ronda 1 con dev]** `lib/sloop/render.ts`: loop/sección-usaban segundos redondeados a centésimas (320 607 frames en vez de 320 727 a 132 BPM). Ahora frames exactos por compases; WAV del loop = 408 927 frames (4 compases + 2 s de cola).
- **[MENOR — CORREGIDO por el director]** `lib/sloop/render.ts`: el render de modo Canción usaba `buildWorkletState(sección)` en vez de `buildSongEntryState`; alineado con la reproducción para que el WAV suene igual que el reproductor.
- Otros puntos revisados: `SloopEngine` no toca `window`/`AudioContext` al importar (seguro para SSR); `AudioContext` a 44,1 kHz obligatorio con error claro; `suspend()/resume()` para pausa real (verificado en Chromium: `currentTime` no avanza suspendido); descarga del original verificada por sha256 antes y después de reproducir; sin dependencias nuevas; sin cambios de BD; sin audio simulado.
- `:memory:/` en la raíz del repo es un directorio no rastreado creado por pruebas de la **sesión paralela** (no por esta tarea; `createPgliteDb(':memory:')` de nuestros tests es en memoria real). No se borra.
- Estado: **bloque B aprobado; Fase 1 y Fase 2 implementadas y verificadas en local**. Pendiente: commit/deploy (no realizado; no se tocó producción).

## Ronda 26 — Commit selectivo, push y verificación en producción del motor SLOOP
- Fecha: 2026-12-30. Ante el push del otro agente (`c8089ff`, solo WebP), se preparó un commit selectivo rebasado sobre `HEAD` con solo la integración SLOOP (sin el trabajo sin commitear de Turnstile/cuotas/caché de la otra sesión): índice temporal (`GIT_INDEX_FILE`), versiones limpias de `README.md`, `app/help/page.tsx`, `app/song/[slug]/page.tsx` (sin `cached-queries`), `.ai/{plan,decisions,review}.md` (solo nuestras entradas) y el resto de archivos propios. Numeración corregida: nuestra decisión D19→D21 y Rondas 21/22→24/25 (las entradas duplicadas del otro agente no se tocaron). Antes se limpió un staged residual del índice que borraba la Ronda 23 ajena.
- Árbol validado en aislado (`git archive` + `node_modules`): `npm test` 79/79, `npm run typecheck` 0, `npm run build` sin variables de entorno 0, E2E Chromium 37/37 PASS, `/help` con textos de WebP + motor nativo + GPL.
- Commit **`b2bdac9b7144cace620ef9a144f9c883e01fdcda`** (`feat: native SLOOP 2.8.5 playback with official WASM engine (GPL-3.0-only)`), 30 archivos, solo de esta integración; push SSH `c8089ff..b2bdac9` a `origin/master`. El árbol de trabajo conserva intactos los cambios sin commitear de la otra sesión.
- Vercel: deployment `dpl_BZXEAqp5R3xp2x659rbNwxch5GAp` **READY** con commit `b2bdac9`, alias `sloop-hub.vercel.app`.
- Verificado en producción (solo lectura, sin escribir en BD/R2): `/help` 200 con «motor real del firmware SLOOP 2.8.5» y «GPL-3.0-only»; `/song/techno01-2` 200 con `.sloop-player`; `/api/songs/techno01-2/source` 200 `application/json` inline, sha256 `fd765720…150f`, `nosniff`; `/api/songs/no-existe/source` 404; `/sloop/sloop-preview.wasm` 200 `application/wasm`, 796 155 bytes, sha256 `6cecf8ee…2fb0`; `/sloop/preview-worklet.js` 200 `application/javascript`.
- Playwright contra producción (`/song/techno01-2`, 1440×900): **10/10 PASS** — player `ready`, mezclador ANALOG/GRAIN/SAMPLE (DEEP BASS)/DRUMS (TECHNO), 3 piano rolls (38 notas) + 17 filas de batería, play → `playing` con tiempo avanzando (1,93 s), paso resaltado, pausa, stop, Exportar WAV = 408 927 frames con RMS 0,1726, sin errores de consola.
- Estado: **desplegado y verificado en producción**; pendiente ajeno: commitear el trabajo de Turnstile/cuotas/caché de la otra sesión.

## Ronda 27 — Textos obsoletos de subida («el navegador no reproduce .sloopsong»)
- Fecha: 2026-12-30. Reporte del usuario: `components/UploadForm.tsx` seguía diciendo «El navegador no reproduce `.sloopsong`…» (ayuda del campo de audio) y «la vista previa web es una aproximación y no el sonido del FM-1» (REQUISITOS Y LÍMITES). Corregidos ambos: la ficha reproduce el `.sloopsong` con el motor nativo SLOOP 2.8.5 (WASM), el audio de vista previa es opcional y el archivo no incluye samples USR, parches FM6 de usuario ni kits SYN. `grep` en `app/`, `components/` y `lib/` sin restos de «no reproduce» / «aproximación» / «no es el sonido».
- Commit selectivo **`38154d0`** (`fix(upload): replace obsolete "browser cannot play .sloopsong" texts`), solo `components/UploadForm.tsx` (versión `HEAD` + textos nuevos), validado en aislado: `npm test` 79/79, `tsc --noEmit` 0, `next build` 0, Playwright con sesión en `/upload` (textos nuevos presentes, viejos ausentes). Push `02930cd..38154d0`.
- Vercel: `dpl_3r6tktycdbtjWmVNRoXuacuUVXLS` READY (commit `38154d0`); el chunk cliente servido en `/upload` contiene el texto nuevo y ninguno de los chunks referenciados tiene el viejo. El árbol de trabajo conserva el trabajo sin commitear de la otra sesión (su diff de `UploadForm.tsx` queda solo con lo suyo).
- Estado: **corregido y en producción**.
