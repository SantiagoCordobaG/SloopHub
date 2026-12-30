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

## 2026-12-29 — D19: portadas subidas → WebP 600×600 máx. (mín. 200×200) automático
- **Decisión:** a petición del usuario, convertir en servidor toda portada subida a WebP (calidad 72, sin metadatos, orientación EXIF aplicada) con `sharp`, redimensionando a un máximo de 600×600 px (centro-crop, sin ampliar) y exigiendo un mínimo de 200×200 px; rechazar > 24 MP y decodificaciones fallidas con 400 `INVALID_COVER`. Se declara `sharp@^0.35.6` dependencia directa (ya venía con `next@16.5.3`) y se añade a `serverExternalPackages`.
- **Motivo:** reducir al máximo el peso de las imágenes subidas; la resolución se adapta automáticamente, por lo que no hace falta que el usuario elija una («si no podemos adaptar la resolución, obligatoria una resolución»). 600×600 coincide con la portada SVG generada y cubre con holgura la visualización máxima con DPR 2.
- **Consecuencia:** `covers/<uuid>.webp` y `cover_url` `.webp` para toda portada subida; la portada SVG generada cuando no se sube imagen no cambia; sin migración de datos (la única canción en producción tiene portada SVG). Audio y `.sloopsong` no se tocan.

## 2026-12-29 — D21: integración del motor SLOOP 2.8.5 vía WASM oficial; SloopHub pasa a GPL-3.0-only
- **Decisión:** incorporar el motor musical oficial de SLOOP/Felucca (`isod89/sloop-fm1`, commit `bac9c05ea7627449405aa10e48da21d75b6c8c56`, versión 2.8.5) como `public/sloop/sloop-preview.wasm` + `public/sloop/preview-worklet.js` verbatim, y distribuir SloopHub como obra combinada bajo **GPL-3.0-only** con `LICENSE`, `public/sloop/NOTICE.txt`, `THIRD_PARTY.md`, README y `/help` actualizados y oferta de código fuente (repo de SloopHub + repo oficial en el commit fijado). El decodificador FUN6, el adaptador de navegador, la orquestación de secciones, el render WAV y toda la UI son código propio de SloopHub.
- **Motivo:** el motor oficial solo existe como firmware C compilado a WASM (GPL-3.0-only); el editor web no decodifica FUN6 ni puede reproducir un `.sloopsong` sin hardware. Es la única vía legal y fiel de reutilizarlo; el usuario pidió reutilizar el motor oficial respetando licencias y atribuciones.
- **Consecuencia:** el proyecto deja de ser «sin código GPL-3.0». Si el usuario no acepta GPL-3.0-only para SloopHub, retirar `public/sloop/*` y `lib/sloop/*` y el componente nativo revierte la integración sin tocar el resto. No se copia la interfaz del editor. No hay cambios de esquema en la base de datos: la ficha obtiene el `.sloopsong` original por `GET /api/songs/[slug]/source` y lo decodifica en el navegador. Los recursos que no viajan en `.sloopsong` (samples USR1–4, banco FM6 de usuario, kits SYN) se detectan y se informan; no se simulan.
