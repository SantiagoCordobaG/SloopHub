# SloopHub

Biblioteca web local para la comunidad del **M-VAVE FM-1**: publicar, descubrir, escuchar y guardar canciones en formato `.sloopsong`, con cuentas, likes, listas personales y perfil de creador.

> **Primera entrega completa:** biblioteca, ficha de canción, home, explorar, subida `.sloopsong`, cuentas, likes, listas, perfil y reproductor persistente (escritorio y móvil). Interfaz en React 19 + Vite con la identidad visual de las capturas `PrincipalPage.png`, `MovilPrincipal.png` y `CancionPage.png`.

## Requisitos

- **Node 22** (probado con 22.23.4) y npm 10+
- Solo para regenerar assets demo: **Python 3** con `Pillow` y `numpy`, y **ffmpeg** con `libmp3lame`

## Instalación y arranque

```bash
npm install
npm run db:reset        # crea data/sloophub.db y siembra los datos demo
npm run dev             # servidor (tsx watch) + Vite en http://localhost:5173
# o en modo producción:
npm run build
npm start               # http://localhost:3001 (API + dist/client)
```

Los assets demo (`public/seeds/`, `public/covers/`, `public/audio/` y `public/seed-manifest.json`) ya están generados en el repo. Para regenerarlos de forma reproducible:

```bash
python3 scripts/build_seed_assets.py
npm run db:reset
```

## Scripts

| Script | Qué hace |
| --- | --- |
| `npm run dev` | Arranca servidor (`tsx watch server/index.ts`) y cliente (Vite) con proxy `/api` → 3001 |
| `npm run dev:server` | Solo el servidor en modo desarrollo |
| `npm run dev:client` | Solo Vite (puerto 5173) |
| `npm run build` | Compila cliente a `dist/client` y servidor a `dist/server` |
| `npm run build:client` | Solo Vite build |
| `npm run build:server` | Solo `tsc -p tsconfig.server.json` |
| `npm start` | Sirve API y estáticos desde `dist/` (`node dist/server/index.js`) |
| `npm test` | Tests de integración y del parser (Node test runner + tsx + supertest, BD temporal) |
| `npm run typecheck` | `tsc --noEmit` para cliente y servidor |
| `npm run db:reset` | Recrea la BD y siembra los datos demo (`tsx server/seed.ts --reset`) |

## Configuración (variables de entorno)

Copia `.env.example` a `.env` si quieres cambiar valores (el proyecto no carga `.env` automáticamente: expórtalas en tu shell o usa el prefijo en el comando).

| Variable | Defecto | Descripción |
| --- | --- | --- |
| `PORT` | `3001` | Puerto HTTP del servidor |
| `DATA_DIR` | `./data` | Directorio de `sloophub.db`, `uploads/` y WAL |
| `APP_ORIGIN` | (vacío) | Si se define, se rechazan mutaciones con cabecera `Origin` distinta (403) |
| `COOKIE_SECURE` | `false` | Marca la cookie de sesión como `Secure` (activar con HTTPS) |

## Interfaz

| Ruta | Qué ofrece |
| --- | --- |
| `/` | Inicio: destacado, tendencias, recién subidas, géneros y creadores |
| `/library` | Biblioteca: búsqueda, filtros (género, BPM, firmware, con vista previa), orden, grid/lista; sidebar en escritorio y bottom sheet de filtros en móvil |
| `/song/:id` | Ficha: portada, creador y likes totales recibidos bajo la portada, reproductor, secciones A–D, pistas con sus pasos, INFO, descarga, me gusta, añadir a lista, eliminar (dueño) y relacionadas |
| `/library/lists` | Tu biblioteca: mis listas, canciones que me gustan y mis canciones publicadas |
| `/library/lists/:id` | Detalle de lista: canciones, editar nombre/descripción/visibilidad y eliminar (dueño) |
| `/upload` | Publicar `.sloopsong` con título, género, descripción, etiquetas, portada y audio de vista previa opcionales |
| `/explore` | Explorar: tendencias, novedades, géneros y creadores |
| `/u/:username` | Perfil de creador: avatar, bio, likes totales, canciones y listas públicas |
| `/help` | Guía de uso, créditos y aviso de datos demo |

