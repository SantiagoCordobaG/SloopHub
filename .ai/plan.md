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

## Riesgos y mitigaciones

- **Fidelidad del audio:** el navegador no reproduce `.sloopsong`. Mitigación: campo opcional de audio; las semillas usan una síntesis aproximada del patrón, etiquetada como vista previa web; se documenta que no es el motor FM-1.
- **Formato `.sloopsong`:** solo FUN6 (SLOOP 2.6+). Mitigación: validación estricta y error 422 claro; el archivo aportado es FUN6.
- **Licencia Fukiai HPL 1.0:** permite uso comunitario no comercial; no autoriza comercialización restringida. Mitigación: incluir LICENSE/NOTICE, documentar en THIRD_PARTY.md y avisar al usuario si el sitio se monetiza.
- **Compilación de `better-sqlite3`:** requiere binario nativo para Node 22. Mitigación: fijar versión compatible (`13.x`); si falla la instalación, usar `node:sqlite` como plan B documentado.
- **Alcance grande para una entrega:** se divide en bloques (backend → frontend → pulido) con criterios ejecutables y auditoría en cada bloque.
- **Sesiones en desarrollo sin HTTPS:** `Secure=false` por defecto; en producción exigir HTTPS + `COOKIE_SECURE=true`.
- **Derechos de las canciones:** la comunidad puede subir material de terceros; fuera de alcance la moderación. Mitigación: dejar claro en `/help` que se sube con permiso y añadir reporte en una entrega futura (no incluido).
