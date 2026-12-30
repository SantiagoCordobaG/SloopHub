# SloopHub — decisiones y cambios de alcance

> Registro append-only. Cada entrada: fecha, decisión, motivo, consecuencias.

## 2026-12-29 — D1: stack local full-stack
- **Decisión:** React 19 + TypeScript + Vite en cliente; Node 22 + Express 5 + SQLite (`better-sqlite3`) en servidor; un solo `package.json`.
- **Motivo:** el repo no tenía stack ni backend; la comunidad necesita cuentas, subidas, likes y listas persistentes sin servicios externos.
- **Consecuencia:** `npm run dev` arranca ambos; `npm run build` + `npm start` sirve la app completa.

## 2026-12-29 — D2: solo likes, sin estrellas
- **Decisión:** un único sistema de "me gusta" (corazón) por usuario y canción; las listas son colecciones guardadas.
- **Motivo:** el usuario aprobó empezar con solo likes y listas tipo "Techno", "Quiero hacerlas", "Para cover".
- **Consecuencia:** no hay rating numérico; "Populares" ordena por likes.

## 2026-12-29 — D3: Fukiai + Terminus vendorizados
- **Decisión:** copiar los SVG de Fukiai usados a `public/fukiai/icons/` con `LICENSE` y `NOTICE`; copiar Terminus TTF regular/bold a `public/fonts/terminus/` con `COPYING`.
- **Motivo:** evitar CDN y respetar licencias; Terminus es OFL 1.1 y Fukiai HPL 1.0.
- **Consecuencia:** la HPL 1.0 no autoriza comercialización restringida de Fukiai; si el sitio se monetiza, pedir permiso o sustituir iconos. Fukiai no trae corazón: se añade uno propio coherente con el set.

## 2026-12-29 — D4: parser `.sloopsong` FUN6 y vista previa
- **Decisión:** validar siempre formato/objetos/CRC32/orden; extraer BPM, pistas, pasos, secciones y duración de proyectos FUN6. Si el proyecto es de formato anterior, rechazar con 422.
- **Motivo:** `techno01.sloopsong` es FUN6 (3816 bytes, CRC válido); la verificación de CRC es la que hace SLOOP y evita archivos dañados.
- **Consecuencia:** el navegador no reproduce `.sloopsong`; se admite audio de vista previa opcional. Las semillas usan una síntesis aproximada del patrón, etiquetada como vista previa web, y no se presenta como sonido fiel del FM-1.

## 2026-12-29 — D5: datos demo explícitos
- **Decisión:** precargar 12 canciones (incluida `techno01` real del usuario en la cuenta demo), 8 creadores ficticios, portadas y audios generados localmente, y las listas "Techno", "Quiero hacerlas", "Para cover".
- **Motivo:** la biblioteca necesita contenido para evaluar diseño y flujos; no hay comunidad real todavía.
- **Consecuencia:** README y `/help` aclaran que los datos demo son ficticios; `npm run db:reset` los regenera.

## 2026-12-29 — D6: reproductor persistente global
- **Decisión:** un solo `<audio>` en un contexto React por encima de las rutas; barra inferior en escritorio y mini-reproductor sobre pestañas en móvil.
- **Motivo:** pedido explícito del usuario y patrón de la referencia móvil.
- **Consecuencia:** la cola se forma al pulsar play; la canción no se reanuda tras recargar (fuera de alcance).

## 2026-12-29 — D7: layout móvil adaptado
- **Decisión:** cabecera compacta + destacado + filas horizontales + mini-reproductor fijo + 3 pestañas (Inicio, Buscar, Tu biblioteca), adaptando la referencia móvil a SloopHub.
- **Motivo:** la imagen de móvil es de una app de video/audio; se conserva su estructura, no su contenido.
- **Consecuencia:** `/library` en móvil usa la misma cabecera compacta y filtros plegables.

## 2026-12-29 — D8: sin login social ni recuperación por email
- **Decisión:** registro/login local con username y contraseña; sesiones en cookie.
- **Motivo:** primera entrega sin infraestructura de email/OAuth.
- **Consecuencia:** la cuenta demo se documenta; en producción habría que añadir recuperación y verificación.

## 2026-12-29 — D9: licencia del proyecto sin definir
- **Decisión:** no añadir LICENSE propia del proyecto en esta entrega; sí las licencias de terceros.
- **Motivo:** el usuario no definió licencia para el código de SloopHub; no se asume una.
- **Consecuencia:** queda pendiente que el usuario elija licencia si publica el repositorio.

