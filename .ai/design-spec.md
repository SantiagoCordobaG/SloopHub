# SloopHub — especificación de diseño para el frontend

> Guía operativa para el bloque 2 y para la auditoría visual. No sustituye a `.ai/plan.md`.

## 1. Tokens

```css
--bg: #050706;
--surface: #0a0e0b;
--surface-2: #101612;
--surface-3: #161e18;
--line: #263029;
--line-strong: #3b493f;
--fg: #f2f6f0;
--fg-muted: #9ba79e;
--fg-dim: #6c786f;
--accent: #2bff88;
--accent-strong: #00e676;
--accent-ink: #03140a;
--blue: #3d9bff;
--green: #2bff88;
--yellow: #ffd23f;
--orange: #ff7a2f;
--pink: #ff4fb8;
--red: #ff5d5d;
--info-bg: #07140d;
--radius: 2px;
--header-h: 76px;
--player-h: 76px;
--sidebar-w: 236px;
--mobile-tabs-h: 64px;
--mobile-player-h: 66px;
--font: "Terminus", ui-monospace, "DejaVu Sans Mono", monospace;
--font-bold: "Terminus", ui-monospace, "DejaVu Sans Mono", monospace;
```

- Fondo general `--bg`. Tarjetas y paneles `--surface` con borde 1px `--line`. Nunca sombras difusas grandes ni radios redondos.
- Acento verde solo para: acción primaria, filtro/ítem activo, foco, badges de formato, títulos de sección y estados "sonando". El resto es blanco/verdoso apagado.
- Colores de pistas: track 1 azul, track 2 verde, track 3 amarillo, track 4 naranja. Se usan en los pasos y en los bordes de sección.
- Texto principal ≥ 14 px; títulos de página 32–40 px; títulos de tarjeta 15–16 px; metadatos 13–14 px. Terminus es monoespaciada: mantener medidas legibles y line-height 1.35–1.5.
- `@font-face`: `Terminus` (400, `Terminus.ttf`) y `Terminus` (700, `Terminus-Bold.ttf`), `font-display: swap`. No cargar fuentes remotas.

## 2. Iconos

- Componente `<Icon name="play_fill" />` que pinta un `<span aria-hidden>` con `mask-image: url(/fukiai/icons/<name>.svg)` y `background-color: currentColor`. Tamaños 16/20/24 px.
- Iconos Fukiai disponibles en `public/fukiai/icons/`. No hay corazón: usar `<HeartIcon />` propio (SVG inline, viewBox 0 0 24 24, stroke 2, relleno al estar liked).
- Botones icono siempre con `aria-label` y título visible o tooltip; en móvil objetivos ≥ 44×44 px.

## 3. Marca y cabecera

- Logo: marca de 4 barras verticales tipo ecualizador (verde/amarillo/naranja) + wordmark `Sloop` blanco + `Hub` verde; subtítulo `SLOOP FM1 COMMUNITY LIBRARY` en 11 px, tracking amplio, gris.
- Cabecera escritorio (76 px, borde inferior): logo a la izquierda; nav central con botones `LIBRARY`, `EXPLORE`, `UPLOAD`, `HELP` (borde 1px, sin fondo; activo con fondo `--accent` y texto negro). A la derecha: si hay sesión, chip con avatar pixel + username + caret (dropdown: Perfil, Tu biblioteca, Cerrar sesión); si no, botón `ENTRAR` en acento y enlace `Crear cuenta`.
- Avatar: pixel art determinista generado desde `avatarSeed`/username (cuadrado 5×5 con paleta derivada y borde); puede ser un SVG/Canvas en React. Sin fotos externas.
- En móvil: solo logo compacto (marca + wordmark) a la izquierda y avatar/botón `ENTRAR` a la derecha. El resto vive en las pestañas inferiores.

## 4. Escritorio — `/library`

- Sidebar fijo de 236 px bajo la cabecera, borde derecho, scroll propio si hace falta.
  - Bloque `BROWSE` (título verde 13 px): All Songs, Trending, New Releases, listas del usuario si hay sesión.
  - Bloque `FILTERS`: Genre (select), BPM (dos inputs numéricos 40–240), Firmware (select), checkbox "Con vista previa", botón "Limpiar filtros".
  - Pie: icono de barras + `N canciones` (dato real).
- Contenido: padding 24–28 px. Breadcrumb `LIBRARY / ALL SONGS` en verde mayúsculas 13 px. Toolbar en una fila: buscador grande con icono lupa y placeholder "Buscar canciones, artistas o géneros…"; chip `.sloopsong` (al pulsar limpia filtros); select `Ordenar: Populares / Recientes`; toggle grid/lista (dos botones icono, activo en acento).
- Grid: `repeat(auto-fill, minmax(190px, 1fr))`, gap 24 px x 28 px, hasta 6 columnas a 1440 px. Tarjeta:
  - Portada 1:1 con borde 1px, radio 2 px; etiqueta pequeña de género arriba a la izquierda (color por género, 20×6 px); botón play cuadrado 36 px en esquina inferior derecha (borde acento, fondo acento, icono negro) visible siempre en hover/focus y en la tarjeta activa; en táctil, siempre visible.
  - Título en blanco, una línea con ellipsis; segunda línea `creador · género` en gris; tercera línea corazón + nº likes y `BPM` separados por punto.
  - Hover: borde de portada acento, título acento; transición ≤ 140 ms. Tarjeta que está sonando: borde acento + indicador `♪` o icono `audio_bars` (Fukiai `waves`) en la portada.
  - Menú `…` discreto con "Abrir ficha" (o la tarjeta entera enlaza a la ficha; el botón play no navega).
