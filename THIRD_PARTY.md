# Terceros y licencias

## Licencia de SloopHub

SloopHub se distribuye bajo **GNU General Public License v3.0 only (GPL-3.0-only)** porque
incorpora el motor musical oficial de SLOOP/Felucca compilado a WebAssembly (ver más abajo).
Texto completo en `LICENSE`. Cualquier redistribución debe mantener esta licencia, los avisos de
autoría y ofrecer el código fuente correspondiente.

## Fukiai — iconos SVG

- **Qué se usa:** iconos SVG vendorizados en `public/fukiai/icons/` (54 iconos), pintados en la UI con `mask-image` + `currentColor`.
- **Licencia:** HPL 1.0 (Hügelton Public License). El texto completo está en `public/fukiai/LICENSE` y la atribución en `public/fukiai/NOTICE`.
- **Nota:** la HPL 1.0 ampara uso comunitario/no comercial; no autoriza comercialización restringida de los iconos. Si SloopHub se monetiza, habrá que pedir permiso o sustituirlos.
- El icono de corazón (like) no proviene de Fukiai: es un dibujo propio coherente con el set.

## Terminus — tipografía

- **Qué se usa:** `Terminus.ttf` y `Terminus-Bold.ttf` servidos localmente desde `public/fonts/terminus/` (`@font-face` en `app/globals.css`).
- **Licencia:** SIL Open Font License 1.1. El texto está en `public/fonts/terminus/COPYING`.
- También se usa Terminus Bold para generar las portadas demo con PIL.

## Motor musical SLOOP / Felucca (`.sloopsong`)

- **Qué se usa:** el motor de audio oficial de SLOOP 2.8.5, compilado a WebAssembly, y su
  adaptador de AudioWorklet, vendorizados **sin modificaciones** en `public/sloop/`:
  - `public/sloop/sloop-preview.wasm` — 796 155 bytes, sha256
    `6cecf8ee73bfbc6f653e6dbdce2371183813083b1269af208109d45ee28c2fb0`.
  - `public/sloop/preview-worklet.js` — sha256
    `a9c7f661c0786aa29e06fc9c2946adb40ecf2a5bb418e98b56d7d503f6d8ff4d`.
- **Origen:** <https://github.com/isod89/sloop-fm1>, rama `main`, commit
  `bac9c05ea7627449405aa10e48da21d75b6c8c56` (SLOOP 2.8.5, 2026-11-03), rutas
  `docs/webapp/editor/sloop-preview.wasm` y `web/preview-worklet.js`. El binario publicado es
  idéntico al servido en <https://isod89.github.io/sloop-fm1/webapp/editor/>.
- **Licencia:** **GPL-3.0-only** (Copyright © 2026 Leo Kuroshita (@kurogedelic), Hügelton
  Instruments). El texto completo está en `LICENSE` (raíz de este repositorio) y el aviso de
  origen, sha256 y oferta de fuente en `public/sloop/NOTICE.txt`.
- **Consecuencia:** SloopHub se distribuye como obra combinada bajo **GPL-3.0-only**. El código
  fuente correspondiente está en <https://github.com/SantiagoCordobaG/SloopHub> y el del motor en
  el repositorio oficial en el commit fijado (`tools/build_preview.py` reconstruye el WASM).
- **Componentes de terceros dentro del WASM:**
  - **msfa** (núcleo FM6 de Dexed): Apache-2.0, Copyright 2012 Google Inc., 2016–2025 Pascal
    Gauthier (`firmware/src/fm6_core.c`; texto en `LICENSES/Apache-2.0-msfa.txt` del repo
    oficial).
  - **DaisySP** (Electrosmith, Emilie Gillet) y las cuerdas simpáticas de **Rings** (Emilie
    Gillet): MIT (modelos del motor PHYS).
  - **CrispyZebra** (Leo Kuroshita): GPL-3.0 (oscilador del motor PHASE).
  - **Samples internos** de SAMPLE/GRAIN (VSCO-2 Community Edition, VCSL de Versilian Studios;
    Sonic Pi): **CC0 1.0** (procedencia en `assets/samples-cc0/ATTRIBUTION.txt` del repo oficial).
- **Datos del formato** en `lib/sloop/tables.json` (nombres de motores, presets y kits de
  fábrica, etiquetas de parámetros, valores por defecto y 8 parches FM6 de fábrica): extraídos
  del firmware/editor oficial en el mismo commit; misma licencia GPL-3.0-only.
- **Código propio de SloopHub** (GPL-3.0-only por ser parte de la obra combinada): el
  decodificador FUN6 (`lib/sloopsong.ts`), el snapshot y adaptador del motor (`lib/sloop/`), la
  orquestación de secciones, el render WAV, el endpoint `/api/songs/[slug]/source` y toda la
  interfaz (no se copia la UI del editor oficial). El generador de semillas
  (`scripts/build_seed_assets.py`) sigue siendo propio.
- **No incluido:** samples de usuario USR1–USR4, banco FM6 de usuario, kits SYN, ajustes del
  dispositivo y fuente/iconos/tipografía del editor. Un `.sloopsong` no los contiene; SloopHub
  detecta las referencias y lo avisa.
- El archivo `public/sample/techno01.sloopsong` es un proyecto del usuario, no un asset de SLOOP.
- SloopHub no está afiliado a SLOOP, Felucca ni M-VAVE.

## Dependencias de runtime (npm)

- **Next.js** (MIT), **React** y **React DOM** (MIT): framework y UI.
- **postgres** / postgres.js (Unlicense): cliente PostgreSQL.
- **@electric-sql/pglite** (Apache-2.0): PostgreSQL en WASM para desarrollo y tests locales.
- **@aws-sdk/client-s3** (Apache-2.0): cliente S3 para leer y escribir en Cloudflare R2 cuando está configurado (<https://github.com/aws/aws-sdk-js-v3>).
- **Tailwind CSS** y **@tailwindcss/postcss** (MIT): estilos.

## Herramientas usadas solo en desarrollo (no se distribuyen en runtime)

- **TypeScript** (Apache-2.0), **tsx** (MIT), **@types/*** (MIT / Apache-2.0 según paquete).
- **Pillow** (MIT-CMU) y **numpy** (BSD-3-Clause) para generar portadas y audio demo; **ffmpeg** (LGPL/GPL según build) para codificar los MP3 de vista previa.
- Las vistas previas MP3 son síntesis aproximadas del patrón del `.sloopsong`, no el motor FM-1.
- Cloudflare R2: `lib/storage.ts` usa `@aws-sdk/client-s3` (carga diferida, solo servidor) si están las cinco variables `R2_*`; sin ellas se usa almacenamiento local en `UPLOAD_DIR`/`data/uploads`. La conexión real a R2 se verificó con un bucket R2.dev del usuario (subida, lectura pública con `Range`, descarga y borrado).