## 2026-12-29 — D11: migración a Next.js + Supabase Postgres + R2 (sin autenticación)
- **Decisión:** iniciar la migración al stack de producción del usuario: Next.js 16 App Router + React 19 + TypeScript + Tailwind CSS v4 + PostgreSQL (Supabase) + Cloudflare R2-ready + Vercel, manteniendo npm. En esta fase **no se implementa autenticación**: la web pública es de solo lectura.
- **Motivo:** el usuario aprobó la entrega Vite/Express y pidió arrancar la migración "lista para desplegar en Vercel" sin auth por ahora.
- **Consecuencia:** se eliminan Express/SQLite/auth propia; likes, listas personales, subida y "Tu biblioteca" personal quedan desactivados con mensajes claros; se muestran contadores de likes estáticos y listas públicas. Supabase Auth, RLS de escritura y subida a R2 pasan a la siguiente fase. La versión Vite/Express se conserva en la etiqueta `v0.1-vite` / rama `main`.

## 2026-12-29 — D12: PostgreSQL con fallback PGlite y R2 opcional
- **Decisión:** acceso a datos con `postgres` (postgres.js) cuando exista `DATABASE_URL` (Supabase/Vercel) y con `@electric-sql/pglite` persistente en `data/pglite` para desarrollo local y pruebas cuando no haya `DATABASE_URL`. R2 se integra como adaptador server-only con variables de entorno y fallback local; en esta fase no se usa para escrituras.
- **Motivo:** no hay credenciales de Supabase/R2 en esta máquina; PGlite permite validar SQL/RLS real (Postgres en WASM) y `next build`/`next start` sin servicios externos. El build de Vercel no debe requerir BD.
- **Consecuencia:** la conexión real a Supabase y R2 queda sin verificar hasta que el usuario configure las variables; el README documenta el proceso. Las páginas que consultan BD son dinámicas para que `next build` funcione sin `DATABASE_URL`.

## 2026-12-29 — D10: capturas oficiales de referencia en la raíz
- **Decisión:** `PrincipalPage.png`, `MovilPrincipal.png` y `CancionPage.png` (añadidas por el usuario en la raíz del proyecto) son la referencia visual oficial de esta entrega; se combinan con `.ai/design-spec.md`.
- **Motivo:** el usuario las agregó al proyecto y pidió que el desarrollo continúe centrado en las interfaces.
- **Consecuencia:** el frontend debe parecerse en estructura, jerarquía, paleta y densidad a esas capturas, adaptando el contenido de vídeo de la referencia móvil a canciones de SloopHub. No se mueven de la raíz ni se modifican.

## 2026-12-29 — D13: fase 3 — cuentas propias, subida web y descargas verificadas
- **Decisión:** iniciar la fase 3 a petición del usuario («incorporar canciones reales y comprobar sus descargas»), con el alcance elegido por el usuario: **formulario web con cuentas**. Implementar autenticación propia sobre PostgreSQL/PGlite (scrypt + sesiones con token hasheado en BD + cookie HttpOnly/SameSite=Lax), formulario `/upload` protegido, almacenamiento local (por defecto) o R2 (`@aws-sdk/client-s3`, carga diferida), y descarga por `/api/songs/<slug>/download` con comprobación SHA-256. El `techno01.sloopsong` real del usuario (sha256 `fd76…150f`) sustituye la copia recomprimida del seed.
- **Motivo:** el usuario quiere subir canciones reales ya y verificar que la descarga devuelve el archivo exacto. Sin credenciales de Supabase/R2 en esta máquina, una auth propia sobre el PostgreSQL del proyecto es la única opción verificable de extremo a extremo; funciona igual contra Supabase vía `DATABASE_URL` y no expone credenciales (tablas con RLS sin políticas, escrituras solo server-side).
- **Consecuencia:** la web deja de ser «solo lectura» en la cabecera (pasa a «Entrar» / `@usuario` + «Salir»); likes interactivos y listas personales siguen fuera de alcance. Supabase Auth, RLS de escritura con roles `anon`/`authenticated` y la subida firmada directa a R2 para cuerpos > 4,5 MB quedan documentados como pendientes. `db:reset` limpia también `data/uploads`. Los perfiles demo no tienen contraseña; los usuarios nuevos se registran desde la web.

## 2026-12-29 — D14: diagnóstico de lectura de Supabase antes de desplegar
- **Decisión:** con la aprobación del usuario, comparar las lecturas de la biblioteca con un plazo fijo y sin Next.js. Ninguna escritura remota, resembra ni cambio de configuración.
- **Motivo:** el esquema y los datos se verificaron, pero varias peticiones HTTP agotaron su tiempo de espera; autenticar o subir por esa instancia todavía no está validado.