- Vista lista: filas con portada 48 px, título/creador, género, BPM, likes, botón play; borde inferior.
- Estados: loading con 12 skeletons; vacío con icono `search`, "No hay canciones con estos filtros" y botón limpiar; error con reintentar.

## 5. Escritorio — `/song/:id`

- Contenedor máx. 1280 px, padding 28 px. Breadcrumb `LIBRARY / <TÍTULO>`.
- Tres columnas: `300px minmax(0,1fr) 300px`, gap 24 px.
  - **Izquierda:** portada 300×300; debajo tarjeta de creador: avatar 44 px, nombre visible, `@username`, línea `N likes recibidos` (total real del creador) y `M canciones`; toda la tarjeta enlaza a `/u/:username`. Es obligatorio que creador y likes totales queden **debajo de la portada**.
  - **Centro:** título 40 px bold; `por <creador>`; badge derecho `.sloopsong` en acento + `SLOOP 2.8.5 ✓` en verde; reproductor (botón play 56 px acento, tiempo `0:00 / 0:29`, barra de progreso, volumen); bloque `SECCIONES (A–D)` con pills (letra en bloque de color, compases en gris); bloque `PISTAS (N)` con filas: índice de color, nombre en mayúsulas, rejilla de pasos (celdas de 6–10 px de alto, color de pista con opacidad según intensidad 0–3, longitud máxima 64 pasos; rejilla con Overflow horizontal en pantallas pequeñas, sin romper el layout).
  - **Derecha:** caja `INFO` con filas `Género`, `BPM`, `Tonalidad`, `Duración`, `Firmware`, `Secciones`; botones apilados: `DESCARGAR (.sloopsong)` (borde acento), `ME GUSTA (N)` / `TE GUSTA (N)` con corazón, `AÑADIR A LISTA`; si es dueño: `ELIMINAR CANCIÓN` en rojo tenue.
- Debajo: descripción y tags; `RELACIONADAS` con hasta 4 tarjetas pequeñas (portada, título, BPM).
- Pills de sección: A azul, B verde, C amarillo, D naranja (fondo del bloque de letra).
- Móvil: una columna; portada grande centrada (máx. 340 px), luego título, creador bajo la portada (puede ir inmediatamente debajo antes de las pistas), reproductor, secciones, pistas, INFO y acciones. El orden debe respetar "creador y likes debajo de la portada".

## 6. Móvil (390×844 como referencia)

- Cabecera fija 60 px: logo compacto izquierda (marca 34 px + `SloopHub` 22 px), derecha avatar 36 px o botón `ENTRAR`.
- Contenido con padding 16 px y `padding-bottom: calc(var(--mobile-tabs-h) + var(--mobile-player-h) + 24px)` para que nada quede tapado.
- **Inicio (`/`):** tarjeta destacada: portada grande 16:10 o 1:1 con degradado inferior, badge de duración arriba izquierda, chip de género, título 28–32 px, creador, botón play 56 px acento a la derecha, corazón; debajo barra de progreso si está sonando. Secciones: título con barra verde vertical a la izquierda + `VER TODO →` a la derecha; filas con scroll horizontal (`overflow-x:auto`, snap suave, scrollbar oculta) de tarjetas de 140–152 px (portada 1:1 + título 2 líneas + creador); "Tendencias", "Recién subidas", "Géneros" (chips), "Creadores".
- **Buscar (`/library`):** buscador full width, botón `FILTROS` que abre un panel inferior (bottom sheet) con controles; grid 2 columnas gap 12–14 px; toggle grid/lista compacto.
- **Tu biblioteca (`/library` si hay sesión o `/library/lists`):** mis listas (tarjetas con collage de portadas y conteo), canciones que me gustan, mis canciones.
- **Barra inferior fija:** 3 pestañas iguales de 64 px: `Inicio` (`home`), `Buscar` (`search`), `Tu biblioteca` (`library`), icono + etiqueta. Activa: fondo acento, texto/icono negro. Inactiva: borde 1px `--line-strong`, fondo `--surface`. `aria-current="page"`.
- **Mini-reproductor fijo** justo encima de las pestañas: 66 px, fondo `--surface-2`, borde superior/inferior, portada 44 px, título en una línea, creador en gris, botón play/pausa 44 px a la derecha, línea de progreso de 2 px en el borde inferior. Tocar el cuerpo abre la ficha de la canción. Si no hay nada en cola, no se muestra.

