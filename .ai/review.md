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