## 2026-12-29 — D15: Session pooler 5432 en lugar de transaction pooler 6543
- **Decisión:** usar el Session pooler de Supabase (puerto 5432) en `DATABASE_URL` para local y Vercel.
- **Motivo:** `postgres.js` hace pipelining de consultas y el pooler compartido de transacciones (6543) no lo soporta: las lecturas concurrentes (`Promise.all` en `/library`, etc.) se cuelgan hasta el timeout de 300 s. Reproducido en local (6543 paralelo → timeout 12 s; 6543 serie OK; 5432 paralelo OK 4,5 s) y confirmado en Vercel (63 timeouts de 300 s con 6543; con 5432 `/library` 200 en 0,74 s y 0 errores en el deployment nuevo).
- **Consecuencia:** README y `.env.example` recomiendan 5432. Si en el futuro se quiere transaction pooling (serverless a gran escala), habrá que cambiar de driver o evitar el pipelining de `postgres.js`; queda documentado.

## 2026-12-29 — D16: producción en Vercel con Session pooler y R2
- **Decisión:** producción en Vercel (`sloop-hub`, plan Hobby, Node 26.x, Fluid, región `iad1`, timeout 300 s) con `DATABASE_URL` apuntando al Session pooler de Supabase (puerto 5432), las 5 variables `R2_*` y `NEXT_PUBLIC_SITE_URL` en Production, y deploy automático al hacer push a `master` (integración Git; deploy key SSH con write access para `SloopHub`, clave local `~/.ssh/sloophub_ed25519`).
- **Motivo:** fase 3 implementada y verificada de extremo a extremo; el transaction pooler (6543) cuelga las lecturas concurrentes de `postgres.js` por pipelining (D15) y el almacenamiento local de la función es efímero.
- **Consecuencia:** pendientes fuera de alcance: likes interactivos, listas personales/«Tu biblioteca» personal, editar/eliminar canciones, Supabase Auth y RLS de escritura, recuperación/verificación por email, subida firmada directa a R2 para >4,5 MB, CSP estricta y paginación de `/library`. No definir `COOKIE_SECURE=false` en producción (en HTTPS la cookie es `Secure` por defecto). Cualquier cambio de variables de entorno en Vercel requiere redeploy. Sin valores de variables ni secretos en la documentación.

## 2026-12-29 — D17: Transaction pooler 6543 con max_pipeline 1 (sustituye a D15 en producción)
- **Decisión:** usar el **Transaction pooler** de Supabase (puerto 6543) en local y Vercel, con `max_pipeline: 1` en `lib/db.ts`. El Session pooler (5432) queda descartado para serverless.
- **Motivo:** el Session pooler limita a `pool_size: 15` conexiones de servidor; las instancias de Vercel las agotaron y el registro devolvió `500 INTERNAL_ERROR` con `PostgresError XX000: (EMAXCONNSESSION) max clients reached in session mode - max clients are limited to pool_size: 15`. El Transaction pooler admite hasta 200 clientes en plan Free (pool de 15 conexiones de servidor compartidas); `max_pipeline: 1` evita el pipelining de `postgres.js` que colgaba las consultas concurrentes (default y `max_pipeline: 5` → timeout 10 s en prueba local; `max_pipeline: 1` → lecturas en paralelo, transacciones y rollback OK). `max_pipeline: 0` rompe `sql.begin()` (bug conocido).
- **Consecuencia:** README y `.env.example` recomiendan 6543 + `max_pipeline: 1`. En producción `/library` 200 en ~2,3 s, 5 peticiones concurrentes 200 (1,0–2,4 s), registro 201, subida 201 y descarga con sha256 exacto tras el cambio. `lib/http.ts` registra solo el código seguro de errores inesperados (p. ej. `EMAXCONNSESSION`) en logs del servidor.

## 2026-12-29 — D18: eliminar el catálogo semilla; solo queda la subida del usuario
- **Decisión:** a petición del usuario («elimina todas las canciones que creaste, solo deja la que subí (chantilly)»), borrar de Supabase producción (y de PGlite local) las 12 canciones semilla, los 8 perfiles demo, sus 3 listas y sus 53 likes; conservar únicamente el perfil `chanti` («chantilly»), su credencial, su sesión y la canción `techno01-2` (sha256 `fd76…150f`, portada SVG en R2).
- **Motivo:** el usuario quiere que la biblioteca contenga solo su canción; el resto del catálogo era contenido demo generado en la fase 2.
- **Consecuencia:** no borrar `public/seeds`, `public/audio`, `public/covers` ni `lib/seed.ts` (los tests y `db:seed` dependen de ellos); **no ejecutar `npm run db:seed`**, porque trunca las tablas y borraría la canción del usuario. Respaldo previo del catálogo eliminado en `/tmp/opencode/sloophub-backup-2026-12-29T20-40-02-492Z.json`.