- **Reproductor persistente:** un único `<audio>` global; barra inferior de 76 px en escritorio y mini-reproductor de 66 px sobre las 3 pestañas en móvil (`Inicio`, `Buscar`, `Tu biblioteca`). Sigue sonando al navegar entre rutas; `Espacio` alterna play/pausa; volumen y silencio se recuerdan en `localStorage`.
- **Móvil:** diseño propio a partir de `MovilPrincipal.png` (cabecera compacta, destacado, filas horizontales con scroll, mini-reproductor y pestañas inferiores). Sin scroll horizontal de 360 a 1440 px.
- **Tema:** fondo casi negro, acento verde neón, **Terminus** y **Terminus Bold** locales, iconos **Fukiai** con `mask-image` y corazón propio (Fukiai no incluye corazón).
- **Capturas de verificación:** `.ai/screenshots/` (escritorio 1440×900 y móvil 390×844) y registro de auditoría en `.ai/review.md`.

## Cuenta demo

- Usuario: **`santi_c`** · contraseña: **`sloophub-demo`**
- Los otros 7 creadores ficticios (`luna_wires`, `kilo_byte`, `mara_fm`, `oscar_sine`, `nina_pulse`, `teo_drift`, `julia_mod`) usan la misma contraseña demo.

### Datos demo

- **12 canciones**: `Techno01` (archivo real `techno01.sloopsong` aportado por el usuario, BPM 132, pistas ANALOG/GRAIN/SAMPLE/DRUMS, secciones A–D) + 11 canciones ficticias con géneros variados (Techno, Trance, Synthwave, Lo-Fi, House, Ambient, Progressive, Electro), BPM 80–140 y firmwares SLOOP 2.6–2.8.5.
- **8 usuarios**, **53 likes** y las listas de `santi_c`: **Techno** (pública), **Quiero hacerlas** (privada) y **Para cover** (pública).
- **Portadas** `600×600` WebP generadas con PIL + Terminus Bold (`public/covers/`).
- **Vistas previas MP3** (mono, 96 kbps, 16 compases, máx. 60 s) sintetizadas con numpy/ffmpeg a partir de los patrones reales del `.sloopsong` (`public/audio/`).

> **Aviso:** los usuarios, títulos, descripciones y likes demo son **ficticios**. Las vistas previas de audio son una **aproximación web del patrón** (síntesis simplificada), **no** el motor FM-1 ni el sonido real del hardware; sirven para poder escuchar algo en el navegador, que no reproduce `.sloopsong` directamente.

## API resumida

Todas las respuestas de error son JSON `{ "error": string, "code": string }`. La sesión viaja en la cookie `sloophub_session` (HttpOnly, SameSite=Lax, 30 días, `Secure` según `COOKIE_SECURE`).

### Auth
| Método y ruta | Descripción |
| --- | --- |
| `POST /api/auth/register` | `{username, displayName, password}` — username `[a-z0-9_]{3,24}`, password ≥ 8. 201 `{user}` |
| `POST /api/auth/login` | `{username, password}` → `{user}` + cookie. Rate limit: 20 intentos/10 min/IP |
| `POST /api/auth/logout` | Invalida la sesión y borra la cookie → `{ok:true}` |
| `GET /api/auth/me` | Usuario de la sesión o 401 |
| `GET /api/me/likes` | Auth. Canciones que le gustan al usuario → `{items}`, orden `likes.created_at DESC, likes.rowid DESC` |