## 7. Reproductor persistente (escritorio)

- Barra fija inferior de 76 px, fondo `--surface-2`, borde superior `--line`; se muestra siempre que haya una canción en cola.
- Izquierda: portada 48 px, título, creador (enlaza a ficha). Centro: anterior, play/pausa 40 px acento, siguiente; barra de progreso con tiempos `0:00` y `0:29`. Derecha: volumen (slider) y mute.
- La barra no debe tapar contenido: `main` lleva padding inferior cuando el reproductor está activo (o siempre 96 px).
- El elemento `<audio>` vive en `PlayerProvider`; los cambios de ruta no lo recrean. `playSong(song, queue)` reemplaza la cola; si la canción ya es la actual, alterna play/pausa sin reiniciar.
- Click en tarjeta sin audio: no reemplaza la cola; muestra toast "Esta canción no tiene vista previa de audio".

## 8. Autenticación, listas, subida

- **Modal auth:** ancho 400 px, borde, fondo `--surface`, cabecera con pestañas `ENTRAR` / `CREAR CUENTA`, campos etiquetados, error inline en rojo, botón principal acento, enlace para cerrar; foco atrapado, Escape cierra, devuelve foco. Registro pide `@username`, `Nombre visible`, `Contraseña` (mín. 8) y confirmación.
- **Añadir a lista:** popover en escritorio / bottom sheet en móvil; lista de checkboxes con nombre y conteo; campo `Nueva lista` + botón `+`; estado vacío "Aún no tienes listas"; cada cambio guarda al instante con feedback.
- **Subida (`/upload`):** dos columnas en escritorio (formulario ancho + panel de vista previa a la derecha), una en móvil. Dropzone `.sloopsong` con borde discontinuo; al elegir archivo, validación en cliente básica y al enviar se muestra el resultado del servidor. Campos: título, género (select), descripción, tags (chips o input separado por comas), portada, audio de vista previa con texto de ayuda. Botón `PUBLICAR CANCIÓN`. Si no hay sesión: pantalla de acceso con CTA `ENTRAR PARA SUBIR`. Errores del servidor visibles en un panel de alerta; nunca se pierde lo escrito.
- **Listas:** `/library/lists`: grid de tarjetas con collage 2×2 de portadas, nombre, `N canciones`, candado si es privada, botón `Nueva lista`; detalle con cabecera (nombre, dueño, visibilidad, editar/eliminar si dueño) y grid de canciones con botón quitar.
- **Perfil:** `/u/:username`: avatar grande, nombre, `@username`, bio, stats (likes recibidos, canciones), grid de canciones, listas públicas.

## 9. Copy y tono

- Español de España, directo, sin humor forzado ni jerga corporativa. Etiquetas de UI en mayúsculas en botones/navegación como en las referencias; cuerpo en minúsculas normales.
- Ejemplos: "Buscar canciones, artistas o géneros…", "Aún no hay canciones con estos filtros.", "Entra para dar me gusta.", "Esta canción no tiene vista previa de audio.", "Añadir a lista", "Publicar canción", "Todavía no has creado ninguna lista.", "Vista previa web aproximada del patrón; no es el sonido del FM-1.".
- No prometer "calificaciones" ni estrellas; solo "me gusta" y "listas".
- Footer discreto en escritorio con `SloopHub · comunidad no oficial del FM-1 · iconos Fukiai (HPL 1.0) · tipo Terminus (OFL)`; en móvil va en `/help`.

## 10. Movimiento y accesibilidad

- Transiciones 100–160 ms ease-out para hover, modal y apertura de menús; sin animaciones de entrada largas.
- `prefers-reduced-motion: reduce` desactiva pulsos y transiciones no esenciales.
- Foco visible: outline 2 px `--accent`, offset 2 px, en todos los interactivos. No quitar outline sin sustituto.
- Likes: `aria-pressed`; pestañas y filtros: `aria-pressed`/`aria-current`; toasts en `aria-live="polite"`; errores de formulario con `aria-describedby` y `role="alert"`.
- Imágenes con `alt` descriptivo (portada de <título>); iconos decorativos `aria-hidden`.
- No comunicar estado solo con color: texto en pills, iconos con label, subrayado/contorno.
- Sin overflow horizontal en 360, 390, 768, 1024 y 1440 px.

## 11. Qué NO hacer

- No usar fondo blanco, tarjetas redondeadas grandes, sombras suaves, glassmorphism ni gradientes decorativos fuera de las portadas.
- No usar iconos de otra familia (Lucide, Heroicons, Font Awesome) salvo el corazón propio.
- No usar fuentes del sistema para títulos: siempre Terminus.
- No mostrar datos inventados sobre canciones subidas por usuarios (BPM falso, pistas falsas, likes falsos); si no hay audio, decirlo.
- No llenar la pantalla de badges o estadísticas decorativas; cada número debe salir de la API.
- No dejar botones sin función (campana, herramientas): si no existen, no se muestran.