## 2026-12-29 — D19: portadas subidas → WebP 600×600 máx. (mín. 200×200) automático
- **Decisión:** a petición del usuario, convertir en servidor toda portada subida a WebP (calidad 72, sin metadatos, orientación EXIF aplicada) con `sharp`, redimensionando a un máximo de 600×600 px (centro-crop, sin ampliar) y exigiendo un mínimo de 200×200 px; rechazar > 24 MP y decodificaciones fallidas con 400 `INVALID_COVER`. Se declara `sharp@^0.35.6` dependencia directa (ya venía con `next@16.5.3`) y se añade a `serverExternalPackages`.
- **Motivo:** reducir al máximo el peso de las imágenes subidas; la resolución se adapta automáticamente, por lo que no hace falta que el usuario elija una («si no podemos adaptar la resolución, obligatoria una resolución»). 600×600 coincide con la portada SVG generada y cubre con holgura la visualización máxima con DPR 2.
- **Consecuencia:** `covers/<uuid>.webp` y `cover_url` `.webp` para toda portada subida; la portada SVG generada cuando no se sube imagen no cambia; sin migración de datos (la única canción en producción tiene portada SVG). Audio y `.sloopsong` no se tocan.

## 2026-12-29 — D20: protecciones de cupo y abuso con Cloudflare + límites propios
- **Decisión:** a petición del usuario («implementa medidas de seguridad con Cloudflare»), añadir: rate limit compartido en Postgres para login/registro/subida; cuotas de canciones y bytes por usuario y globales (tope 8 GB, margen sobre los 10 GB gratis de R2); caché de datos públicos con `unstable_cache` (60 s, tag `catalog`); Turnstile de Cloudflare opcional por variables de entorno; `CacheControl` inmutable en los objetos que se suben a R2; y documentación de los pasos manuales de Cloudflare (budget alerts, widget Turnstile, WAF opcional).
- **Motivo:** los rate limits en memoria no se comparten entre instancias y se reinician; no había cuotas de almacenamiento ni de canciones; las páginas públicas golpeaban Supabase en cada visita; y Cloudflare R2 no tiene spending cap duro (solo alertas por email), así que el único tope real contra cargos es la cuota en la app.
- **Consecuencia:** las variables nuevas (`TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `QUOTA_*`) son opcionales: sin claves de Turnstile el flujo actual no cambia. Activar Turnstile en producción exige crear el widget en Cloudflare y definir las variables en Vercel (redeploy por `NEXT_PUBLIC_*`). El widget de Turnstile y los budget alerts no se pueden configurar desde esta máquina (no hay API token de Cloudflare); quedan documentados en README como acciones del usuario. No se hace commit, push ni despliegue en esta fase.

## 2026-12-29 — D21: integración del motor SLOOP 2.8.5 vía WASM oficial; SloopHub pasa a GPL-3.0-only
- **Decisión:** incorporar el motor musical oficial de SLOOP/Felucca (`isod89/sloop-fm1`, commit `bac9c05ea7627449405aa10e48da21d75b6c8c56`, versión 2.8.5) como `public/sloop/sloop-preview.wasm` + `public/sloop/preview-worklet.js` verbatim, y distribuir SloopHub como obra combinada bajo **GPL-3.0-only** con `LICENSE`, `public/sloop/NOTICE.txt`, `THIRD_PARTY.md`, README y `/help` actualizados y oferta de código fuente (repo de SloopHub + repo oficial en el commit fijado). El decodificador FUN6, el adaptador de navegador, la orquestación de secciones, el render WAV y toda la UI son código propio de SloopHub.
- **Motivo:** el motor oficial solo existe como firmware C compilado a WASM (GPL-3.0-only); el editor web no decodifica FUN6 ni puede reproducir un `.sloopsong` sin hardware. Es la única vía legal y fiel de reutilizarlo; el usuario pidió reutilizar el motor oficial respetando licencias y atribuciones.
- **Consecuencia:** el proyecto deja de ser «sin código GPL-3.0». Si el usuario no acepta GPL-3.0-only para SloopHub, retirar `public/sloop/*` y `lib/sloop/*` y el componente nativo revierte la integración sin tocar el resto. No se copia la interfaz del editor. No hay cambios de esquema en la base de datos: la ficha obtiene el `.sloopsong` original por `GET /api/songs/[slug]/source` y lo decodifica en el navegador. Los recursos que no viajan en `.sloopsong` (samples USR1–4, banco FM6 de usuario, kits SYN) se detectan y se informan; no se simulan.

## 2026-12-30 — D22: eliminar la subida de audio de vista previa
- **Decisión:** a petición del usuario, quitar completamente la opción de subir audio de vista previa en `/upload` y en `POST /api/songs` / `lib/upload.ts`. Solo se permite `.sloopsong` (obligatorio) y portada opcional (JPEG/PNG/WebP). El campo `audio` en el multipart se rechaza con 400 `INVALID_FORM` y `MAX_REQUEST_BYTES` baja a 10 MB.
- **Motivo:** el motor nativo SLOOP ya reproduce el `.sloopsong` en la ficha; el audio crudo era el único objeto subido sin sanitizar (canal de cargas ocultas, Ronda 24/26 de `.ai/review.md`). Menos superficie de ataque y menos cuota de almacenamiento.
- **Consecuencia:** `songs.audio_url` queda `NULL` para toda subida nueva; `storageBytes` = `.sloopsong` + portada. Se conserva en **solo lectura** el audio heredado de las semillas/demo (`public/audio`, `lib/seed.ts`, `SongPlayer`/`PlayerContext`, filtro `preview`, claves `audio/` en `/api/media` y storage); no se borran archivos ni columnas ni se ejecuta migración. Documentación y textos de ayuda actualizados.

## 2026-12-30 — D23: toda la reproducción usa el motor nativo SLOOP desde `.sloopsong`
- **Decisión:** a petición del usuario («todo lo que sea reproducción sea usando el motor nativo a partir de los archivos .sloopsong»), sustituir el reproductor HTMLAudio/MP3 por un proveedor global único basado en `SloopEngine` + `fetchSloopSong`. Tarjetas, filas, hero, barra global y ficha comparten el mismo motor y canción actual; se eliminan `SongPlayer`, `audioUrl`/`hasAudio`, filtro «con vista previa», MP3 demo de `public/audio`, manifiesto/seed con audio y soporte de claves `audio/` en storage y `/api/media`.
- **Motivo:** el motor nativo ya reproduce fielmente el `.sloopsong`; los MP3 eran vistas previas aproximadas y el único resto de audio heredado tras D22.
- **Consecuencia:** un solo motor evita solapamientos; abrir la ficha de otra canción cambia la actual; el slider de búsqueda (seek) desaparece porque el motor nativo no lo soporta. La columna `songs.audio_url` permanece en el esquema sin uso (sin migración destructiva). Sin cambios en parser, WASM ni worklet.

## 2026-12-30 — D24: eliminar la columna `songs.audio_url` y no cortar la reproducción al abrir otra ficha
- **Decisión:** (A) eliminar `public.songs.audio_url` y su índice `idx_songs_audio` con la migración `0004_drop_audio_url.sql` (guarda que aborta si hay valores no nulos), quitando sus últimas referencias en `lib/upload.ts`, tests y README. (B) abrir la ficha de otra canción ya no detiene la reproducción: `SloopPlayer` carga en local el `.sloopsong` de la página para mostrarla, y solo cambia la canción del motor global (y empieza a sonar) cuando el usuario pulsa Play en esa ficha.
- **Motivo:** (A) la columna quedó sin uso tras D22/D23 y, aunque ya no se expone en la app, seguía siendo legible por roles `anon`/`authenticated` vía PostgREST (política SELECT pública de `songs`); eliminarla cierra el residuo y limpia el esquema. Comprobado en producción: 1 canción con `audio_url IS NULL` y 0 objetos `audio/` en R2. (B) petición del usuario: un solo motor no debe interrumpir la reproducción al explorar otra ficha.
- **Consecuencia:** esquema final sin `audio_url`; `0001_init.sql` se conserva como historial. `PlayerContext` pierde `openSong`; `playSong` acepta selección inicial. En la ficha no activa los chips de selección son locales (visualización/export) y MUTE/SOLO/STOP quedan deshabilitados hasta reproducir.

## 2026-12-30 — D25: orden de despliegue de la migración 0004 (incidente en producción)
- **Hecho:** al aplicar `0004_drop_audio_url` en Supabase producción antes de desplegar el código nuevo, el deployment vigente (commit `a4bba82`, que aún selecciona `s.audio_url`) devolvió 500 en `/`, `/library` y `/song/techno01-2`. Se restauró la columna `audio_url` y el índice `idx_songs_audio`; producción volvió a 200. Sin pérdida de datos (0 filas con audio).
- **Decisión:** no volver a eliminar `audio_url` en producción hasta que el código nuevo (que ya no la referencia) esté desplegado. Orden correcto: (1) aplicar `0003_abuse_limits.sql` si falta (`storage_bytes`, `rate_limits`; comprobado que `storage_bytes` NO existe en producción), (2) desplegar el árbol nuevo, (3) aplicar `0004_drop_audio_url.sql`. `0004` queda en el repo; en Supabase el historial tiene `0004_drop_audio_url` y `hotfix_restore_audio_url_for_deployed_app`, así que no fiarse del historial de Supabase para 0004: reaplicar el `.sql` idempotente al desplegar.

## 2026-12-30 — D26: despliegue en producción del árbol actual
- **Decisión:** aplicar `0003_abuse_limits` antes del push, publicar el commit `29dc301` en `master` (deploy automático Vercel `dpl_F4HwbN9TqRaHF3cYJQzhBmWbJvGZ`, READY) y aplicar después la eliminación definitiva de `songs.audio_url` (`drop_audio_url_final`).
- **Motivo:** petición del usuario («desplegamos entonces?»); completar el orden seguro tras el incidente D25.
- **Consecuencia:** producción sirve reproducción 100 % nativa sin MP3, sin subida de audio y sin columna `audio_url`; `storage_bytes` y `rate_limits` ya existen en Supabase. Queda pendiente probar una subida real en producción y recordar que `0003`/`0004` se aplicaron vía MCP (el historial de Supabase no refleja los archivos 0001–0004 literalmente; `npm run db:migrate` sigue siendo idempotente).

## 2026-12-30 — D25: `loading.tsx` en biblioteca/explorar, ISR on-demand en fichas y caché de datos 300 s
- **Decisión:** añadir esqueletos de carga (`loading.tsx`) en `/library`, `/explore`, `/library/lists` y `/library/lists/[id]` (sin `app/loading.tsx` raíz, para no provocar prefetch masivo de fichas). Subir la caché de datos públicos (`unstable_cache`) de 60 s a 300 s manteniendo `revalidateTag('catalog', { expire: 0 })` al subir. Separar columnas de resumen/detalle en `lib/queries.ts` (los listados ya no traen `sections`, `tracks`, `description`, `format_version` ni `pattern_length`) y paralelizar las consultas independientes de `listSongs`, `getExplore` y `getSongBySlug`. Las rutas de detalle `/song/[slug]`, `/u/[username]` y `/library/lists/[id]` pasan de `force-dynamic` a `revalidate = 300` + `generateStaticParams()` vacío (ISR on-demand, sin BD en build); `/`, `/explore`, `/library` y `/library/lists` siguen dinámicas.
- **Motivo:** al pulsar LIBRARY/EXPLORE había ~0,6–1 s de espera sin feedback visual (rutas dinámicas sin `loading.tsx`); además cada render/consulta gastaba invocaciones de Vercel y egreso de Supabase. Así la navegación muestra esqueleto al instante, se reducen lecturas y transferencia de columnas JSONB pesadas, y las fichas repetidas se sirven desde caché ISR.
- **Consecuencia:** datos modificados fuera de la app pueden tardar hasta 300 s en reflejarse (las subidas por la app invalidan el tag al momento). Las rutas ISR de detalle pueden cachear un 404 hasta 300 s si alguien visita un slug/username inexistente antes de que exista (impacto menor, se resuelve solo). `next build` sigue sin tocar BD (verificado sin `data/pglite`). No se ha desplegado ni hecho commit en este bloque.

## 2026-12-30 — D26: despliegue en producción de D25 (commit `dc0ca0d`)
- **Decisión:** publicar en `origin/master` el commit `dc0ca0d` (`perf: instant loading skeletons, ISR detail pages and lighter queries`) y verificar el deployment automático de Vercel.
- **Motivo:** autorización del usuario («desplegamos?») tras aprobar la auditoría de la Ronda 31.
- **Consecuencia:** producción sirve los esqueletos de carga y el ISR on-demand; sin migraciones ni cambios de variables. El push de este registro de docs genera un deployment nuevo con el mismo código.

## 2026-12-30 — D27: auditoría técnica y documentación de SLOOP FM1 2.8.5 (fuente de verdad)
- **Decisión:** crear `docs/sloop-fm1-audit.md` como fuente de verdad técnica y verificable para el desarrollo futuro de SloopHub, cubriendo: límites del firmware 2.8.5, estructura de canciones (loop/secciones A–D/orden/modo Song/duraciones), especificación del contenedor `.sloopsong` y FUN6, importación/exportación MIDI del editor oficial (algoritmos exactos `SMF`/`ROLL`), estándar MIDI recomendado para SloopHub (restricciones obligatorias vs recomendaciones), propuesta del futuro conversor MIDI→`.sloopsong` (15 pasos, reutilización, riesgos) y licencias (firmware, editor, WASM, dependencias, presets, samples, SaaS). Sin implementar el conversor ni modificar UI, reproductor, BD, arquitectura, dependencias ni firmware.
- **Fuente fijada:** clon oficial `isod89/sloop-fm1` tag `v2.8.5`, commit `bac9c05ea7627449405aa10e48da21d75b6c8c56` (clon local `/tmp/opencode/sloop-fm1`); SloopHub auditado en commit `050cd69`.
- **Evidencia:** inspección de código y docs oficiales; script temporal `/tmp/opencode/smf-audit.cjs` (extrae `SMF` y `ROLL` de `web/editor.html` y ejecuta pruebas Node de Type 0/1/2, SMPTE, FIFO, canales, `toSteps`, `fromSteps/fromDrums`, `write/read`); inspección de `techno01.sloopsong`; recuento directo de 153 presets de fábrica en firmware. `npm test` 95/95; `npm run typecheck` exit 0. No se dispone de hardware FM-1 físico ni se compiló firmware; no se verificaron releases por red.
- **Consecuencia:** documentación actualizada y plan/revisión registrados; no hay cambios de código de producción ni de datos. Hallazgos documentales abiertos (sin bloqueo): H1 `lib/sloop/tables.json` con 115 nombres de presets (mock) vs 153 del firmware 2.8.5; H4 `buildSongEntryState` no decodifica textura empaquetada en FUN6 y `detectExternalResources` no ve `G_TXSRC` de usuario; H5 `THIRD_PARTY.md` con menciones obsoletas a MP3/ffmpeg; H6 iconos Fukiai de SloopHub bajo HPL 1.0 (revisar compatibilidad con GPL-3.0-only/monetización). Quedan para futuros bloques si el usuario lo pide.

## 2026-12-30 — D28: exportación directa FM-1 → `/upload` queda en pendiente
- **Decisión:** registrar como pendiente (sin implementar) la función de exportar el `.sloopsong` directamente desde la FM-1 a la página de subida para enviarlo de una vez, sin descargar el archivo y volver a seleccionarlo. Queda anotada en `README.md` (§Pendiente), `/help` (§Qué llegará en la siguiente fase) y `.ai/plan.md`.
- **Motivo:** petición del usuario («nos falta la función de exportar desde el FM-1 el .sloopsong a la página para subirlo de una vez, que quede en pendiente»).
- **Consecuencia:** sin cambios de código de producción, API, BD ni dependencias. Cuando se aborde, la vía técnica es el protocolo de backup por USB del firmware 2.8.5 (`BK_LIST/GET`, objetos 0 y 2–5 + `order` del objeto 1) descrito en `docs/sloop-fm1-audit.md` §3.6, con comprobación de compatibilidad WebUSB/WebMIDI en navegadores; requiere hardware FM-1 físico para verificarlo.

## 2026-12-30 — D29: vídeo «SloopHub Intro» en bucle en el hero de la homepage
- **Decisión:** sustituir la portada estática del hero (solo `/`) por un `<video>` decorativo autoalojado en bucle, con la portada de la canción como capa de fallback. Asset final `public/hero/sloophub-intro.mp4` codificado desde el archivo aportado por el usuario `videohero.mp4` con `ffmpeg -i videohero.mp4 -c:v libx264 -profile:v high -pix_fmt yuv420p -crf 22 -preset slow -an -movflags +faststart public/hero/sloophub-intro.mp4`: H.264 High yuv420p, 1280×720, 24 fps, 192 frames, 8,000 s, sin audio, faststart, 2 363 285 bytes, SHA-256 `911b27eca36a0949218539b14d6fc8f629ee76965546f4cf724490d7f29ffacb`, SSIM 0,9908 frente al original.
- **Motivo:** petición del usuario («quiero que el video de la homepage sea este video en bucle: https://youtu.be/Z-14n1dynnc»), que aprobó autoalojar en `public/` en lugar de un iframe de YouTube. Se descargó primero de YouTube con `yt-dlp` (formato 136, 1,8 MB, sin audio) en un venv temporal `/tmp/opencode/ytvenv`; al aportar el usuario `videohero.mp4` (5,08 MB, 1280×720 3,9 Mbps + AAC) se sustituyó por una codificación sin audio de mayor fidelidad y menor peso que el original.
- **Consecuencia:** `components/Hero.tsx` renderiza `<video class="hero__video" muted loop playsInline autoPlay preload="auto" aria-hidden="true" tabIndex={-1} disablePictureInPicture>` sobre `<img class="hero__img">` y bajo `.hero__gradient`; un `useEffect` sincroniza `muted`/`play()`/`pause()` con `prefers-reduced-motion` (escucha `change`) y pausa al desmontar. `app/globals.css` añade `.hero__video` (mismo encuadre `object-fit: cover`, `pointer-events: none`) y la oculta con `display: none` en `@media (prefers-reduced-motion: reduce)` para mostrar la portada. `videohero.mp4` queda en la raíz sin usar y sin trackear. Sin dependencias nuevas, sin cambios de API/BD ni del resto de la homepage. No desplegado.

## 2026-12-30 — D30: hero de la homepage solo con el vídeo (sin overlay de canción)
- **Decisión:** a petición del usuario, quitar todo el overlay de la canción destacada del hero (badge de duración, género, «DESTACADO», título, creador/BPM, corazón/likes, botón play, barra de progreso y degradado). `components/Hero.tsx` pasa a no recibir props y renderiza solo `<section className="hero" aria-label="SloopHub Intro">` con el póster WebP estático (`public/hero/sloophub-intro-poster.webp`, frame del logo a 7,5 s, 1280×720, 33 670 bytes) como capa base/fallback y el `<video>` en bucle encima. `app/page.tsx` renderiza `<Hero />` siempre (sin `featured`) y `app/globals.css` elimina las reglas muertas del overlay.
- **Motivo:** instrucción del usuario en la sesión de preview («puedes quitarle todo esto 0:27ElectroDESTACADO Superstarman por chantilly · 140 BPM 0»).
- **Consecuencia:** el hero ya no depende de la BD ni muestra la canción destacada; las canciones siguen apareciendo en Tendencias/Novedades. El póster muestra el logotipo final cuando `prefers-reduced-motion: reduce` o antes de cargar el vídeo. Sin cambios de API/BD/dependencias. No desplegado.

## 2026-12-30 — D31: encuadre vertical del vídeo del hero (`object-position: center 74%`)
- **Decisión:** en `app/globals.css`, añadir `object-position: center 74%` a `.hero__img` (póster) y `.hero__video` para subir el contenido del vídeo dentro del hero y centrar el bloque logo+lema. El valor sale de medir el fotograma final (bloque logo+lema en filas 321–544 de 720, centro 60,1 % de la altura) y el recorte 16:7/`max-height:420` del hero (1304×422 CSS): con 50 % el centro quedaba 75 px por debajo del centro y el lema a 23 px del borde inferior; con 74 % queda a 0 px del centro y con 98 px de margen inferior.
- **Motivo:** petición del usuario («puedes subir un poquito más el video para que el logo se vea más centrado y no tan pegado abajo»).
- **Consecuencia:** cambio solo CSS (2 declaraciones). En móvil (hero 16:10) no hay recorte vertical, así que el valor no afecta; en 1024 px el bloque queda ~25 px por debajo del centro (mejor que los 55–75 px previos). Sin cambios de JSX, assets, API, BD ni dependencias. No desplegado.

## 2026-12-30 — D32: despliegue en producción del hero con vídeo en bucle (commits `df7a390` + `8c714cc`)
- **Decisión:** publicar en `master` el hero solo de vídeo (D29–D31) junto con la documentación pendiente (D27 `docs/sloop-fm1-audit.md`, D28 aviso de exportación directa FM-1 en README/help). Push por SSH (`sloophub_ed25519`) a `git@github.com:SantiagoCordobaG/SloopHub.git`: `050cd69..8c714cc`.
- **Resultado:** Vercel deployment `dpl_AoMwL3F4Dnf9rb99xsgw8T8vmh68` → **READY** en ~22 s, alias `sloop-hub.vercel.app`. Sin migraciones ni cambios de entorno.
- **Verificación en producción:** `/` 200 con `SloopHub Intro` (1 referencia a `sloophub-intro.mp4`, 1 al póster, 0 clases del overlay); CSS `object-position:center 74%`; mp4 → 200 `video/mp4` 2 363 285 bytes; póster → 200 `image/webp` 33 670 bytes; Playwright 1440×900: `paused=false, muted=true, loop=true, readyState=4`, `t` 2,06 → 3,26, `object-position: 50% 74%`, sin overlay ni overflow; `get_runtime_errors` (15 min) → sin errores.
- **Nota:** `videohero.mp4` (fuente del usuario), `.playwright-mcp/` y `:memory:/` se quedan fuera de git. El commit de este registro de docs genera un deployment nuevo con el mismo código.