### Canciones
| Método y ruta | Descripción |
| --- | --- |
| `GET /api/songs` | Filtros: `q`, `genre`, `bpmMin`, `bpmMax`, `firmware`, `sort=popular\|newest`, `limit` (1–50, def. 24), `offset`. Devuelve `{items, total, genres, firmwares}` |
| `GET /api/songs/:id` | `{song, related}` — incluye descripción, secciones, pistas con matriz de pasos (intensidad 0–3), `patternLength`, `formatVersion`, `isOwner`, `downloadUrl`, `audioUrl` |
| `POST /api/songs` | Auth. Multipart: `file` (.sloopsong ≤ 6 MB, obligatorio), `title` (2–80), `genre` (lista), `description` (≤ 500), `tags` (JSON o comas, máx. 6 × 24), `cover` (JPEG/PNG/WebP ≤ 3 MB, nunca SVG), `audio` (MP3/OGG/WAV/M4A ≤ 15 MB). 201 `{song}` |
| `DELETE /api/songs/:id` | Solo dueño (403 si no) → `{ok:true}`; borra fila y archivos subidos |
| `GET /api/songs/:id/audio` | Streaming con `Range` (200/206/416); 404 si no hay audio |
| `GET /api/songs/:id/download` | `Content-Disposition: attachment; filename="<slug>.sloopsong"` |
| `GET /api/songs/:id/cover` | Portada subida o SVG determinista por género/título (cacheable) |
| `POST /api/songs/:id/like` · `DELETE /api/songs/:id/like` | Auth. Idempotentes → `{liked, likes}` |

### Listas y usuarios
| Método y ruta | Descripción |
| --- | --- |
| `GET /api/lists` | Auth. Mis listas con `songCount` y `covers` (hasta 4) → `{lists}`. Con `?songId=<id>` (entero) cada lista añade `containsSong: boolean`; sin `songId` el campo se omite |
| `POST /api/lists` | Auth. `{name (1–40), description?, isPublic?}` (privada por defecto) → 201 `{list}` |
| `GET /api/lists/:id` | Pública o dueño; privada ajena → 404. `{list, songs}` |
| `PATCH /api/lists/:id` · `DELETE /api/lists/:id` | Solo dueño (`{name?, description?, isPublic?}` / `{ok:true}`) |
| `POST /api/lists/:id/songs` | Solo dueño. `{songId}` idempotente → `{ok, added, songCount}` |
| `DELETE /api/lists/:id/songs/:songId` | Solo dueño → `{ok, removed, songCount}` |
| `GET /api/users/:username` | `{user, songs, lists}` con `totalLikes` del creador y `songCount`; listas públicas (o todas si es el propio usuario) |
| `GET /api/explore` | `{trending, newest, genres:[{name,count}], creators:[...]}` |
| `GET /api/health` | `{ok:true, songs, users}` |

## Formato `.sloopsong` y parser

El parser (`server/sloopsong.ts`) es propio y no contiene código del firmware:

- Valida el contenedor JSON: `format === "sloop-song"`, `version >= 1`, `objects` con ids permitidos `0` y `2–5`, base64 estricto, `len`, `crc` CRC32 y `order` de 36 bytes si existe.
- Exige que el objeto 0 sea un proyecto **FUN6** (SLOOP 2.6+): magic `0x46554E36`, `size`, FNV-1a de 32 bits en los últimos 4 bytes, BPM 40–240. Proyectos de formatos anteriores → error tipado **422**.
- Extrae BPM, tonalidad (root + escala del primer track), pistas (motor/nombre/color/longitud), matriz de pasos (intensidad 0–3), `patternLength`, secciones A–D con compases (`order`) y duración estimada.

## Arquitectura

```
server/          Express 5 + better-sqlite3
  config.ts      configuración por entorno y rutas del repo
  db.ts          esquema SQLite idempotente (WAL, FK)
  sloopsong.ts   parser/validador .sloopsong (propio)
  auth.ts        scrypt, sesiones (SHA-256), cookies, rate limit
  songs.ts       consultas/serialización de canciones y portada SVG
  app.ts         createApp(): rutas, middleware de seguridad, archivos, errores
  index.ts       arranque HTTP
  seed.ts        siembra desde public/seed-manifest.json (--reset)
  tests/         tests con node:test + supertest
src/             React 19 + TypeScript + Vite: páginas, componentes, contextos (auth, player, toasts), estilos
public/          assets: fukiai/, fonts/terminus/, sample/, seeds/, covers/, audio/
scripts/         build_seed_assets.py (generador reproducible de assets demo)
data/            BD y uploads en ejecución (ignorado por git)
dist/            build de cliente y servidor (ignorado por git)
```

