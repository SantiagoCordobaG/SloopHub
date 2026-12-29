# Terceros y licencias

## Fukiai — iconos SVG

- **Qué se usa:** iconos SVG vendorizados en `public/fukiai/icons/` (54 iconos), pintados en la UI con `mask-image` + `currentColor`.
- **Licencia:** HPL 1.0 (Hügelton Public License). El texto completo está en `public/fukiai/LICENSE` y la atribución en `public/fukiai/NOTICE`.
- **Nota:** la HPL 1.0 ampara uso comunitario/no comercial; no autoriza comercialización restringida de los iconos. Si SloopHub se monetiza, habrá que pedir permiso o sustituirlos.
- El icono de corazón (like) no proviene de Fukiai: es un dibujo propio coherente con el set.

## Terminus — tipografía

- **Qué se usa:** `Terminus.ttf` y `Terminus-Bold.ttf` servidos localmente desde `public/fonts/terminus/` (`@font-face` en `app/globals.css`).
- **Licencia:** SIL Open Font License 1.1. El texto está en `public/fonts/terminus/COPYING`.
- También se usa Terminus Bold para generar las portadas demo con PIL.

## Formato `.sloopsong` / SLOOP

- El formato de archivo `.sloopsong` y los proyectos `FUN6` pertenecen al firmware **SLOOP** (FM-1), publicado bajo GPL-3.0.
- SloopHub **no copia código GPL-3.0** de SLOOP: el parser (`lib/sloopsong.ts`) y el generador de semillas (`scripts/build_seed_assets.py`) son implementaciones propias basadas únicamente en la descripción pública del formato (documentación `SLOOP.md` y definiciones de constantes consultadas como referencia de formato).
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