- **Rutas de archivos en BD:** las semillas guardan rutas relativas a `public/` (`public/seeds/...`, `public/covers/...`, `public/audio/...`); las subidas de usuarios, relativas a `DATA_DIR` (`uploads/<uuid>.<ext>`). El servidor resuelve ambas sin copiar las semillas a `data/uploads`.
- **Subidas:** nombre UUID y extensión derivada del contenido detectado (magic bytes); nunca el nombre original. Si falla la transacción se limpian los archivos escritos. Al borrar una canción solo se eliminan los archivos bajo `uploads/` (los assets demo de `public/` son compartidos).
- **Seguridad:** contraseñas con `scrypt` + salt y `timingSafeEqual`; token de sesión aleatorio de 32 bytes guardado como SHA-256; SQL con sentencias preparadas; validación Zod; límites de tamaño; `POST /api/songs` exige sesión antes de que `multer` lea el multipart; comprobación de `Origin` si `APP_ORIGIN` está definido; cabeceras `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` y CSP (`style-src 'self' 'unsafe-inline'` para los estilos inline de React; `script-src 'self'`, `object-src 'none'`). Nunca se devuelve `password_hash`.
- **Frontend:** `BrowserRouter`; contextos `AuthContext`, `PlayerContext` (un solo `<audio>`), `ToastContext`; `useLike` con actualización optimista, reversión y sincronización entre tarjetas/ficha mediante evento `sloophub:like`; `Modal` con foco atrapado, Escape, backdrop y retorno de foco; CSS con tokens, breakpoints 1120/900/720 px y `prefers-reduced-motion`.

## Tests

```bash
npm test          # 16 tests: parser (6) + API (10)
npm run typecheck
npm run build
```

Los tests usan un `DATA_DIR` temporal único por ejecución y no tocan `data/`.

La verificación de interfaz se hizo con Playwright contra el build real (escritorio 1440×900 y móvil 390×844, más 360/768/1024 para overflow): 138 comprobaciones, 0 errores JS/CSP. El detalle y las capturas están en `.ai/review.md` y `.ai/screenshots/`.

## Límites conocidos

- Sin recuperación de contraseña, verificación por email, OAuth ni moderación (fuera de alcance de la primera entrega).
- Solo se admite proyecto FUN6 (SLOOP 2.6+); formatos anteriores se rechazan con 422.
- Las vistas previas MP3 de las semillas son aproximaciones web del patrón, no el motor FM-1. Las subidas de usuarios sin audio no tienen reproducción y la ficha lo indica con el play deshabilitado.
- El reproductor mantiene la cola al navegar entre rutas, pero no la canción tras recargar la página (fuera de alcance).
- SQLite y archivos en disco local; sin despliegue, CDN ni backups automáticos. En producción: HTTPS + `COOKIE_SECURE=true`, `DATA_DIR` persistente, `APP_ORIGIN` definido y copias de seguridad.
- Rate limit de auth en memoria por IP: suficiente para una instancia; detrás de proxy habría que configurar `trust proxy` y un almacén compartido.
- Los filtros de género/BPM/firmware se aplican en servidor; "Con vista previa" se filtra en cliente sobre la página cargada. El contador de la vista con ese filtro refleja solo las canciones visibles cargadas.
- La ficha en escritorio (`≥1200 px`) incluye el sidebar lateral de `CancionPage.png` con BROWSE, filtros que navegan a la biblioteca y contador real; por debajo de 1200 px el sidebar se oculta y la ficha mantiene 3 columnas (2 + panel INFO debajo entre 1120 y 1279 px).

## Terceros y licencias

Ver [`THIRD_PARTY.md`](THIRD_PARTY.md): iconos **Fukiai** (HPL 1.0), tipografía **Terminus** (OFL 1.1) y referencia al formato `.sloopsong` de SLOOP (sin código GPL copiado).
