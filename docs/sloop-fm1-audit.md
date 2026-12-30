# SLOOP FM1 2.8.5 — Auditoría técnica y documentación de referencia para SloopHub

> **Documento:** `docs/sloop-fm1-audit.md` (fuente de verdad técnica de este encargo).
> **Fecha:** 2026-12-30. **Estado:** documento de referencia (sin cambios de código de producción).
**Contenido:** [0. Resumen](#0-resumen-ejecutivo-y-hallazgos) · [1. Límites del firmware](#1-límites-técnicos-del-firmware-285) · [2. Estructura de canciones](#2-estructura-de-canciones) · [3. Formato `.sloopsong`](#3-especificación-del-formato-sloopsong) · [4. MIDI del editor](#4-importación-y-exportación-midi-del-editor-oficial) · [5. Estándar MIDI SloopHub](#5-estándar-midi-compatible-con-sloophub-perfil-recomendado-sloophub-midi-v1) · [7. Futuro conversor](#7-futuro-conversor-midi--sloopsong-propuesta-técnica-no-implementar-aún) · [8. Licencias](#8-licencias) · [Apéndices](#apéndices).

> **Fuente primaria fijada:** repositorio oficial `https://github.com/isod89/sloop-fm1`, rama `main`,
> tag **`v2.8.5`**, commit **`bac9c05ea7627449405aa10e48da21d75b6c8c56`** (clon de análisis en
> `/tmp/opencode/sloop-fm1`, fuera de este repositorio). Editor servido en
> `https://isod89.github.io/sloop-fm1/webapp/editor/` (construido desde `web/editor.html` por
> `web/make_site.py`; `docs/webapp/editor/index.html` es una copia de `web/editor.html`).
> **Implementación auditada de SloopHub:** commit `050cd69` del repositorio local
> (`lib/sloopsong.ts`, `lib/sloop/*`, `public/sloop/*`, `THIRD_PARTY.md`, `LICENSE`,
> `docs/sloop-integration.md`).

**Método y honestidad:** el análisis es inspección directa del código fuente del firmware y del editor
(no solo del README), de la documentación oficial (`README.md`, `GUIDE.md`, `SLOOP.md`,
`LICENSING.md`, `web/EDITOR_PROTOCOL.md`, `RAM.md`) y de pruebas de análisis aisladas ejecutadas con
Node sobre funciones extraídas del editor oficial y sobre `techno01.sloopsong` (script temporal
`/tmp/opencode/smf-audit.cjs`). **No se dispone de una unidad FM-1 física ni se compiló el
firmware**; los límites de hardware/tiempo real se derivan del código y de la documentación oficial
del firmware 2.8.5. No se verificaron releases/changelog por red más allá del tag local `v2.8.5`.

---

## 0. Resumen ejecutivo y hallazgos

- **El `.sloopsong` NO es binario, ni comprimido.** Es un **JSON UTF-8** (`format: "sloop-song"`,
  `version: 1`) cuyos objetos son **base64** con `len` y `crc` (CRC-32 zlib) por objeto. Dentro, el
  objeto `id 0` (loop) y los objetos `id 2..5` (secciones A–D) son proyectos binarios **FUN6** de
  **3 816 bytes**, little-endian, con checksum **FNV-1a 32** al final. El editor oficial es el único
  que genera/lee el contenedor; el firmware solo expone los objetos por el protocolo de backup.
- **Límites duros del firmware 2.8.5:** **4 pistas** (3 sintetizadoras + 1 de batería), **12 motores**
  (SLICE existe en el árbol pero no se compila), **64 steps por pista** (`LEN` 1–64), **9 divisiones
  DIV**, **BPM 40–240**, **4 notas por step y pista** (acordes), **8 voces compartidas** entre las 3
  pistas sintetizadoras (con topes por motor) y **6 voces de batería** aparte con 16 lanes, **24
  parameter locks por pista**, **4 secciones A–D** y **16 entradas de arreglo × 1–64 compases**
  (máximo teórico de canción: **1 024 compases**).
- **Estructura de canción:** el loop de trabajo es un proyecto completo; A–D son proyectos completos
  almacenados; el modo Song aplica cada sección en el límite de compás pero **conserva BPM, FX
  globales y ajustes de dispositivo del loop** (solo entran de la sección: patrones, parámetros de
  pista/instrumentos/mezcla de pista, nivel/reverb/delay de batería, textura y tune/decay de batería).
- **MIDI del editor oficial:** parser SMF propio muy acotado (`SMF.read`/`SMF.toSteps`/`SMF.write`),
  sin librerías. Acepta de hecho formatos 0/1/2 (no valida el campo format), rechaza SMPTE, usa el
  **primer Set Tempo** (por defecto 120) y **no lo aplica al proyecto**, ignora programa/CC/bend/
  aftertouch/métrica, **mezcla todos los canales de una pista MIDI**, importa **una sola pista MIDI a
  la pista seleccionada**, limita a **4 notas por step**, **descarta todo lo posterior al step 64**,
  trunca acordes solapados y **no trait** micro/swing/ratchet/fill/locks/arreglo. La exportación es
  SMF formato 0, PPQ 96, una pista, 4/4, canal 1–3 (synth) o 10 (batería), con pérdidas análogas.
- **Licencias:** firmware, editor, tests, tools y WASM/worklet oficiales son **GPL-3.0-only**; dentro
  del WASM conviven msfa (**Apache-2.0**), DaisySP/Rings (**MIT**), PHASE (**GPL-3.0**) y samples
  internos (**CC0 1.0**). El pack hip-hop opcional es CC BY 3.0 + CC0; los assets de Felucca
  (iconos, panel, Hügelton Sample Pack) son **todos los derechos reservados** y SLOOP no los incluye.
  SloopHub ya es **GPL-3.0-only** por incorporar el WASM/worklet; al servirlos por web (conveying)
  debe ofrecer la fuente correspondiente. Los iconos de SloopHub bajo **HPL 1.0** (no los del editor
  oficial, que son MIT) merecen revisión legal si hay monetización.

### Hallazgos documentales (no bloqueantes, sin cambio de código en este encargo)

| # | Hallazgo | Evidencia | Impacto / recomendación |
| --- | --- | --- | --- |
| H1 | `lib/sloop/tables.json` contiene **115 nombres de presets** extraídos del mock del editor, pero el firmware 2.8.5 tiene **153 presets de fábrica** (faltan 38 nombres, p. ej. ANALOG 15/22, DIGITAL 14/22, SAMPLE 10/11). | `tables.json` vs `firmware/src/eng_*.c` y `tools/gen_samples.py` (recuento directo: 153). | Solo afecta a nombres mostrados; el audio usa el WASM. Recomendado regenerar tablas desde el firmware 2.8.5 en un bloque futuro. |
| H2 | El mock del editor oficial (`ENG`/`GP`) está parcialmente desactualizado respecto al firmware 2.8.5 (mismos presets incompletos). | `web/editor.html:3007-...` vs `firmware/src/eng_*.c`. | No usar el mock como fuente de límites/presets; usar el firmware. |
| H3 | La validación oficial de `.sloopsong` es laxa: `b64dec` ignora caracteres inválidos, permite IDs duplicados (el último gana) y acepta `version > 1`; el editor no comprueba el FNV de los FUN6 (lo hace el dispositivo al restaurar). | `web/editor.html:2694-2707`; `firmware/src/project.c:380-389`. | SloopHub es más estricto (base64 estricto, sin duplicados, FUN6/FNV, orden); mantenerlo para subidas. |
| H4 | En modo Song, `proj_apply(&proj_slot[scene], 0)` **no aplica** BPM ni la mayoría de globales de la sección; en SloopHub `buildSongEntryState` replica `G_DRLVL/G_DRREV/G_DRDLY`, pero no decodifica los campos de textura empaquetados en `rsv[0]`, `rsv[1]`, `g[G_DRCH]` y `g[G_INFO]`. | `firmware/src/project.c:396-427,489-535`; `lib/sloop/snapshot.ts:214-231`; `lib/sloopsong.ts` (sin `proj_tx_get`). | Limitación de fidelidad para canciones que usen TEXTURE por sección; documentada para futuro bloque. `detectExternalResources` tampoco ve `G_TXSRC` de usuario porque `globals` solo tiene 32 entradas. |
| H5 | `THIRD_PARTY.md` conserva menciones a MP3/ffmpeg y vistas previas de audio ya eliminadas (D22–D23). | `THIRD_PARTY.md` (sección de herramientas de desarrollo). | Limpieza documental pendiente, ajena a este encargo. |
| H6 | SloopHub usa iconos Fukiai bajo **HPL 1.0** (uso comunitario/no comercial), mientras el `fukiai.ttf` del editor oficial es **MIT**. | `THIRD_PARTY.md`; `web/FUKIAI-LICENSE.txt`; `public/fukiai/LICENSE`. | Revisar compatibilidad con GPL-3.0-only y con monetización; no es un problema del motor. |
| H7 | Los `.sloopsong` no incluyen samples USR1–4, banco FM6 de usuario (B1–B27), kits SYN1–4, ajustes MIDI/tema ni presets de usuario; SloopHub los detecta como recursos externos (salvo la limitación H4 para textura). | `ver §3.5 y §8`. | Mantener avisos; el futuro conversor debe evitar referenciarlos. |

---

## 1. Límites técnicos del firmware 2.8.5

Las constantes y estructuras están en `firmware/src/core.h`; los límites de parámetros en
`firmware/src/params.c`; los motores en `firmware/src/engines.c` y `firmware/src/eng_*.c`; el
secuenciador en `firmware/src/seq.c`; la batería en `firmware/src/drums.c`; los samples en
`firmware/src/eng_sample.c`; el almacenamiento en `firmware/src/storage.c` y `firmware/src/project.c`.

### 1.1 Constantes base y arquitectura

| Constante | Valor | Significado | Fuente |
| --- | --- | --- | --- |
| `FS` | 44 100 Hz | Frecuencia de muestreo fija del motor | `core.h:351` |
| `CTL` | 32 frames | Bloque de control/audio (0,73 ms); el secuenciador avanza por bloque | `dsp.c` (`CTL = 32`), `core.h` |
| `HALF_FRAMES` | 256 | Mitad de buffer I2S (5,8 ms) | `core.h:16` |
| `NTRK` | 4 | 3 pistas synth (`NPART=3`) + 1 pista de batería (`TRK_DRUM=3`) | `core.h:11-13` |
| `NSTEP` | 64 | Steps máximos por pista | `core.h:15` |
| `NVOICE` / `NPOLY` | 8 / 8 | Voces por pista y presupuesto compartido de voces synth | `core.h:9-10` |
| `NDRUM` | 6 | Voces de la pista de batería (presupuesto propio) | `drums.c:10` |
| `NLOCK` | 24 | Parameter locks por pista | `core.h:224` |
| `NENGINES` | 12 (13 con `FELUCCA_SLICE`) | Motores compilados; SLICE no se compila por defecto | `core.h:23,19` |
| `UP_SLOTS` | 32 | Presets de usuario | `core.h:29` |
| `DRUM_LANES` | 16 | Sonidos de batería por pista | `core.h:214` |
| `MICRO_MIN/MAX` | −32 / +31 | Nudge por step en 1/64 de step | `core.h:220-222` |

### 1.2 Pistas, motores de síntesis y polifonía

**Tipos de pista:** 3 pistas sintetizadoras (cada una con motor, preset, 71 parámetros `P_COUNT=71`,
64 steps y su propio polifonía limitada) y 1 pista de batería (16 lanes, kit `P_E0`, sin motor/preset;
sus `P_E1..P_E7` se reutilizan para TUNE/DECAY de los 16 sonidos con checksum en `g[G_SAVE]`).

| # | Motor | Presets de fábrica | Polifonía propia (tope) | Notas |
| --- | --- | --- | --- | --- |
| 0 | ANALOG | 22 | 8 | 2 osciladores, filtro SVF (LP/BP/HP), distorsión |
| 1 | DIGITAL | 22 | 8 | FM de 4 operadores |
| 2 | PHASE | 8 | 8 | Oscilador de fases (port de CrispyZebra, GPL-3.0) |
| 3 | LOFI | 8 | 8 | Chiptune/4-bit/1-bit |
| 4 | SAMPLE | 11 | 8 | 8 sets internos CC0 + 4 slots usuario, IMA ADPCM |
| 5 | VOICE | 7 | 4 | Formante (VOICE) |
| 6 | TRIO | 14 | 8 | 3 osciladores/sync/ring |
| 7 | WHEEL | 8 | 8 | Órgano de ruedas (drawbar) |
| 8 | GRAIN | 8 | 3 | Granular sobre sets internos/usuario |
| 9 | FM6 | 8 | 6 | FM de 6 operadores (msfa, Apache-2.0); banco usuario B1–B27 (27) aparte |
| 10 | PHYS | 26 | 3 (SYMP 2) | Modelos físicos (DaisySP/Rings, MIT) |
| 11 | NOISE | 11 | 8 | Ruido/vinilo/radio |
| — | SLICE | 4 en código | — | **No compilado** (`FELUCCA_SLICE 0`); el número 12 no se usa en proyectos publicados |

- **Total de fábrica:** **153 presets** repartidos en los 12 motores (verificado por recuento directo
  de `ANALOG_PRESETS[]`, etc.; SAMPLE suma 8 `SET_PRESETS` + 3 `EXTRA_PRESETS` en
  `tools/gen_samples.py`). Lista completa en el **Apéndice B**.
- **Polifonía real:** cada pista synth tiene `voice_t v[8]`, pero **solo 8 voces suenan a la vez entre
  las 3 pistas** (`voices_busy() < NVOICE` en `voice.c:75-82,182-185`). Al pedir una voz con el
  presupuesto lleno se roba: primero voces liberadas, luego voces extra de UNISON, luego la voz
  mantenida más antigua de una pista POLY que no sea la nota más grave (`voice_victim`). Topes por
  motor: 8 (por defecto), 6 FM6, 4 VOICE, 3 GRAIN, 3 PHYS (2 si el modelo es SYMP), 1 en MONO/LEGATO.
- **Batería:** 16 lanes direccionables por step, pero **6 voces simultáneas** (`NDRUM`). Robo de voz:
  voz libre → misma nota si suena (reinicia) → la más antigua que no sea kick (kick se protege) →
  la más antigua; hi-hat cerrado/pedal (notas 42/44) corta el open hat (46). Un mismo step puede
  disparar las 16 lanes, pero solo 6 suenan simultáneamente.
- **Notas por step:** máximo **4 notas por step y pista synth** (`note[4]` en `step_t`); hasta 4
  notas por acorde en chord mode (`CHORD_DEG`, `seq.c:270-300`). En batería, hasta 16 lanes por step.
  Multiplicando por 3 pistas synth, un step puede disparar hasta 12 note-ons, pero el presupuesto
  global de 8 voces synth provoca robo de voces.
- **Modos de voz por pista (`P_VOICE`):** POLY, MONO, LEGATO, UNISON (0..3). `P_PRIO` (LAST/LOW/HIGH),
  `P_ALLOC` (ROT/REUSE), `P_GLIDE` (0..127), `P_GLMODE` (RATE/TIME), `P_DETUNE` (0..127).

### 1.3 Secuenciador: steps, divisiones, resolución, timing y parámetros

- **Steps:** `P_SLEN` (LEN) rango **1..64**, por defecto 16. `NSTEP=64` es el almacenamiento fijo;
  cada pista tiene su propia longitud y su propia DIV (polímetría permitida). El último step se
  calcula como `LEN` (no se rellenan los 64).
- **Divisiones disponibles (`P_SDIV`, `N_SDIV=9`, `params.c` `N_SDIV`):**

| DIV | Etiqueta | Steps por compás 4/4 | Duración de 1 step (beats) | Unidades (`div_units`) | Ticks/step a PPQ 96 |
| --- | --- | --- | --- | --- | --- |
| 0 | 1/4 | 4 | 1 | `BEAT_U / 1` | 96 |
| 1 | 1/8 | 8 | 1/2 | `BEAT_U / 2` | 48 |
| 2 | 1/16 | 16 | 1/4 | `BEAT_U / 4` | 24 |
| 3 | 1/32 | 32 | 1/8 | `BEAT_U / 8` | 12 |
| 4 | 8T | 12 | 1/3 | `BEAT_U / 3` | 32 |
| 5 | 16T | 24 | 1/6 | `BEAT_U / 6` | 16 |
| 6 | 1/2 | 2 | 2 | `BEAT_U * 2` | 192 |
| 7 | 1BAR | 1 | 4 | `BEAT_U * 4` | 384 |
| 8 | 2BAR | 0.5 | 8 | `BEAT_U * 8` | 768 |

  (`ROLL.DIV_PER_BAR` del editor coincide: `[4,8,16,32,12,24,2,1,0.5]`). `core.h`
  `div_units()` usa `DIV_DEN={1,2,4,8,3,6}` y `DIV_BEATS={2,4,8}`.
- **Resolución del reloj:** un único reloj sample-accurate (`clk_beat`, `clk_pos` en unidades de
  muestra×BPM; `BEAT_U = FS*60 = 2 646 000`). Los steps se calculan por división de ese reloj
  (`trk_grid`), sin acumulación de redondeos entre pistas; no hay drift. El bloque de audio es de
  32 frames (0,73 ms), así que los eventos se procesan una vez por bloque; el orden interno de steps
  es muestral a nivel de reloj pero la granularidad de disparo es el bloque.
- **Micro timing (nudge):** `micro[NSTEP]` int8, rango **−32..+31**, en **1/64 del step**; `0` = en
  rejilla; negativo = antes, positivo = después (`micro_units = slen/64 * m`). Se guarda en 6 bits
  (complemento a dos) en el byte `mf` de FUN6. `seq_tick` garantiza que un step no se salte ni se
  repita aunque dos nudges se crucen; los ratchets y la grabación siguen en la rejilla.
- **Swing:** global `G_SWING` **0..100** (por defecto 0) y por pista `P_SSWING` **0..100**; se suman y
  se limitan a 100 (`swing_units`); escala MPC: 0 = 50 % recto, 100 = 75 % (`sw = pct * step / 200`,
  los steps impares se retrasan). Solo aplica a rejillas rectas dentro de un beat (`div < 4`:
  1/4, 1/8, 1/16, 1/32); **no** a tresillos (8T/16T) ni a divisiones de beats enteros. El arp tiene
  su `P_ASWING`.
- **Gate y duración:** `P_SGATE` **1..127** (por defecto 64) → `gate = slen * SGATE / 128`; una nota
  normal dura hasta el gate; un **TIE** (`time=1`) mantiene las notas hasta el siguiente step no-TIE
  (con `gate + slen/2` al final de la cadena); `REST` (`time=2`) libera. Las notas pueden encadenar
  TIE hasta la longitud máxima del patrón (64 steps). `SF_SLIDE` (bit 1 de `flags`) hace legato/glide
  entre steps; `SF_ACCENT` (bit 0) fuerza velocity 127; `SF_CONT0..3` (bits 3..6) continúan notas
  concretas; `SF_LEG` (bit 7) legato de nota mantenida.
- **Ratchet:** 2 bits por nota (o lane) en `rat`: **0..3 → 1..4 golpes por step**; los golpes se
  reparten uniformemente (`into*hits/slen`); el gate se divide por `hits`; en batería cada golpe
  retrigger del lane.
- **Condiciones de fill:** 2 bits por step (`mf >> 6`), `FC_NORM=0`, `FC_FILL=1`, `FC_NOFILL=2`
  (3 se normaliza a 0). La condición decide si el step suena (si falla, actúa como REST sin locks).
- **Parameter locks:** `NLOCK=24` por pista, estructura `plock_t { uint8 step; uint8 param; int16 val; }`
  (4 bytes, `step=0xFF` libre). Se aplican al entrar en el step (`lock_step`) y se restauran en el
  siguiente step sin lock; el valor se limita al rango del parámetro. Solo son bloqueables los
  parámetros de sonido según `p_lockable` (`seq.c:1156-1162`): `P_LEVEL..P_LD_AMP` (0..16),
  `P_SGATE` (32), `P_DIST..P_REV` (33..36), `P_GLIDE` (38), `P_DETUNE` (42), `P_PAN` (43),
  `P_SLCR..P_SLDEPTH` (45..48), `P_TFLT` (50), `P_IA..P_IMIX` (54..57), `P_E0..P_E7` (63..70). No
  bloqueables: secuenciador (`LEN`, `DIV`, `SWG`, `ROOT`, `SCALE`, `QNT`, `TRANS`), arp, voz, etc.
- **Transposición:** `P_TRANS` rango **−24..+24 semitonos** (por defecto 0). En el código se aplica
  en `kb_pitch`/`kb_map` al mapear teclas/arp/acordes a notas (por tanto afecta a lo que se graba);
  **las notas ya almacenadas en los steps no se transpone al reproducir**. Los presets lo usan
  como parte del sonido (p. ej. bajes a −24). Además cada motor tiene su propio tune/PTCH (`P_E1`
  TUNE ±24 en SAMPLE, `P_E4` PTCH ±24 en GRAIN, etc.).
- **Otras herramientas:** 16 escalas (`N_SCALE`), `P_ROOT` 0..11, `P_QUANT` OFF/SNAP/WHITE, arp de
  15 modos (`N_AMODE`), 5 formas de onda LFO, LFO2 con sync, 27 punch-in FX, 8 tipos de INSERT,
  `P_STRUM` −60..60 ms, `P_CHORD` OFF/TRIAD/7TH/9TH/SUS4/POWER, `P_VLEAD`; `G_ROLL` repeat rate.
- **Sincronización:** todas las pistas, arp, rolls, click, slicer y arreglo leen el mismo reloj
  (`clk_beat/clk_pos`); las longitudes `LEN` distintas producen polímetría en fase; cambiar
  `DIV`/tempo afecta el siguiente paso como máximo una vez por bloque; `G_SYNC` (INT/USB/TRS) y
  `G_CLKOUT` permiten sincronía externa/salida MIDI clock.

### 1.4 BPM, rango MIDI, velocity y niveles

| Parámetro | Rango / valores | Defecto | Notas |
| --- | --- | --- | --- |
| `G_BPM` | **40..240** | 90 | Global de la canción; no por sección en modo Song |
| `G_TUNE` | −50..50 | 0 | Afinación global |
| Notas MIDI | **0..127** | — | `note[4]` uint8; `proj_apply` enmascara `&127`; teclado físico 27 teclas F3–G5 + octava |
| `P_TRANS` | −24..+24 | 0 | Entrada de teclado/arp; no playback de notas guardadas |
| Velocity de step | **0..127** (uint8; `&127` en `proj_apply`) | 0 → base 96 | `SF_ACCENT` → 127; `P_LVL` 0..127 |
| Niveles por nota (`lvl`, 2 bits) | `LV_NORM=0` (usa velocity base), `LV_GHOST=1`=42, `LV_SOFT=2`=72, `LV_HARD=3`=127 | 0 | Por nota en synth; por lane en batería |
| Velocity de batería (MIDI) | `vel_lvl`: <56 GHOST, <88 SOFT, <116 NORM, ≥116 HARD | — | `drums.c:182-185` |
| `P_SGATE` | 1..127 | 64 | Fracción del step |
| `G_SWING` / `P_SSWING` / `P_ASWING` | 0..100 | 0 | MPC 0=50 %, 100=75 % |
| `P_LEN` | 1..64 | 16 | Steps por pista |
| `P_SDIV` | 0..8 | 2 (1/16) | 9 divisiones |

### 1.5 Presets, instrumentos, samples, batería y FM6

- **Presets de fábrica:** 153 en 12 motores (Apéndice B). El proyecto guarda **todos los parámetros
  de la pista** (`P_COUNT=71`), no una referencia al preset; el índice `preset` es una etiqueta
  (puede apuntar fuera de la tabla de fábrica: SloopHub muestra «Sonido del proyecto»).
- **Presets de usuario:** 32 slots (`UP_SLOTS`), en 2 bancos de 16 (`up_bank_t`), guardados en flash;
  contienen motor, nombre, `P_COUNT` parámetros y los primeros 16 steps como patrón; **no viajan en
  `.sloopsong`** y no son necesarios para reproducir (el proyecto lleva el sonido completo).
- **Batería:** **46 índices de kit** (`DRUM_KITS`): 5 kits muestreados con tratamientos (ACOUSTIC,
  DEEP, TIGHT, BRIGHT, DUST) + 32 kits sintetizados (808…AMBIENT/JAZZ, `DS_KIT_NAME_LIST`) = **37 de
  fábrica**; luego USR1–USR4, USR3+4 (5) y SYN1–SYN4 (4) = 46. Default de encendido: kit 5 (808).
  16 lanes fijos con notas GM (ver Apéndice C): KICK 36, KICK 2 35, SNARE 38, CLAP 39, HAT 42,
  OPEN HAT 46, PEDAL 44, RIM 37, SNARE 2 40, LOW TOM 43, HI TOM 48, CRASH 49, RIDE 51, SHAKER 70,
  CONGA 63, COWBELL 56. Mapeo GM por rango 35..81 (`LANE_OF_GM`), fuera: <35 → kick, >81 → shaker.
  TUNE por sonido −8..+7 semitonos y DECAY −4..+3, empaquetados en `P_E1..P_E7` con checksum
  `0x5400|sum` en `g[G_SAVE]` (no confundir con `G_SAVE` de UI; es un campo del proyecto).
- **Samples internos:** 8 sets CC0 (`PIANO, BASS, VIBES, HORNS, STRGS, FLUTE, SCRCH, PERC`), en
  `felucca_samples.h` generado por `tools/gen_samples.py`; incluidos dentro del WASM.
- **Samples de usuario:** **4 slots de 80 KiB** (`SMP_USER_SLOTS=4`, `SMP_USER_SIZE=0x14000` =
  81 920 B) en flash: USR1–USR3 en 0xA0000/0xB4000/0xC8000 y USR4 en 0xE7000; cabecera `FSMP`
  versión 1 de 512 B (32 B + 16 zonas × 28 B = 480 B, datos en +512), hasta **16 zonas** por slot,
  datos **IMA ADPCM 4 bits mono a 22 050 Hz** (el editor `SMP.RATE=22050`), máximo
  `SMP_MAX_DATA = 0x14000 - 512 = 81 408 B` ≈ **7,4 s por slot** (el editor calcula ~15 s para
  USR3+4 con dos slots). Se suben por el protocolo `SMP_BEGIN/WRITE/END`; **no** se incluyen en
  `.sloopsong` (backup objetos 32–35).
- **FM6:** 8 parches de fábrica `F1–F8` (en el WASM/firmware) + banco de usuario **B1–B27** (27
  parches, 128 bytes empaquetados cada uno, flash `0xE5000/0xE6000`; backup objeto 8). `P_E7`
  (`PTCH`) rango 0..34 (F1..F8 = 0..7, B1..B27 = 8..34). El proyecto solo guarda el índice `PTCH`,
  no el parche; si `P_E7 ≥ 8` el parche no está en `.sloopsong` (recurso externo).
- **Kits SYN1–SYN4:** 16 sonidos sintéticos (`dsnd_t`, 22 bytes cada uno) + crush, backup objeto 9;
  no están en `.sloopsong`. `drums.c` `DRUM_SYN`/`DSU_N`; si el proyecto usa kit 42..45 → externo.
- **Presets de fábrica y samples:** los presets y el banco B1–B27 de usuario no se exportan en
  `.sloopsong`; los de fábrica sí están en el firmware/WASM (no en el archivo).

### 1.6 Memoria y almacenamiento

- **Flash:** 1 MiB (8 Mbit) SPI NOR, dos partes reconocidas por 2.8.5: Puya P25Q80 (`0x856014`) y
  UC25HQ80 (`0xB36014`); sectores de 4 096 B. Cada objeto persistente tiene **par A/B** con cabecera
  de 32 B (`magic "FELU"`, tipo, slot, `seq`, `len`, `crc`, `hcrc`) y payload máximo
  `ST_PAYLOAD_MAX = 4096 − 256 = 3 840 B` en el offset +256; se elige la copia válida con mayor
  `seq`; escritura con CRC-32 por payload y CRC de cabecera.
- **Mapa de flash (`storage.c:18-30`):** settings `0xFC000/0xFD000`; 4 proyectos A–D
  `0x97000..0x9EFFF`; autosave `0x9F000/0xFE000`; samples usuario `0xA0000..0xDBFFF` (USR1–3) y
  USR4 `0xE7000..0xFAFFF`; bancos de presets `0xDC000..0xDFFFF`; banco FM6 `0xE5000/0xE6000`.
- **Proyectos:** `project_t` FUN6 = **3 816 B** (≤3 840 B, cabe en un objeto flash); 4 slots en RAM
  `.noinit` + autosave del loop de trabajo (`OBJ_AUTOSAVE`, cada ≥20 s y 2,5 s de inactividad si está
  parado y en silencio). Los objetos de backup son 0 (loop de trabajo), 1 (settings),
  2..5 (A–D), 6..7 (bancos de presets), 8 (FM6), 9 (SYN), 10 (MIDI LEARN), 11 (tema), 32..35 (USR).
- **Fichero `.sloopsong`:** JSON + base64; no hay límite de tamaño en el editor oficial; SloopHub:
  `MAX_FILE_BYTES` 24 MiB en parser, 6 MB en subida. Un proyecto típico de 4 objetos + JSON ocupa
  unos pocos KB (p. ej. `techno01.sloopsong` de 1 loop sin secciones: 5 376 B; cada FUN6 3 816 B →
  5 088 caracteres base64).
- **Recursos externos al `.sloopsong`:** samples USR1–4 (SET/SRC/kit/textura), banco FM6 B1–27,
  kits SYN1–4, ajustes de dispositivo (MIDI, tema, sync, calibración, luces); los samples internos,
  motores y presets de fábrica se resuelven dentro del firmware/WASM.

### 1.7 Tabla resumen: almacenamiento vs secuenciación vs reproducción simultánea

| Área | Almacenamiento | Secuenciación (por step/pista) | Reproducción simultánea (motor) |
| --- | --- | --- | --- |
| Pistas | 4 (`NTRK`) | 3 synth + 1 drums | 3 synth + 1 drums |
| Steps | 64 por pista (`NSTEP`), LEN 1..64 | 1 step activo por pista (DIV/LEN propios) | — |
| Notas synth | hasta 4 por step (`note[4]`) | 4 notas por step por pista; acorde máximo 4 | 8 voces synth compartidas entre las 3 pistas; tope por motor (6 FM6, 4 VOICE, 3 GRAIN/PHYS, 8 resto); 1 en MONO/LEG |
| Batería | 16 lanes × 64 steps | hasta 16 lanes en un step | 6 voces (`NDRUM`), robo de voz; choke de hi-hat |
| Motores | 12 (+SLICE no compilado) | pista elige motor 0..11 | un motor por pista synth a la vez |
| Presets | 153 fábrica + 32 usuario + 27 FM6 banco | índice `preset` es etiqueta | WASM/firmware carga el sonido; preset no es necesario |
| Locks | 24 por pista (4 B c/u) | se aplican por step y se restauran | afectan parámetros en tiempo de audio |
| Nudge | 64 valores (−32..31) por pista | 1/64 de step | resolución de bloque 32 frames |
| Parámetros | 71 por pista (63 + 8 edit), 50 globales | 32 globales + drdly en FUN6 | todos se aplican/clamp al reproducir |
| Memoria | flash 1 MiB; 3 840 B/objeto; FUN6 3 816 B | — | bloque 32 frames a 44,1 kHz |

---

## 2. Estructura de canciones

### 2.1 Jerarquía de datos

```mermaid
flowchart TD
  SONG["Canción (.sloopsong)"] --> ORDER["order: arr_config_t (36 B: count 1..16, loop, 16×{scene,bars})"]
  SONG --> LOOP["Objeto 0: loop de trabajo (FUN6)"]
  SONG --> SECS["Objetos 2..5: secciones A–D (FUN6, solo no vacías)"]
  ORDER --> ENTRY["Entrada de arreglo {scene 0..3, bars 1..64}"]
  ENTRY --> SECS
  LOOP --> T["4 pistas: 3 synth + 1 drums"]
  SECS --> T
  T --> P["71 parámetros + engine/preset + 64 steps + micro/fill + 24 locks"]
  P --> ST["step_t/dstep_t (10 B) + mf + locks"]
  ST --> N["Notas (hasta 4) / lanes (16) / flags / vel / lvl / rat / ties"]
```

### 2.2 Loop, secciones A–D y modo Song

- **Loop (objeto 0):** es el proyecto de trabajo completo (`project_t` FUN6): 4 pistas, patrones,
  parámetros de sonido/mezcla, 32 globales + `drdly` + textura empaquetada, `sel`, checksum. Es lo
  que suena en modo loop y lo que se edita en la FM-1.
- **Secciones A–D (objetos 2..5):** cada una es **otro proyecto FUN6 completo** (3 816 B) guardado
  en slot (`proj_slot[0..3]`, `project_save`/`section_store`, `SAVE → SECTION`). El editor exporta
  solo las secciones no vacías (`it.len > 0`); al cargar un `.sloopsong` escribe las 4 secciones
  (las ausentes como objeto de 0 bytes → se borran en el dispositivo).
- **Independencia de cada sección:** cada sección guarda sus 4 pistas (motores, presets, 71
  parámetros cada una, patrones de 64 steps, `micro`, `fill`, `locks`, tune/decay de batería) y sus
  globales `g[0..31]` + `drdly` + textura empaquetada + `sel`. **No guarda:** ajustes de dispositivo
  (`G_SYNC`, `G_MIDI`, `G_ROUTE`, `G_DRCH` real, `G_INFO`, tema, luces, calibración), ni estado de
  transporte/MIDI learn. `proj_apply(p, all)` al **cargar una sección manualmente** (`project_load`,
  `instante all=1`) aplica todo (incluido `G_BPM`, `G_SWING`, FX globales) salvo los ajustes de
  dispositivo excluidos en `project.c:495-497`; al **cambiar de sección en modo Song**
  (`arrangement_apply` → `proj_apply(&proj_slot[scene], 0)`) solo se aplican `G_DRLVL`, `G_DRREV`,
  `G_DRDLY`, textura y tune/decay de batería, más **todas** las pistas/patrones/parámetros de pista.
- **En modo Song, por tanto:**
  - **BPM:** **no** cambia entre secciones; el tempo es uno para toda la canción (el del loop de
    trabajo / estado actual al pulsar PLAY). No hay automatización de tempo.
  - **Tonalidad/escala/transposición:** `P_ROOT`, `P_SCALE`, `P_QUANT`, `P_TRANS` son parámetros de
    pista y **sí** vienen de cada sección (por pista). `G_TUNE` global no cambia.
  - **Instrumentos/sonidos:** `engine`, `preset`, los 71 parámetros de cada pista y el kit de batería
    (`P_E0`), tune/decay y patrones **sí** cambian por sección (cada sección puede tener sus
    instrumentos y mezcla).
  - **FX globales/mezcla master:** `G_DUST`, `G_DUCK`, `G_FILT`, delay/reverb globales, `G_SWING`,
    etc. permanecen del loop; solo `G_DRLVL`, `G_DRREV`, `G_DRDLY` (y textura/tune/decay de drums)
    se toman de la sección.
- **Modo Song / orden (`arr_config_t`):** cabecera `count` (1..16), `loop` (0/1), `reserved[2]`,
  `entry[16] = {scene 0..3, bars 1..64}`. `arr_valid` exige `count` 1..16, `loop≤1`, escenas
  existentes (`ready` bit por `proj_ok`) y `bars` 1..64. El reloj del arreglo (`arr_next`) cuenta
  compases de 4/4: `period = sample_rate * 240` en unidades `samples×BPM` (= 4 beats; 4·60/BPM s).
  Al cambiar de escena en el límite de compás: `arrangement_apply(scene)` libera notas/arp/hold,
  aplica `proj_slot[scene]` con `all=0` y resetea las pistas al fase del compás
  (`seq_reset_tracks(arrangement_clock.phase)`). Al terminar: si `loop=0` se detiene y restaura el
  loop guardado (`song_restore`); si `loop=1` vuelve a la primera entrada. PLAY en modo Song guarda
  el loop de trabajo en `song_keep` y lo restaura al parar.
- **Quick chain (UI, no es el orden guardado):** `SAVE` + teclas 1–4 / hasta 8 secciones encadenadas
  en el firmware para tocar en vivo; `section_bars` calcula los compases de la sección como
  `ceil(LEN × div_units / (4·BEAT_U))` clamp 1..64; no sustituye al `arr_config_t` persistido.

```mermaid
flowchart LR
  CLK["Reloj único clk_beat/clk_pos (FS·60 unidades)"] --> ARR["arr_next (period = sample_rate·240)"]
  ARR -->|"fin de compás / nueva escena"| APPLY["arrangement_apply(scene)"]
  APPLY --> REL["seq_release + kh_release + trk_all_off"]
  REL --> PROJ["proj_apply(proj_slot[scene], all=0)"]
  PROJ --> TRK["4 pistas: patrones, params, engine/preset, tune/decay drums"]
  PROJ --> GLB["solo G_DRLVL, G_DRREV, G_DRDLY, textura"]
  CLK --> SEQ["seq_tick por pista: DIV, LEN, swing, micro, locks, ratchets"]
  SEQ --> AUDIO["voice.c / drums.c → render 32 frames @ 44.1 kHz"]
  ARR -->|"loop=0 y última entrada"| STOP["seq_stop → song_restore (loop de trabajo)"]
```

### 2.3 Sincronización y patrones de distinta longitud

- **Un solo reloj sample-accurate** para todas las pistas, arp, rolls, click, slicer y arreglo
  (`clk_beat`, `clk_pos` en `core.h:345-350`; `seq.c` comentario cabecera). Cada pista deriva su
  step de `trk_grid` con su propia `DIV` y `LEN`; por eso **patrones de distinta longitud y DIV
  conviven en fase** (polímetría) sin drift: cada pista hace `idx = nabs % LEN`.
- **Swing/nudge por pista:** el swing global + `P_SSWING` por pista y el `micro` por step se aplican
  sobre la rejilla de cada pista; un cambio de DIV espera al siguiente step (`seq_den`), un cambio
  de tempo se refleja en el reloj común (sin drift). En una transición de sección en modo Song se
  reinicia la fase de las 4 pistas al límite de compás (`seq_reset_tracks(phase)`).
- **Duración de una sección/loop:** cada pista puede tener un `LEN` distinto; la sección no tiene
  una duración fija de datos, su patrón “más largo” se mide en compases con
  `ceil(LEN × div_units / (4·BEAT_U))` (usado por `section_bars` para quick chain; en Song la
  duración la fija `entry.bars`). En SloopHub `loopDurationSec` se calcula como
  `max(track.length / stepsPerBar) × barSec`, y `songDurationSec = sum(entry.bars) × barSec` sólo
  si todas las escenas referenciadas existen en `sectionObjects`.

### 2.4 Duraciones máximas teóricas

Definiciones: compás 4/4 = `4 × 60/BPM` s; **patrón máximo** = 64 steps × 8 beats (DIV 2BAR) = 512
beats = **128 compases**; **canción máxima** = 16 entradas × 64 compases = **1 024 compases**
(con `loop=1` la repetición es indefinida). Una entrada de arreglo aislada dura como máximo 64
compases.

| BPM | 1 compás (s) | Patrón máx. 128 compases | Canción máx. 1 024 compases | Entrada máx. 64 compases |
| --- | --- | --- | --- | --- |
| 40 | 6,0 | 768 s = 12 min 48 s | 6 144 s = 1 h 42 min 24 s | 384 s = 6 min 24 s |
| 90 | 2,6667 | 341,33 s = 5 min 41,33 s | 2 730,67 s = 45 min 30,67 s | 170,67 s = 2 min 50,67 s |
| 120 | 2,0 | 256 s = 4 min 16 s | 2 048 s = 34 min 08 s | 128 s = 2 min 08 s |
| 240 | 1,0 | 128 s = 2 min 08 s | 1 024 s = 17 min 04 s | 64 s = 1 min 04 s |

**Longitud máxima de un patrón según DIV (64 steps):**

| DIV | 1/4 | 1/8 | 1/16 | 1/32 | 8T | 16T | 1/2 | 1BAR | 2BAR |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Compases 4/4 | 16 | 8 | 4 | 2 | 5,333 | 2,667 | 32 | 64 | 128 |

### 2.5 Diferencia entre canciones, loops, secciones y patrones

| Concepto | Qué es | Dónde vive | Alcance / límite | Duración |
| --- | --- | --- | --- | --- |
| **Patrón** | Secuencia de steps de **una pista** (synth: hasta 4 notas/step; drums: 16 lanes/step) + micro/fill/locks de esa pista | Dentro de una pista de un FUN6 | Hasta 64 steps, LEN 1..64, DIV propia | Hasta 128 compases (64×2BAR) |
| **Loop** | Proyecto de trabajo completo: 4 pistas + globals + sonido + patrones | Objeto `id 0` del `.sloopsong`; autosave/working project | Un solo loop de trabajo en la FM-1 | Según pista más larga |
| **Sección A–D** | Proyecto completo guardado (4 pistas + globales) para el arreglo | Objetos `id 2..5`; slots 0..3; flash/RAM | Máximo 4 secciones | Su loop interno; en Song la duración la da `entry.bars` |
| **Canción** | Loop + secciones A–D + orden `arr_config_t` | Fichero `.sloopsong` (`format: "sloop-song"`, v1); en la FM-1 el orden se guarda en settings (`PER3`) | 1 canción en el dispositivo; hasta 16 entradas, 4 escenas | Hasta 1 024 compases (sin loop) |
| **Orden/arreglo** | Lista `{scene, bars}` con `count`, `loop` | `order` (36 B) en `.sloopsong`; bytes 48..83 de settings en la FM-1 | 1..16 entradas; bars 1..64; escenas existentes | — |

---

## 3. Especificación del formato `.sloopsong`

> **Comprobación directa:** `techno01.sloopsong` (5 376 B) es un JSON con claves
> `format, version, name, firmware, date, order, objects`; `order` decodifica a 36 bytes
> `[4,0,0,0,0,4,1,4,2,4,3,4,...]` (count=4, loop=0, entradas A/B/C/D de 4 compases);
> `objects` tiene un objeto `id 0` de `len 3816`. **No es binario, no está comprimido, no tiene
> cabecera mágica binaria global.**

### 3.1 Contenedor JSON (`sloop-song` v1)

Codificación: **JSON UTF-8**, sin compresión. El archivo se genera en `web/editor.html`:

```json
{
  "format": "sloop-song",
  "version": 1,
  "name": "Techno01",
  "firmware": "FELUCCA SLOOP 2.8.5",
  "date": "2026-12-29T14:29:57.474Z",
  "order": "<base64 de 36 bytes | null>",
  "objects": [
    { "id": 0, "len": 3816, "crc": 2476984695, "data": "<base64 de 3816 bytes>" },
    { "id": 2, "len": 3816, "crc": 123456789, "data": "<base64 opcional; crc ilustrativo>" }
  ]
}
```

| Campo | Tipo | Obligatorio | Rango / validación | Escritor / lector |
| --- | --- | --- | --- | --- |
| `format` | string | Sí | Debe ser exactamente `"sloop-song"` | `songCapture`; `songObjects` / `parseSloopSong` |
| `version` | number entero | Sí | `>= 1` (oficial y SloopHub); el escritor usa `1` | `SONGF.VERSION=1` |
| `name` | string | No (el escritor lo pone) | Editor lo recorta a 40 caracteres; SloopHub lo recorta a 120 al leer | `songCapture` |
| `firmware` | string | No | Texto libre (`info.version`, p. ej. `"FELUCCA SLOOP 2.8.5"`); SloopHub recorta a 80 | `songCapture` |
| `date` | string | No | ISO-8601 (`new Date().toISOString()`) | `songCapture` |
| `order` | string base64 o `null` | No | Si existe: **36 bytes exactos** (`arr_config_t`); SloopHub valida `count` 1..16, `loop` 0/1, `scene` 0..3, `bars` 1..64 | `songCapture` extrae bytes 48..83 de settings si `PER3`; `songLoad`/SloopHub |
| `objects` | array | Sí | No vacío; cada objeto con `id ∈ {0,2,3,4,5}`; `id 0` obligatorio; sin duplicados en SloopHub | `songCapture` / `songObjects` |
| `objects[].id` | number | Sí | `0` = loop; `2..5` = secciones A..D; `1` no se guarda | `SONGF.SECS` |
| `objects[].len` | number | Sí | `>=0`; debe igualar los bytes decodificados | CRC/len |
| `objects[].crc` | number uint32 | Sí | CRC-32 zlib (polinomio 0xEDB88320) de los bytes | `crc32()` editor / `st_crc32()` firmware |
| `objects[].data` | string base64 | Sí | Base64 estándar con `=`; **oficial**: `b64dec` ignora caracteres no válidos; **SloopHub**: base64 estricto | `b64enc`/`b64dec` |

- **Objetos:** `id 0` loop obligatorio; `id 2..5` secciones A–D (solo se exportan no vacías; al
  cargar, las ausentes se escriben como `0` bytes y se borran en el dispositivo). `id 1`
  (settings) **no se guarda como objeto**: solo se extrae de él el bloque de orden de 36 bytes
  (`order`) si la cabecera `PER3` (`0x50455233`) está en `settings[0..3]` y hay 48+36 bytes.
- **Opcionales y defaults:** si `order` falta o es `null`, `songLoad` **no toca** el orden actual del
  dispositivo y SloopHub deja `orderRaw=null` (sin secciones jugables). Si faltan `name`/`firmware`/
  `date`, SloopHub usa `''`. El editor oficial no usa `name/firmware/date` para validar.
- **Sin compresión ni checksum global:** no hay gzip/zlib, ni firma/hash del archivo completo; la
  integridad es por objeto (CRC-32) y dentro de cada FUN6 (FNV-1a). La base64 añade ~33 % de tamaño.

### 3.2 Proyecto FUN6 (binario, little-endian, 3 816 bytes)

Cabecera y estructura (`firmware/src/project.c:47-153`; constantes en `lib/sloopsong.ts:55-65`):

| Offset | Tamaño | Campo | Tipo | Notas |
| --- | --- | --- | --- | --- |
| 0 | 4 | `magic` | uint32 LE | `0x46554E36` (`"FUN6"`) |
| 4 | 4 | `size` | uint32 LE | Debe ser **3816** (`sizeof project_t`) |
| 8 | 64 | `g[32]` | int16 LE × 32 | Globales 0..31 (ver tabla siguiente) |
| 72 | 1 | `sel` | uint8 | Pista seleccionada 0..3 |
| 73 | 1 | `drdly` | uint8 | `G_DRDLY` (global 32) 0..127 |
| 74 | 2 | `rsv[2]` | uint8 × 2 | Textura 2.6 empaquetada (`rsv[0]=0x80|SRC|WHEN<<4|DUCK<<5|0x40`, `rsv[1]=RATE`; 0x40 indica guardado por 2.7+) |
| 76 | 4 × 934 | `t[4]` | `proj_trk_t` | 4 pistas (3 synth + drums); ver tabla |
| 3 812 | 4 | `sum` | uint32 LE | **FNV-1a 32** de los primeros 3 812 bytes (`proj_hash`, offset `0x811C9DC5`, primo `16777619`) |

**Pista `proj_trk_t` (934 bytes, offset local):**

| Offset local | Tamaño | Campo | Tipo | Notas |
| --- | --- | --- | --- | --- |
| 0 | 106 | `p[53]` | int16 LE × 53 | `P_LEVEL`(0) .. `P_VLEAD`(52) — ver Apéndice A |
| 106 | 16 | `e[8]` | int16 LE × 8 | `P_E0..P_E7` (ids 63..70): parámetros de edición del motor; en drums `e[0]` = kit (`P_E0`) y `e[1..7]` = TUNE/DECAY empaquetados |
| 122 | 10 | `x[10]` | uint8 × 10 | `P_ITYPE..P_LPOL` (ids 53..62; 2.6); se guardan sin signo 0..127/255 y se clamp al aplicar |
| 132 | 1 | `engine` | uint8 | 0..11 (pista 4 ignora; puede ser 0) |
| 133 | 1 | `preset` | uint8 | Índice de fábrica; `0xFF` = sonido de otro firmware (legacy) |
| 134 | 640 | `step[64]` o `dstep[64]` | struct × 64 | 10 bytes por step (ver abajo) |
| 774 | 64 | `mf[64]` | uint8 × 64 | bits 0..5: nudge en complemento a dos (−32..31); bits 6..7: fill `0` normal, `1` solo fill, `2` nunca fill (`3` se trata como `0`) |
| 838 | 96 | `lock[24]` | `plock_t` × 24 | `{step uint8, param uint8, val int16 LE}`; `step=0xFF` = libre |

**Step synth `step_t` (10 bytes):**

| Offset | Tamaño | Campo | Valores |
| --- | --- | --- | --- |
| 0 | 4 | `note[4]` | Notas MIDI 0..127; sólo las `n` primeras son válidas (`proj_apply` enmascara `&127`) |
| 4 | 1 | `n` | 0..4 notas en uso (0 = vacío) |
| 5 | 1 | `time` | 0 = NOTE, 1 = TIE, 2 = REST |
| 6 | 1 | `flags` | bit 0 `SF_ACCENT`, bit 1 `SF_SLIDE`, bit 2 libre, bits 3..6 `SF_CONT0..3` (continuar nota k), bit 7 `SF_LEG` |
| 7 | 1 | `vel` | 0..127 (base de velocity; 0 → 96; acento → 127; `proj_apply` hace `&127`) |
| 8 | 1 | `lvl` | 2 bits por nota (k: bits `2k..2k+1`): 0 normal, 1 ghost=42, 2 soft=72, 3 hard=127 |
| 9 | 1 | `rat` | 2 bits por nota: golpes = valor+1 (1..4) |

**Step de batería `dstep_t` (10 bytes, unión con `step_t`):** `on[2]` (uint8 ×2, máscara de 16
lanes little-endian: lane `l` → byte `l>>3`, bit `l&7`), `lvl[4]` (2 bits por lane: byte `l>>2`,
bits `(l&3)*2`), `rat[4]` (2 bits por lane). Sonidos y notas GM en Apéndice C.

**Globales del proyecto (32 int16 + `drdly`):**

| Índice | ID | Nombre | Rango | Defecto | Notas |
| --- | --- | --- | --- | --- | --- |
| 0 | `G_BPM` | BPM | 40..240 | 90 | Único para toda la canción |
| 1 | `G_SWING` | SWING | 0..100 | 0 | Global + `P_SSWING` |
| 2 | `G_CLOCK` | CLICK | 0..2 | 0 | OFF/REC/ON |
| 3 | `G_TUNE` | TUNE | −50..50 | 0 | Afinación global |
| 4 | `G_DTIME` | TIME | 0..8 | 1 | Tiempo de delay (N_DLY) |
| 5 | `G_DFDBK` | FDBK | 0..120 | 60 | Feedback delay |
| 6 | `G_DCOLOR` | COLR | 0..127 | 70 | Color delay |
| 7 | `G_DMIX` | MIX | 0..127 | 90 | Mezcla delay |
| 8 | `G_RSIZE` | SIZE | 0..127 | 90 | Reverb size |
| 9 | `G_RDAMP` | DAMP | 0..127 | 60 | Reverb damp |
| 10 | `G_CRATE` | CRT | 0..127 | 40 | Chorus rate |
| 11 | `G_CDEPTH` | CDP | 0..127 | 60 | Chorus depth |
| 12 | `G_MIDI` | OUT | 0..1 | 0 | **Ajuste de dispositivo** (no se aplica en load; guardado en proyectos por compatibilidad) |
| 13 | `G_SYNC` | SYNC | 0..2 | 0 | **Ajuste de dispositivo** |
| 14 | `G_ROUTE` | IN | 0..17 | 0 | **Ajuste de dispositivo** |
| 15 | `G_INFO` | CPU | 0..0 | 0 | En FUN6 guarda `G_TXMOVE` (textura) |
| 16 | `G_SLOT` | SECT | 1..4 | 1 | UI |
| 17 | `G_NAME` | NAME | 0..0 | 0 | UI |
| 18 | `G_LOAD` | LOAD | 0..1 | 0 | UI |
| 19 | `G_SAVE` | SAVE | 0..1 | 0 | En FUN6 drums guarda `0x5400|sum` de TUNE/DECAY |
| 20 | `G_ENGSEL` | ENG | 0..11 | 0 | UI |
| 21 | `G_ENGGO` | SET | 0..1 | 0 | UI |
| 22 | `G_CLRSEQ` | CLRSQ | 0..1 | 0 | UI |
| 23 | `G_INITSND` | INIT | 0..1 | 0 | UI |
| 24 | `G_DRCH` | CH4 | 0..16 | 10 | **Ajuste de dispositivo**; en FUN6 guarda textura `LVL|(TONE+64)<<7` |
| 25 | `G_DRLVL` | LVL (drums) | 0..127 | 100 | Se aplica en load y en Song |
| 26 | `G_DRREV` | REV (drums) | 0..127 | 16 | Se aplica en load y en Song |
| 27 | `G_DUST` | DUST | 0..127 | 0 | Master |
| 28 | `G_DUCK` | DUCK | 0..127 | 0 | Master |
| 29 | `G_FILT` | FILT | −64..63 | 0 | DJ filter |
| 30 | `G_ROLL` | ROLL | 0..4 | 1 | Repeat rate |
| 31 | `G_NEWPRJ` | NEW | 0..1 | 0 | UI |
| 32 (byte `drdly`) | `G_DRDLY` | DLY (drums) | 0..127 | 0 | Se aplica en load y en Song |
| 33..43 | `G_CH1..G_TXDUCK` | MIDI/textura | ver Apéndice A | — | **No se guardan en FUN6** (excepto textura empaquetada en `rsv`/`G_DRCH`/`G_INFO`); `G_CH1..3=1,2,3`, `G_CHOTH=0`, `G_TXSRC=OFF`, `G_TXLVL=64`, `G_TXTONE=0`, `G_TXMOVE=40`, `G_TXRATE=2`, `G_TXWHEN=0`, `G_TXDUCK=0` |
| 44..49 | `G_BEND, G_FXCH, G_DRMAP, G_RMCH, G_CLKOUT, G_FXFADE` | Ajustes de dispositivo | ver Apéndice A | — | No se guardan en FUN6 |

> **Textura 2.6 en el proyecto:** `proj_tx_put` (project.c:396-415) empaqueta `G_TXSRC (4 bits)`,
> `G_TXWHEN` (bit 4), `G_TXDUCK` (bit 5) y flags `0x80|0x40` en `rsv[0]`; `G_TXRATE` en `rsv[1]`;
> `G_TXLVL` (bits 0..6) y `G_TXTONE+64` (bits 7..13) en `g[G_DRCH]`; `G_TXMOVE` en `g[G_INFO]`.
> Sin el flag `0x80` (proyecto anterior) se usan los defaults OFF/0. `proj_tx_get` lo deshace al
> aplicar. `drum_tw_put/get` (project.c:432-457) empaqueta 16×7 bits de TUNE/DECAY en `e[1..7]` de la
> pista 4 y escribe `g[G_SAVE]=0x5400|sum`.

### 3.3 Versiones del formato y compatibilidad

**Contenedor:** `format: "sloop-song"`, `version: 1`; introducido en SLOOP 2.7; 2.8.x no cambia el
contenedor ni FUN6 (2.8.5 solo añade reconocimiento de flash UC25HQ80). El editor acepta
`version >= 1`; SloopHub también exige entero ≥1. No hay campo de versión de firmware obligatorio
(`firmware` es informativo).

**Proyecto FUN (formatos históricos):**

| Magic | Bytes LE | Versión | Tamaño | Cambios principales | Lectura 2.8.5 |
| --- | --- | --- | --- | --- | --- |
| `FUN1` | `31 4E 55 46` | 1 | 688 | 1 instrumento, 27 globales, 53 params | `proj_from_v1` → carga en pista 1 |
| `FUN2` | `32 4E 55 46` | 2 | 2 552 | 4 pistas, 53 params, steps de 8 B | `proj_from_v2` |
| `FUN3` | `33 4E 55 46` | 3 | 2 584 | SLOOP 1.x: 57 params, swing ×0.8, drums por notas | `proj_from_v3` |
| `FUN4` | `34 4E 55 46` | 4 | 3 112 | SLOOP 2.0–2.3: 58 params, steps 10 B con lvl/rat, 16 lanes | `proj_from_v4` |
| `FUN5` | `35 4E 55 46` | 5 | 3 840 | SLOOP 2.4–2.5: + micro, locks, fill, `P_TFLT`; 61 params | `proj_from_v5` |
| **`FUN6`** | `36 4E 55 46` | **6** | **3 816** | **SLOOP 2.6+ (escritura actual): + 10 params 2.6 en bytes, nudge+fill en `mf`; 71 params totales** | `proj_ok` directo / `proj_import` |

`proj_import` (`project.c:380-389`) intenta FUN6 exacto (con `proj_ok`: magic+size+FNV) y si no,
convierte FUN5→FUN6, FUN4, FUN3, FUN2, FUN1 en ese orden; los parámetros/bloques nuevos toman
defaults y los locks se reubican. El editor (`bkProjFormat`) deduce la versión del byte 0 del magic
(`'1'..'6'`), y `songLoad` rechaza (`bkNewer`) si el formato más nuevo del archivo > formato del
dispositivo (`bkDevFormat`: `pcount>=71`→6, `>=61`→5, si no 4). SloopHub **solo admite FUN6** y
rechaza FUN1–FUN5 con 422 `UNSUPPORTED_PROJECT` (no implementa la conversión).

### 3.4 Representación de instrumentos, presets, batería y samples (resumen)

- **Motor/preset:** `engine` 0..11 en pista synth; `preset` índice de fábrica; **todos** los
  parámetros están en el FUN6, por lo que el sonido no depende del banco de presets. En FM6,
  `P_E7` es el índice `PTCH` 0..34 (F1–F8 en WASM; B1–B27 en flash → externo si ≥8).
- **Batería:** pista 3 (`dstep_t`), kit en `P_E0` (0..45), tune/decay en `e[1..7]` + `g[G_SAVE]`.
- **Samples:** el FUN6 solo referencia los sets internos 0..7 o `USR1..4` (8..11) en `P_E0` de
  SAMPLE/GRAIN o kit USR/`USR3+4`; los datos de sample **no** están en `.sloopsong`.
- **Param locks:** `lock[24]`; sólo parámetros de sonido; el valor es int16 LE y se clamp al rango
  al aplicar (`proj_apply`).
- **Parámetros:** `p[0..52]` + `x[0..9]` + `e[0..7]` cubren `P_COUNT=71`; rangos/defaults en
  Apéndice A. `P_COUNT=71` en 2.8.5 (P_LEVEL..P_E7).
- **Ejemplo estructural mínimo:** ver §3.1 y el FUN6 decodificado de `techno01` (BPM 132, 4 pistas,
  loop sin secciones, `order` con 4 entradas A/B/C/D de 4 compases aunque solo exista el loop:
  SloopHub marca `sectionsPlayable=false` porque faltan objetos 2..5).

### 3.5 Integridad, compresión y validación de archivos corruptos/incompatibles

- **Compresión:** no existe (ni en JSON ni en FUN6). El único “empaquetado” son base64 y los campos
  empaquetados de texto/`mf`/locks (no compresión).
- **Checksums:** CRC-32 zlib por objeto (`crc32`, editor `crc32` línea 1842; firmware `st_crc32`) +
  FNV-1a 32 dentro de cada FUN6 (`sum` últimos 4 bytes) + CRC/CRC de cabecera en flash (protocolo
  de backup). **No hay** checksum del JSON completo ni firma criptográfica.
- **Validación oficial (`songObjects`, editor:2694-2707):**
  - `format === "sloop-song"`, `version >= 1`, `Array.isArray(objects)`.
  - Cada objeto: `id ∈ {0,2,3,4,5}`, `b64dec(data)` (leniente, ignora caracteres no base64),
    `d.length === len`, `crc32(d) === crc >>> 0`.
  - `m.has(0)` (loop obligatorio); `order` si existe mide 36 bytes (no valida su contenido en
    `songObjects`; `ARR.valid` se usa en la UI/mock y `songLoad` sólo escribe el orden si el
    settings del dispositivo tiene `PER3`).
  - Duplicados: `Map.set` deja el último; no rechaza `version > 1`.
  - El **dispositivo** valida al restaurar: `project_restore` → `proj_import` exige FUN6 válido o
    convierte FUN1–5; `settings_restore` valida `PER3`, `arr_valid` y panel; devuelve `rc=2` si un
    objeto no es válido, `rc=3` si está sonando.
- **Validación SloopHub (`parseSloopSong`, `lib/sloopsong.ts:297-420`):**
  - Tamaño ≤ 24 MiB (`MAX_FILE_BYTES`), JSON válido, `format` exacto, `version` entero ≥1,
    `objects` no vacío; ids permitidos `{0,2,3,4,5}`, **sin duplicados**; `len` entero ≥0; `crc`
    uint32; **base64 estricto** (`BASE64_RE`), `len` = bytes reales, `crc32` coincide; objeto 0
    obligatorio; `order` si existe: 36 bytes y `parseOrder` valida count/loop/escena/bars; cada
    objeto `2..5` debe ser FUN6 válido (`magic`, `size`, FNV-1a, BPM 40..240); objeto 0 idem.
    No rechaza campos JSON extra (documentado en `.ai/review.md` Ronda 26).
  - Errores propios con `status`/`code` (`INVALID_JSON`, `INVALID_FORMAT`, `INVALID_VERSION`,
    `INVALID_OBJECT_ID`, `DUPLICATE_OBJECT`, `INVALID_LEN`, `INVALID_CRC`, `LEN_MISMATCH`,
    `CRC_MISMATCH`, `MISSING_PROJECT`, `INVALID_SECTION`, `UNSUPPORTED_PROJECT`,
    `PROJECT_CHECKSUM_MISMATCH`, `INVALID_BPM`, `INVALID_ORDER`…). En subida se convierte a 422/400
    y se guarda el archivo original byte a byte tras validar (límite de subida 6 MB).
- **Diferencia de comportamiento ante corruptos:** un archivo con CRC malo es rechazado por ambos
  (editor y SloopHub); un FUN5 válido es aceptado por el editor (y convertido por el dispositivo),
  pero rechazado por SloopHub; un objeto duplicado o base64 con basura es aceptado por el editor
  (último gana / limpieza) y rechazado por SloopHub; un `order` con escena inexistente es aceptado
  por el editor (y luego `arr_valid` falla al cargar en settings), rechazado/avisado por SloopHub
  (valida 0..3 pero `sectionsPlayable` comprueba que las secciones existan en el archivo).

### 3.6 Serialización/deserialización: funciones exactas

| Lado | Función / constante | Archivo | Papel |
| --- | --- | --- | --- |
| Editor oficial | `SONGF` (`FORMAT`, `VERSION=1`, `SECS=[2,3,4,5]`, `ORDER_OFF=48`, `ORDER_LEN=36`, `PER3`) | `web/editor.html:2649` | Constantes del contenedor y del orden |
| Editor oficial | `songOrderOk(b)` | `web/editor.html:2650` | Comprueba `PER3` y longitud ≥84 en settings |
| Editor oficial | `bkReadObj(rq, it)` / `bkWriteObj(rq,id,d)` | `web/editor.html:2652-2676` | Lee/escribe un objeto backup por USB (chunks 256 B, CRC, commit) |
| Editor oficial | `songCapture(rq, info, name)` | `web/editor.html:2677-2693` | Exporta: `BK_LIST`, filtra ids 0,1,2..5 con `len`, lee objetos, extrae `order` de id 1, base64+CRC, arma JSON `sloop-song` v1 |
| Editor oficial | `songObjects(file)` | `web/editor.html:2694-2707` | Valida y decodifica el JSON a `Map id→bytes` + `order` |
| Editor oficial | `songLoad(rq, file)` / `songLoadUI` | `web/editor.html:2709-2726`, `9772-9798` | Comprueba formato vs `bkDevFormat(info)`, escribe secciones 2..5 (vacías = 0 B), loop 0, y orden en settings si existe |
| Editor oficial | `backupCapture` / `backupRestore` | `web/editor.html:2420-...`, `2510-...` | Backup completo (`sloop-backup`) con objetos 0..11 y 32..35; no es `.sloopsong` |
| Firmware | `proj_capture` / `proj_apply` / `proj_import` / `proj_ok` / `proj_hash` / `proj_sum` | `firmware/src/project.c:155-164,380-535,460-487` | Genera proyecto FUN6 desde estado vivo, lo aplica, lo importa/valida/convierte, FNV-1a |
| Firmware | `proj_tx_put` / `proj_tx_get`, `drum_tw_put` / `drum_tw_get` | `project.c:396-457` | Empaqueta/desempaqueta textura y tune/decay en campos del FUN6 |
| Firmware | `project_save` / `project_load` / `project_restore` / `project_apply` | `project.c:583-700,1040-1085` | Slots A–D, restauración por backups, aplicación al estado |
| Firmware | `project_restore(slot, raw, n)` | `project.c:1076-1099` | Valida backup: `proj_import`, rechaza si suena, escribe flash/slot |
| Firmware | `st_save` / `st_load` / `st_current` / `st_crc32` | `storage.c` | Persistencia A/B, CRC-32, cabecera `FELU` |
| Firmware | `arr_valid` / `arr_begin` / `arr_next` / `arr_elapse` | `firmware/src/arranger.h` | Valida/reproduce el orden de 36 B |
| Firmware | `arrangement_apply(scene)` / `section_bars` | `firmware/src/arranger_scene.c` | Aplica sección en modo Song (all=0) |
| Firmware | `editor.c` `ED_BK_IDS`, `ED_BK_LIST/GET/PUT`, `ed_bk_commit` | `firmware/src/editor.c:469-...` | Expone objetos backup (0,1,2..5,6..11,32..35) y restaura |
| SloopHub | `parseSloopSong` / `parseFun6` / `decodeProject` / `parseOrder` | `lib/sloopsong.ts:297-420,432-493,668-860` | Parser isomorfo estricto (contenedor + FUN6 + secciones + orden) |
| SloopHub | `decodeTrack` / `decodeSynthStep` / `decodeDrumStep` / `crc32` / `fnv1a32` | `lib/sloopsong.ts:495-...` | Decodificación de campos y checksums |
| SloopHub | `buildWorkletState` / `buildSectionState` / `buildSongEntryState` | `lib/sloop/snapshot.ts` | Estado para el motor WASM (loop/sección/entrada Song) |
| SloopHub | `fetchSloopSong` | `lib/sloop/song-source.ts` | Descarga y parseo en cliente |

**Nota clave:** el firmware **no genera ni interpreta directamente** el contenedor JSON `.sloopsong`;
solo expone los objetos binarios por el protocolo de backup (`BK_LIST/GET/PUT`) y valida/restaura
FUN6 o convierte FUN1–5 con `proj_import`. La construcción/lectura del JSON `sloop-song` y la
extracción/inserción de los 36 bytes de `order` desde/hacia el objeto 1 (settings) se hace en
`web/editor.html` (`songCapture`, `songObjects`, `songLoad`). En SloopHub, `lib/sloopsong.ts` los
interpreta directamente sin hardware; `lib/sloop/snapshot.ts` y el WASM cubren la reproducción.

```mermaid
sequenceDiagram
  participant FM as FM-1 (firmware)
  participant ED as Editor oficial (web/editor.html)
  participant FS as Fichero .sloopsong
  participant SH as SloopHub
  FM->>ED: BK_LIST (objetos 0,1,2..5,6..11,32..35)
  ED->>FM: BK_GET(id, off, 256) por objeto
  FM-->>ED: bytes + CRC-32
  ED->>ED: songCapture: extrae order (bytes 48..83 de id 1 si PER3), base64 + len + crc
  ED->>FS: JSON sloop-song v1
  FS->>ED: songObjects: valida format/version/ids/len/crc/objeto 0/order 36 B
  ED->>FM: BK_PUT secciones 2..5 (vacías = 0 B), loop 0, order en settings
  FM->>FM: project_restore → proj_import (FUN6 o conversión FUN1..5) → flash
  FS->>SH: parseSloopSong: JSON estricto + CRC + FUN6 FNV + order + secciones
  SH->>SH: buildWorkletState / buildSongEntryState → WASM
```

### 3.7 Compatibilidad con firmware 2.8.5 y versiones

- **2.8.5 = tag/commit fijado**; el WASM publicado en `docs/webapp/editor/sloop-preview.wasm` se
  compila del mismo árbol (`tools/build_preview.py`, `firmware/host/preview.c`), 12 motores, sin
  SLICE, 44,1 kHz. 2.8.x no cambia formato de canción ni FUN6 (2.8.5 solo añade detección de flash
  UC25HQ80; 2.8.4/2.8.3 son correcciones de audio/MIDI/UI).
- **`.sloopsong` requiere 2.7+** (el orden y la exportación como archivo se añadieron en 2.7);
  **FUN6 existe desde 2.6**. Un `.sloopsong` con FUN6 no carga en firmware ≤2.5 (allí el proyecto
  máximo es FUN5; el editor lo rechaza si `bkDevFormat < 6`). Firmware 2.8.5 lee FUN1..FUN6.
- **SloopHub** acepta solo `sloop-song` v1 con FUN6 en objeto 0/secciones; rechaza FUN1–5; no
  convierte. El reproductor usa el WASM de 2.8.5, por lo que reproduce lo que el firmware 2.8.5
  acepta (salvo recursos externos y la limitación H4 de textura).

---

## 4. Importación y exportación MIDI del editor oficial

Bloque exacto: `web/editor.html` líneas **4044-4121** (`ROLL`), **4124-4269** (`SMF`), interfaz en
**6875-6960** (`midiExport`, `renderMidiPrev`, `midiImport`, input `#midifile`). No usa librerías
externas.

### 4.1 Formatos admitidos y parser (`SMF.read`)

- **Entrada de fichero:** `<input type="file" accept=".mid,.midi,audio/midi">`; lee `ArrayBuffer` y
  llama `SMF.read(new Uint8Array(...))`. No admite RIFF/RMID, MIDI 2.0 (UMP) ni `.kar` con
  estructura no-SMF; un archivo sin `MThd` lanza `not a MIDI file`. Un SMF con `MThd` y pista
  corrupta puede leerse parcialmente (no valida `MTrk` length > bytes; usa `Math.min`).
- **Comprobaciones del parser:** `d.length >= 14` y `str(0)==="MThd"`; lee `format` (no lo valida:
  **0, 1 y 2 pasan**), `ntrk`, `div`; si `div & 0x8000` lanza **`SMPTE time is not supported`**;
  salta `u32(4)` bytes de cabecera (`o = 8 + u32(4)`).
- **Recorrido de chunks:** para `k < ntrk`: si `str(o)!=="MTrk"` salta el chunk (`o += 8+len`,
  `k--`); si es `MTrk`, `end=min(d.length, o+8+u32(o+4))`, parsea desde `o+8` hasta `end`, y al
  terminar `o=end`. No usa el contador de eventos del chunk; se detiene en `p >= end` o fin de
  datos.
- **VLQ:** acumula 7 bits mientras bit 7; no valida desbordamiento ni longitud máxima; delta `t`
  puede crecer sin límite práctico (entero JS).
- **Running status:** si el byte `<0x80` reutiliza el último status (`run`); los meta/SysEx no
  borran `run`; los status de canal fijan `run`.
- **Eventos MIDI procesados / ignorados:**

| Evento | Tratamiento en `SMF.read` |
| --- | --- |
| Note On `0x9n` con velocity > 0 | Crea nota `{t, dur:0, key:a, vel:b, ch}` en cola FIFO por `(ch,key)` |
| Note Off `0x8n` o Note On con velocity 0 | Cierra la **primera** nota FIFO de `(ch,key)`; `dur = max(1, t - n.t)`; si no hay nota, se ignora |
| Running status | Soportado (cualquier mensaje de canal) |
| Set Tempo `FF 51 03` | Sólo el **primero** del archivo (`if (!bpm)`), en cualquier pista/canal; `bpm = 60000000/us`; se redondea al entero al devolver; si no hay, **120** |
| Track Name `FF 03` | Primer nombre de cada pista (ASCII imprimible 0x20–0x7E, resto eliminado) |
| Otros meta (`FF xx`) | Ignorados (se salta su longitud); incluye Time Signature `FF 58`, Key Signature, End of Track `FF 2F`, markers, etc. |
| SysEx `F0` / `F7` | Ignorados (se salta `vlq` longitud + payload) |
| Program Change `0xCn`, Channel Pressure `0xDn` | Parseados (1 byte de dato) y **ignorados** (no hay mapeo de instrumentos GM) |
| CC `0xBn`, Poly Aftertouch `0xAn`, Pitch Bend `0xEn` | Parseados (2 bytes de dato) y **ignorados** |
| Cualquier otro chunk no `MTrk` | Saltado por longitud |
| Nota sin Note Off | Se cierra al final de la pista: `dur = max(1, t_end - n.t)` (donde `t_end` es el último tiempo acumulado) |

- **Resultado:** `{format, ppq: div || 96, bpm: Math.round(bpm || 120), tracks: [{name, notes:[{t,dur,key,vel,ch}]}]}`;
  notas ordenadas por `t` y `key`. `SMF.PPQ = 96`; si `div==0` usa 96. La pista puede tener notas de
  varios canales (`ch` 0..15) pero el campo `ch` se guarda solo informativamente.

### 4.2 Separación por pistas y canales

- **Pistas:** se separa por chunks `MTrk`; la UI (`renderMidiPrev`) lista sólo las pistas con
  `notes.length > 0` como «`n`: nombre (N notas)». El usuario elige **una** pista y se importa
  **sólo esa** en la pista seleccionada del dispositivo (`dev.sel`), sustituyendo su patrón.
- **Canales:** **no** se separan. `SMF.toSteps` ignora `n.ch`: todas las notas de la pista MIDI
  elegida se agrupan por step y comparten límite de 4 notas, duplicados y acorde. Un archivo Type 0
  con melodía+bajo+batería en canales distintos se mezcla en una sola pista si se importa ahí; hay
  que exportar/separar previamente por pista (Type 1) o elegir el destino batería para el canal 10
  (aunque el importador no comprueba `ch===9`: es el **tipo de pista destino** `isDrum()` el que
  activa el mapeo GM de batería; las notas de canal 10 en una pista synth se importan como notas
  normales).
- **Formato Type 0/1/2:** `read` acepta los tres sin distinguirlos; Type 1 es el único que separa
  canciones por pista naturalmente; Type 2 se trata igual que Type 1 (cada `MTrk` se lista por
  separado, sin semántica de patrones independientes); Type 0 tiene una sola pista con todos los
  canales mezclados. El campo `format` devuelto no se usa para nada más.

### 4.3 BPM, cambios de tempo, métrica

- **Detección de BPM:** primer `Set Tempo` encontrado al recorrer las pistas en orden de archivo;
  si hay varios, **gana el primero** (aunque otra pista tenga otro tempo antes en ticks); si no hay,
  120; se redondea a entero (`Math.round`). **No se aplica al proyecto**: `midiImport` no toca
  `G_BPM`; `SMF.bpm` no se usa en `toSteps` ni en `midiImport`. La rejilla de importación depende
  **solo de ticks, PPQ y DIV de la pista**.
- **Cambios de tempo:** ignorados después del primero; no hay mapa de tempo. Si el MIDI cambia de
  tempo a mitad, la importación asume un tempo constante (las posiciones en ticks se mapean a
  steps sin compensar).
- **Métrica:** `FF 58` se ignora; la importación asume **4/4** (DIV_PER_BAR = steps por compás de
  4/4); la exportación escribe `FF 58 04 04 02 24 08` (4/4, 24 clocks, 8 32avos). No hay soporte
  de otros compases.

### 4.4 Cuantización, ticks→steps y redondeo

- **PPQ:** se lee la división del `MThd` (si `div==0`, 96); no se valida rango. `stepTicks(div, ppq)`
  = **`Math.round(ppq * 4 / DIV_PER_BAR[div])`**; `DIV_PER_BAR = [4,8,16,32,12,24,2,1,0.5]` según la
  DIV de la pista destino (`curDiv()` = `P_SDIV` actual).
- **Ticks por step (PPQ 96):** 1/4:96, 1/8:48, 1/16:24, 1/32:12, 8T:32, 16T:16, 1/2:192, 1BAR:384,
  2BAR:768. Para PPQ arbitrario: `ppq*4/stepsPerBar`.
- **Algoritmo `SMF.toSteps(notes, ppq, div, nstep=64, drum=false)`** (`editor.html:4226-4268`):
  1. `tk = ppq*4 / DIV_PER_BAR[div]` (float).
  2. Para cada nota: `pos = n.t / tk`; **`i = Math.round(pos)`** (JavaScript: .5 hacia +∞);
     si `|pos − i| > 0.25` incrementa `rep.moved` (aviso «se mueven N notas»).
  3. Si `i >= nstep` → `rep.dropped++` y se descarta. (No comprueba `i<0`; `t` no es negativo en
     SMF normal).
  4. Agrupa por `i`; `end = max(i+1, Math.round((n.t+n.dur)/tk))` (fin redondeado, duración mínima
     1 step).
  5. **Rama batería (`drum=true`):** crea `dstep` de `nstep` vacíos; para cada nota en el step:
     `lane = laneOf(key)`; si la lane ya está activa en ese step → `rep.merged++` (se ignora);
     si no, activa bit y fija `lvl[lane] = levelOf(vel)`; `last=max(last,i)`;
     `rep.steps=last+1; len=max(1,last+1)`. Sin duración/ties (one-shots).
  6. **Rama synth:** `steps` de `nstep` rellenos con `ROLL.rest()`; ordena inicios; para cada
     inicio `i`:
     - deduplica por `key` (misma nota en el mismo step → `rep.merged++`, se conserva la primera);
     - si quedan >4 notas → ordena por `vel` descendente, **conserva las 4 más fuertes**,
       `rep.chordCut += sobrantes`; luego ordena las conservadas por `key` ascendente;
     - `vel = Math.max(vel de las conservadas)` (un único velocity por step);
     - `end = min(nstep, max(end de las notas))`;
     - `next = siguiente start step` (o `nstep`); si `end > next` → `rep.overlap++` y **recorta
       `end = next`** (el acorde nunca pisa el siguiente);
     - escribe `{n: list.length, notes: claves + ceros, time:0, flags:0, vel, lvl:0, rat:0}` y
       rellena `j=i+1..end-1` con `ROLL.tie()` (`time=1`); `last=max(last,end-1)`;
     - `rep.steps=last+1; len=max(1,last+1)`.
  7. Devuelve `{steps|dsteps, len, report:{notes,steps,moved,chordCut,overlap,dropped,merged}}`.
- **Redondeo:** `Math.round` para posición y fin; umbral de aviso `moved` = >1/4 de step; no hay
  cuantización configurable ni swing/micro automáticos; las notas que caen en el mismo step forman
  un acorde de duración común. `rep.steps`/`len` son el último step con contenido +1 (mínimo 1).
- **Duración y ties:** una nota que empieza en `i` y termina en `end` ocupa `end−i` steps: NOTE en
  `i` + TIE en `i+1..end−1`. Todas las notas del acorde comparten duración; la duración se trunca
  al siguiente acorde y al step 64.
- **Notas superpuestas/duplicadas:** en el parser MIDI, mismo `(canal,nota)` solapada usa cola FIFO
  (la primera Note Off cierra la nota más antigua); en `toSteps`, mismo key en mismo step se
  deduplica; acordes solapados se recortan; acordes >4 pierden las notas más suaves; notas >64 se
  descartan.
- **Polifonía:** el importador solo impone **4 notas por step**; no simula el presupuesto global de
  8 voces ni los topes por motor: un patrón con acordes de 4 notas en varias pistas puede exceder
  las 8 voces al reproducir (el motor robará voces según `voice.c`).

### 4.5 Mapeo de batería General MIDI y velocity

- **`SMF.laneOf(key)`** (`editor.html:4221`) replica `drums.c lane_of_note`:
  `key < 35 → lane 0 (KICK)`; `key > 81 → lane 13 (SHAKER)`; `35..81 → LANE_OF_GM[key−35]`.
  La tabla `LANE_OF_GM` (47 valores, `editor.html:4213-4220` y `drums.c:93-100`) es:

| Nota GM | 35 | 36 | 37 | 38 | 39 | 40 | 41 | 42 | 43 | 44 | 45 | 46 | 47 | 48 | 49 | 50 | 51 | 52 | 53 | 54 | 55 | 56 | 57 | 58 | 59 | 60 | 61 | 62 | 63 | 64 | 65 | 66 | 67 | 68 | 69 | 70 | 71 | 72 | 73 | 74 | 75 | 76 | 77 | 78 | 79 | 80 | 81 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Lane | 1 | 0 | 7 | 2 | 3 | 8 | 9 | 4 | 9 | 6 | 9 | 5 | 10 | 10 | 11 | 10 | 12 | 11 | 12 | 13 | 11 | 15 | 11 | 13 | 12 | 14 | 14 | 14 | 14 | 14 | 14 | 14 | 15 | 15 | 13 | 13 | 15 | 15 | 13 | 13 | 7 | 7 | 7 | 14 | 14 | 15 | 15 |

  (Lanes: 0 KICK, 1 KICK 2, 2 SNARE, 3 CLAP, 4 HAT, 5 OPEN HAT, 6 PEDAL, 7 RIM, 8 SNARE 2, 9 LOW TOM,
  10 HI TOM, 11 CRASH, 12 RIDE, 13 SHAKER, 14 CONGA, 15 COWBELL. `DRUM_LANES` en `editor.html:1343`.)
- **Velocity → nivel (import):** `levelOf(vel)` == `drums.c vel_lvl`:
  `<56 → LV_GHOST (1)`, `<88 → LV_SOFT (2)`, `<116 → LV_NORM (0)`, `>=116 → LV_HARD (3)`.
  `array bounds`: velocidades MIDI 1..127; un Note On con vel 0 es Note Off.
- **Export batería (`fromDrums`):** para cada lane activa emite una nota GM `DRUM_LANES[l][0]` con
  `t=i*tk`, duración `max(1, tk>>2)` (un cuarto de step), velocity `V=[100,42,72,127][lvl]`
  (normal 100, ghost 42, soft 72, hard 127). **Ignora `rat`** (ratchets), `micro`, `fill`, `locks`.
- **Velocity synth (import/export):** ver §4.6.

### 4.6 Velocity synth y niveles

- **Import (`toSteps`):** todas las notas de un acorde se resumen en **un** `vel` de step = máximo
  de velocidades del acorde; `lvl=0` para todas; `flags=0`; `rat=0`. Se pierde la diferencia de
  velocity entre notas del acorde y el acento como flag (si el máximo es 127, `vel=127`).
- **Export (`fromSteps`):** `base = (flags & SF_ACCENT) ? 127 : (vel || 96)`; para cada nota k:
  `lv = (s.lvl >> (2k)) & 3`; velocity = `[0,42,72,127][lv]` si `lv != 0`, si no `base`.
  (Es decir: normal usa el vel del step/acento; ghost=42, soft=72, hard=127.)
- **Round-trip:** una nota normal con vel 50 se exporta 50 (o 127 si acento) y al reimportar
  `levelOf(50)=GHOST`, perdiendo «normal 50»; un acorde con notas 100 y 60 exporta 100 y 60, pero
  al importar deja un solo vel 100 y `lvl=0`; un ghost 42 reimporta ghost, soft 72 soft, hard 127
  hard. Evidencia del script: `fromSteps` con acento+lvl ghost/soft → `vel 42/72`, `dur=71` para 3
  steps a PPQ 96 DIV 1/16 (3×24−1), y `SMF.read(SMF.write(...))` conserva 132 BPM y las notas.

### 4.7 Límites y descartes del importador (resumen)

- **4 notas máximo por step synth** (`chordCut`); se conservan las 4 de mayor `vel` y se ordenan
  por altura.
- **Step máximo = `nstep` = 64** (`dev.info.nstep` del dispositivo; 2.8.5 = 64): notas con
  `round(t/tk) >= 64` se descartan (`dropped`); duraciones se recortan a 64.
- **Solapes:** acordes que se prolongan más allá del siguiente acorde se recortan (`overlap`);
  mismo key duplicado en el mismo step se fusiona (`merged`); en batería, misma lane en el mismo
  step se fusiona (`merged`).
- **Batería:** 16 lanes; no hay límite de duración; los golpes fuera de 35..81 se pliegan a
  lane 0/13; no se importan ratchets (los golpes repetidos en steps distintos no se convierten en
  ratchet; si caen en el mismo step, la lane se fusiona).
- **Resto de la pista:** `midiImport` reemplaza **todos los 64 steps** de la pista seleccionada
  (`writeSteps`/`DRUM_STEP` para 0..63) con el resultado (los steps no usados quedan REST/empty).
  Si la casilla «Set track length to N steps» está marcada (por defecto sí), llama `setLen(plan.len)`
  → `P_LEN`; si no, conserva la longitud actual (pero el patrón escrito sigue siendo de 64 steps).
  **No limpia `micro`, `fill` ni `locks` existentes** de esa pista: pueden quedar nudge/fills/locks
  huérfanos aplicados al patrón nuevo. **No cambia** BPM, DIV, motor, preset, parámetros, volumen ni
  el resto de pistas; pide confirmación antes de reemplazar (`midiConfirm`).
- **Previsualización:** muestra nº de notas, DIV actual, steps resultantes/máximo, y avisos de
  `moved`, `chordCut`, `overlap`, `merged`, `dropped`; permite elegir pista MIDI y `setlen`; el
  botón Importar confirma y ejecuta.

### 4.8 Exportación MIDI (`SMF.write`, `fromSteps`, `fromDrums`)

- **Alcance:** exporta **solo la pista seleccionada** del dispositivo (`dev.sel`) a
  `sloop-track<N>.mid`; si está vacía → «This track has no notes to export». Synth usa
  `fromSteps`; la pista de batería usa `fromDrums` si `drumGrid() && dstepsOk`, si no `fromSteps`
  (en una pista de batería sin soporte de dsteps, `fromSteps` leería `dev.steps`, que en el mock se
  mantiene sincronizado con `drumAsStep`).
- **Formato escrito (`SMF.write`):** SMF **format 0**, un solo `MTrk`, **PPQ 96**, tempo inicial
  `Math.round(60000000 / max(1,bpm))` con el `gBpm()` actual del dispositivo, compás 4/4
  (`FF 58 04 04 02 24 08`), nombre `SLOOP track <N>` (`FF 03`), Note On `0x90|ch` y Note Off
  `0x80|ch`; ordena eventos por tick con **Note Off antes de Note On** en el mismo tick; velocity
  clamp 1..127; key `& 0x7F`. Canal: `drum ? 9 : tr` (batería canal 10, synth pista 0..2 → canales
  1..3).
- **`fromSteps`:** usa `ROLL.chords(steps,len)` (NOTE + TIE siguientes); `tk = stepTicks(div, 96)`;
  `t = at*tk`; `dur = durSteps*tk − max(1, tk>>4)` (deja ~1/16 de step de silencio; ejemplo:
  DIV 1/16 en ppq 96 → 24 ticks/step, 3 steps → 72−1=71); todas las notas del acorde misma
  duración; velocity según §4.6.
- **`fromDrums`:** t y duración de un cuarto de step; nota GM de cada lane; velocity de 4 niveles;
  ignora ratchets/nudge/fill/locks.
- **Limitaciones de exportación / pérdidas:**
  - Sólo una pista, un canal y formato 0; no exporta las otras pistas, secciones ni el arreglo.
  - No exporta micro-nudge, swing (las posiciones se emiten en rejilla recta de step), ratchets
    (sólo un golpe por lane activa), fills, parameter locks, pulso de gate real (se usa duración
    fija hasta el siguiente step o el fin con hueco de 1/16 step), flags `SF_CONT`/`SF_LEG`/`SLIDE`
    (sólo `SF_ACCENT` afecta velocity), ni la longitud de patrón real (sólo lo que haya en `len`).
  - Acordes: todas las notas duran lo mismo; no se preserva el velocity individual (sólo 4 niveles
    + base); acento y `vel` normal se confunden al reimportar.
  - Batería: duración fija (1/4 step), sin ratchets; no se preserva el kit/engine/preset.
  - Tempo: solo el BPM actual; no hay cambios de tempo ni de métrica; el BPM del archivo puede no
    coincidir con el tempo original si el usuario cambió el BPM tras programar.
  - No exporta notas >127 ni información de dispositivo (canales MIDI configurados `G_CH1..3`,
    `G_DRCH`, etc.; los canales son fijos 1..3/10).

### 4.9 MIDI en vivo del firmware 2.8.5 (aclaración, distinto del importador de archivos)

El firmware sí tiene MIDI IN/OUT por USB/TRS (`seq.c`, `midi_uart.c`), pero no es el importador de
archivos del editor: asigna canales propios a pistas synth (`G_CH1..G_CH3`, defecto 1,2,3) y drums
(`G_DRCH`, defecto 10); `G_ROUTE` permite NOTES/CLOCK/CH n; `G_CHOTH` se dirige a la pista
seleccionada o OFF; `Program Change` + `Bank Select` (`CC 0`) cargan sonidos de usuario/fábrica;
CC estándar/mod aprendidos (`midi_cc`, ML_N=16) controlan parámetros; pitch bend (±`G_BEND` 1..12
semitonos); sustain (CC64); expresión (CC11); `G_DRMAP=1` permite 16 notas cualesquiera para las 16
lanes (en vez de GM); `G_FXCH` toca los punch-in FX; `G_RMCH` botones por CC 102..115; `G_CLKOUT`
salida de clock/start/stop. La velocity MIDI en drums usa `vel_lvl` (mismos umbrales). Un archivo
MIDI importado por el editor **no** usa estos canales/configuraciones: el editor importa a la pista
seleccionada sin mirar el canal (v. §4.2).

### 4.10 Evidencia de verificación MIDI (script temporal)

Script `/tmp/opencode/smf-audit.cjs` extrae `ROLL`, `DRUM_LANES`, `emptyDrum` y `SMF` de
`web/editor.html` y los ejecuta con Node (sin modificar el repo). Resultados observados:

| Prueba | Resultado verificado |
| --- | --- |
| Type 0, tempo 500 000 µs, 1 nota | `format:0, ppq:96, bpm:120`, nota `{t:0,dur:96,key:60,vel:100,ch:0}` |
| Type 1, dos pistas con tempos 428 571 y 666 667 | `format:1`, **bpm 140** (gana el primer Set Tempo del archivo, pista 1), 2 pistas con sus notas |
| Type 2 | aceptado (`format:2`, 2 pistas) |
| División SMPTE `0xE728` | lanza literal `SMPTE time is not supported` |
| Misma tecla solapada (on t0, on t48, off t96, off t144) | FIFO: `dur 96` y `dur 96`; nota sin off al final `dur 1` (hasta fin de pista) |
| Dos canales, misma tecla, mismo step | 2 notas con `ch 0/1`; `toSteps` las fusiona en **1 nota** (mapea `ch`) |
| Synth `toSteps`: dup, 5 notas en step 4, 3 steps → clip, nota en step 3.42, nota en step 64 | `report={notes:11,steps:5,moved:1,chordCut:1,overlap:1,dropped:1,merged:1}`, `len:5`, acorde de 4 ordenado `[62,64,65,67]`, `vel=110`, tie en step 1, step 3 NOTE, step 5 REST |
| Drums `toSteps`: key 36/34/35/38/42 vel 100/120/40/70/120, key 81/82, key 36 en step 64 | `report={notes:8,steps:2,moved:0,chordCut:0,overlap:0,dropped:1,merged:1}`, step0 `on=23` (lanes 0,1,2,4), `lvl[1]=1(ghost),lvl[2]=2(soft),lvl[4]=3(hard)`, lane0 conserva normal (dup), step1 `on=40960` (lanes 13 y 15), `len=2`; `laneOf(34)=0,35=1,36=0,38=2,42=4,81=15,82=13` |
| `fromSteps` con acento + lvl 1/2 y 3 steps | notas `{t:0,dur:71,key:60,vel:42}`, `{key:64,vel:72}` |
| `SMF.write` (132 BPM, ch0, name "test") → `SMF.read` | round-trip `format:0, ppq:96, bpm:132, name:"test"`, notas conservadas |
| `fromDrums` lanes 0 y 4 con lvl 0/1 | `{key:36,vel:100,dur:6}`, `{key:42,vel:42,dur:6}` |

---

## 5. Estándar MIDI compatible con SloopHub (perfil recomendado SloopHub MIDI v1)

> Esta sección mezcla **restricciones obligatorias del firmware** (no se pueden superar sin perder
> datos o cambiar el dispositivo) con **recomendaciones propias de SloopHub** (para que el futuro
> conversor sea predecible y produzca archivos compatibles y de calidad). Se marcan como
> **[OBLIGATORIO]** o **[RECOMENDADO]**.

### 5.1 Restricciones obligatorias del firmware (hard limits)

- **[OBLIGATORIO]** Formato SMF con `MThd` (Type 0/1; Type 2 sólo si el conversor trate cada pista
  por separado); **división PPQ**, no SMPTE (`div & 0x8000` rechazado).
- **[OBLIGATORIO]** Sin extensión MIDI 2.0/UMP ni RIFF/RMID; notas MIDI 0..127.
- **[OBLIGATORIO]** **BPM global 40..240** (un solo tempo; no hay automatización de tempo en
  `.sloopsong` ni cambio de BPM entre secciones en modo Song); compás asumido **4/4**.
- **[OBLIGATORIO]** **Máximo 4 notas simultáneas por step y pista synth** (acorde de 4 notas, una
  sola duración y un solo `vel` de step); **3 pistas synth + 1 pista drums**; drums con **16 lanes
  fijas GM** (notas 35..81 mapeadas; fuera → kick/shaker).
- **[OBLIGATORIO]** **Presupuesto de 8 voces synth compartidas** entre las 3 pistas (topes por
  motor: FM6 6, VOICE 4, GRAIN/PHYS 3; MONO/LEG 1) y **6 voces de drums**; un step con 4 notas en
  cada pista excede el presupuesto global (el motor roba voces).
- **[OBLIGATORIO]** **Hasta 64 steps por pista y sección** (`LEN` 1..64); DIV obligatoriamente una
  de `1/4, 1/8, 1/16, 1/32, 8T, 16T, 1/2, 1BAR, 2BAR`; longitudes de patrón distintas permitidas
  (polímetría) pero cuantizadas a la DIV de la pista.
- **[OBLIGATORIO]** **4 secciones A–D** y **16 entradas de arreglo** (`bars` 1..64 por entrada,
  escenas 0..3 existentes) → máximo 1 024 compases; `loop` 0/1. No hay más de 4 secciones en un
  archivo; secciones pueden reutilizarse con distinto `bars`.
- **[OBLIGATORIO]** Recursos del archivo: solo **motores 0..11**, **presets de fábrica** (índice
  etiqueta; el sonido va en parámetros), **sets internos 0..7**, **kits de fábrica 0..36**, **FM6
  factory F1–F8 (PTCH 0..7)**; nada de samples USR1–4, banco FM6 B1–27, kits SYN1–4 ni presets de
  usuario si el `.sloopsong` debe ser autocontenido.
- **[OBLIGATORIO]** El formato `.sloopsong` no almacena CC, pitch bend, aftertouch, programa,
  cambios de tempo/métrica, letras/markers, ni curvas; lo que no se traduzca a notas/velocity/
  duración/step se pierde.

### 5.2 Perfil recomendado SloopHub MIDI v1

| Aspecto | Recomendación |
| --- | --- |
| Fichero | SMF **Type 1** (una pista por rol) o **Type 0** con canales separados; PPQ **480** (o 96/960); sin SMPTE; extensión `.mid` |
| Pistas / canales | **4 pistas / 4 roles**: 1) melodía/lead (canal 1), 2) acordes/pads/armonía (canal 2), 3) bajo mono (canal 3), 4) batería (canal 10). Si sólo hay 2-3 roles, dejar pistas vacías; **no** meter batería fuera de la pista/canal de drums |
| Programa GM | Un `Program Change` al inicio de cada pista como pista de instrumento (el conversor lo usará como sugerencia; el importador oficial lo ignora). Mapeo recomendado en §5.3 |
| BPM | **Constante** en todo el archivo, entre **70 y 160 BPM** (rango firmware 40–240); un solo `Set Tempo`; sin cambios de tempo |
| Métrica | **4/4**, sin cambios de compás; `FF 58 04 04 02 24 08` |
| Rejilla / DIV | **1/16** por defecto (16 steps/compás); usar **1/8** si la sección supera 4 compases; usar 1/32 o 16T sólo para pasajes concretos (limita la longitud a 2 o 2,67 compases por sección); evitar mezclar tresillos y binario en la misma pista |
| Duración / secciones | **Loops de 4 compases** (64 steps a 1/16) por sección; canción completa: hasta **4 secciones únicas** de 4 compases reutilizadas en hasta **16 entradas** de 1–64 compases (máx. 1 024 compases); intro/verso/estribillo/puente como A–D |
| Polifonía | ≤ **4 notas simultáneas** por pista/step; ≤ **8 voces synth** sonando en total entre las 3 pistas (recomendado: melodía 1, acordes ≤3–4, bajo 1); batería ≤ 6 golpes simultáneos (16 lanes posibles pero 6 voces) |
| Duraciones / ties | Notas con duración múltiplo de 1 step (1/16); sin notas de duración < 1 step; solapes sólo dentro del mismo acorde; terminar cada nota antes del siguiente acorde o dejar que el conversor recorte; usar TIE implícito (duración) en vez de retriggers |
| Velocity | Synth: usar **máx. 4 niveles** por nota (ghost 1–55, soft 56–87, normal 88–115, hard 116–127) si se quiere preservar dinámica; el `vel` de step será el máximo del acorde. Drums: los mismos 4 umbrales (`<56`, `<88`, `<116`, `≥116`) |
| Batería GM | Notas GM estándar del mapa de 16 lanes (36 kick, 38 snare, 42 hat cerrado, 46 open hat, 39 clap, 35 kick2, 37 rim, 40 snare2, 43/48 toms, 49 crash, 51 ride, 70 shaker, 63 conga, 56 cowbell, 44 pedal). Evitar notas fuera de 35..81 y kits USR/SYN. Golpes repetidos rápidos: escribir pasos/ratchets explícitos si se quiere; el conversor puede agrupar subdivisiones regulares |
| Rango melódico | Notas entre **36 y 96** (C2–C7) recomendadas para aprovechar motores y octavas; `P_TRANS` no debe usarse para compensar notas fuera de rango |
| CC / bend / aftertouch | **No usar** (se ignoran); si se necesita sustain, alargar las notas; si se necesita bend, aproximar con notas o asumir pérdida |
| Letras/markers | No se importan; usar nombres de pista (`FF 03`) descriptivos (`Lead`, `Chords`, `Bass`, `Drums`) |
| Nombre de canción | Opcional en metadatos fuera del MIDI; el `.sloopsong` llevará `name` (≤40 caracteres recomendado, igual que el editor) |

### 5.3 Mapeo recomendado GM → motor/preset de fábrica

Sólo como sugerencia del conversor (el firmware no interpreta GM Program Change al importar
archivos; el sonido final son parámetros de pista). Evitar FM6 con `PTCH ≥ 8` y samples externos.

| Rol / GM Program (familia) | Motor sugerido | Preset de fábrica sugerido |
| --- | --- | --- |
| Piano acústico/eléctrico (0–7) | DIGITAL / FM6 | `RHODES`, `DX RHODES`, `WURLI`, `FM GRAND` (o SAMPLE `GRAND PNO`) |
| Órgano (16–23) | WHEEL | `SOUL ORGAN`, `GOSPEL`, `JAZZ ORGAN` |
| Guitarra (24–31) | PHYS | `NYLON GTR`, `STEEL GTR`, `PLUCK BASS` / DIGITAL `BASS GTR` |
| Bajo (32–39) | ANALOG (MONO) | `SUB BASS`, `MONO BASS`, `SAW BASS`, `FUNK BASS`; FM6 `ROUND BASS` |
| Cuerdas (40–47) | ANALOG / GRAIN | `WARM PAD`, `DARK STR`, `ATMOS PAD` / `STR CLOUD` |
| Ensemble/coro/voz (48–55) | VOICE / ANALOG | `CHOIR AAH`, `SOUL OOH`, `WARM PAD` |
| Metal/plato/bajo sintético (56–63) | ANALOG / TRIO | `SYN BRASS`, `FAT LEAD`, `FAT BASS` |
| Reed/flauta (64–79) | ANALOG / VOICE | `PAN FLUTE`, `HARMONICA` |
| Lead/pluck (80–87) | ANALOG / PHASE / DIGITAL | `FAT LEAD`, `ACID 303`, `CZ LEAD`, `TRAP PLUCK` |
| Pad/efectos (88–95) | ANALOG / GRAIN / NOISE | `WARM PAD`, `SHIMMER`, `WIND` |
| Percusión tonal (96–103) | DIGITAL / PHYS | `MARIMBA`, `STEEL DRUM`, `GLOCKEN`, `WOOD BLOCK` |
| Efectos/SFX (104–127) | NOISE / GRAIN | `RISER`, `RADIO`, `DRONE` |
| Batería (canal 10) | pista drums | kit de fábrica `TECHNO`, `BOOMBAP`, `808`, `909`, `TRAP`… (índice 0..36) |

> El mapeo es orientativo; el conversor puede priorizar por rol detectado (registro/patrón
> polifónico) sobre el Program Change si está ausente o es incoherente.

### 5.4 Requisitos para loops y canciones completas

- **Loop (patrón/sección):** duración exacta de 1, 2 o 4 compases (múltiplo de 4/4); notas que
  empiecen en el primer step y no invadan más allá del último (o que el loop las corte de forma
  intencional); misma DIV por pista (recomendado); sin cambios de tempo/métrica; sin notas de
  adorno antes del step 0 (pickup) si se quiere loop limpio; ≤ 64 steps por pista.
- **Canción completa:** estructura en hasta 4 **secciones únicas** (A–D) de hasta 4 compases a
  1/16 (o hasta 64 steps con la DIV elegida); el arreglo usa hasta 16 entradas `{sección, compases}`;
  cada entrada dura `bars` compases y repite el patrón de la sección si es más corto; el BPM es
  global; los cambios de instrumento/tonalidad se hacen por sección (parámetros de pista), no por
  BPM; máximo 1 024 compases; si se necesita más de 4 secciones únicas o más de 16 entradas, dividir
  en varios `.sloopsong` o adaptar.

### 5.5 Condiciones que requieren adaptación (con pérdida)

| Condición en el MIDI | Adaptación posible | Pérdida / aviso |
| --- | --- | --- |
| Notas fuera de rejilla (no múltiplos de step) | Cuantizar a `round(pos)` (como `toSteps`); opcionalmente usar nudge `micro` −32..31 | Se pierde timing fino >1/64 step; `moved` si >1/4 step; un solo nudge por step y pista |
| Acorde >4 notas | Conservar las 4 de mayor velocity (criterio del editor) o redistribuir a otra pista synth | Notas descartadas (`chordCut`); puede requerir cambio de voicing |
| Solapes de acordes / notas largas | Recortar al siguiente acorde (como `toSteps`) o acortar a la duración del step | Duraciones recortadas (`overlap`); no hay polifonía por nota dentro de un acorde |
| >64 steps en una sección | Elegir DIV más gruesa (1/8, 1/4…) o subir BPM y reescribir; dividir en secciones/archivos | Pérdida de resolución rítmica; más compases por sección |
| >4 secciones únicas | Reutilizar/mergear secciones similares o dividir en varios `.sloopsong` | Pérdida de estructura o varios archivos |
| >16 entradas de arreglo | Fusionar entradas consecutivas iguales (aumentando `bars` hasta 64) o comprimir la forma | Pérdida de repeticiones exactas si no caben en 64 compases/entrada |
| >3 pistas synth (4+ roles melódicos) | Fusionar por registro/rol, octavar, eliminar capas secundarias o repartir en varios archivos | Pérdida de voces/instrumentos; posible cambio de timbre |
| Polifonía synth >8 voces simultáneas | Reducir notas de acordes, limitar a monofónico el bajo, dividir en secciones, aceptar robo de voz | Robo de voces determinista del motor (pierde notas) |
| Batería GM fuera de la tabla 16 lanes | Mapear a lane más cercana (laneOf: <35 kick, >81 shaker) o reasignar | Golpes con timbre distinto; notas fuera de rango no distinguibles |
| Más de 4 niveles de velocity (synth/batería) | Cuantizar a 4 niveles (ghost/soft/normal/hard) o conservar vel de step máximo | Pérdida de matiz dinámico |
| Cambios de tempo dentro de la canción | Ignorar cambios (usar primer tempo) o dividir en varios `.sloopsong` | Desincronización si no se divide; no se puede representar automatización de tempo |
| Compás distinto de 4/4 | Reescribir a 4/4 o aceptar que DIV/compases son 4/4 | Cambio de métrica/acentuación |
| Program Change no estándar/varios instrumentos en una pista | Elegir preset dominante o dividir por programa/canal y asignar roles | Pérdida de cambios de instrumento (no hay automatización de programa en steps) |
| CC de sostenido/expresión/modulación | Alargar notas (sustain) o ignorar CC; documentar | Pérdida de modulación/expresión; sólo `G_BEND` vivo no aplica al archivo |
| Pitch bend / vibrato / portamento | Aproximar con notas o ignorar | Pérdida de curvas; `SF_SLIDE` sólo entre steps |
| Tresillos | Usar DIV 8T/16T por pista o cuantizar a binario | Pérdida de swing/tresillo si se mezcla con binario en la misma pista |
| Nombres de pista/letras/markers | Usar `FF 03` como pista; ignorar letras/markers | Sin letras en `.sloopsong` |
| Samples/FM6 banco de usuario | Sustituir por preset de fábrica/set interno | Cambio de timbre; evita recursos externos |

### 5.6 Condiciones que producen pérdida de información (aunque sean convertibles)

- Canales MIDI distintos dentro de una misma pista (el importador oficial los mezcla; el futuro
  conversor puede separarlos, pero el `.sloopsong` final tiene 3 pistas synth + drums).
- Velocity fina (0–127) → 4 niveles + máximo por acorde.
- Timing fino, swing, groove, micro-timing (salvo nudge de 1/64 step por step), humanización.
- CC, pitch bend, aftertouch, poly pressure, SysEx, program changes, cambios de tempo/métrica,
  markers/letras.
- Duración exacta de notas dentro de un acorde (una duración común) y notas solapadas.
- Ratchets en exportación MIDI (el `.sloopsong` sí los soporta; el `SMF.fromDrums` no los escribe).
- Nombre del kit/preset, parámetros de motor, mezcla y efectos (el MIDI sólo lleva notas/velocity).

### 5.7 Condiciones que impiden la conversión (a un único `.sloopsong` fiel)

- MIDI inválido o con división SMPTE (`div & 0x8000`), MIDI 2.0/UMP, archivo sin `MThd`/notas.
- BPM fuera de **40..240** (no representable sin remuestrear el tiempo; si se fuerza clamp, la
  duración cambia).
- Contenido que exija **más de 4 secciones únicas** o **más de 16 entradas** tras agrupar, o más
  de **1 024 compases**.
- Patrón que necesite **más de 64 steps** en la DIV más fina aplicable (p. ej. 32avos durante más de
  2 compases) sin poder reducir resolución.
- **Más de 4 notas simultáneas** en una pista que no se puedan repartir entre las 3 pistas synth
  (p. ej. acordes de 5+ notas en varias pistas a la vez) o polifonía global que exceda 8 voces
  sonoras de forma insalvable.
- Cambios de tempo o de compás que deban ser **exactos** dentro de una misma canción (el firmware
  no tiene automatización de tempo; el modo Song mantiene un solo BPM).
- Necesidad de samples de usuario/FM6 de banco/SYN que no se puedan sustituir por fábrica.
- Más de 3 roles melódicos/armónicos simultáneos que no se puedan fusionar sin perder la música.
- Cualquier requisito de reproducción de notas con bend/CC continuo como parte esencial de la
  composición (no existen curvas en `.sloopsong`).

---

## 7. Futuro conversor MIDI → `.sloopsong` (propuesta técnica; no implementar aún)

### 7.1 Alcance y principios

- Módulo **TypeScript puro** (sin DOM, sin Node APIs en el núcleo) para poder ejecutarse en cliente
  (descarga inmediata, sin subir el MIDI a un servidor) y en tests; sin dependencias nuevas.
- **No** modificar la interfaz actual, el reproductor (`SloopEngine`, `SloopPlayer`), la base de
  datos ni la arquitectura. El conversor sería una futura pantalla/herramienta aislada que use los
  módulos existentes `lib/sloopsong.ts`, `lib/sloop/constants.ts`, `lib/sloop/snapshot.ts` y el
  motor WASM para la vista previa.
- Licencia: SloopHub ya es GPL-3.0-only; si se porta código del editor oficial (`SMF`, `ROLL`),
  conservar aviso de autoría/commit y ofrecer fuente (misma licencia). Alternativamente
  reimplementar el parser con la especificación de §4 (recomendado para controlar diagnósticos).
- Límites de seguridad/DoS: tamaño máximo de MIDI (p. ej. 2–5 MB), máximo de pistas/eventos/notas,
  tiempo de CPU acotado, sin bucles infinitos por VLQ/estado corrupto; ejecución en cliente o
  Web Worker si es pesada en el futuro.

### 7.2 Arquitectura propuesta

```
lib/midi/
  parse.ts        # SMF -> MidiFile {format, ppq, tracks, tempoMap, timeSignatures, programs, names}
  analyze.ts      # roles por pista/canal, registro, polifonía, tonalidad, estructura, BPM
  map.ts          # GM program -> engine/preset; drums -> lanes; velocity -> niveles
  quantize.ts     # ticks/tiempos -> steps + micro; solapes; acordes <=4; descartes + reporte
  arrange.ts      # patrones -> secciones A-D (<=4), arreglo <=16 entradas, bars <=64
  encode.ts       # construye FUN6 (3816 B) + contenedor sloop-song v1 (JSON/base64/CRC)
  validate.ts     # parseSloopSong + reglas de firmware (rangos, order, recursos externos)
  report.ts       # pérdidas, avisos, decisiones (para UI y logs)
```

```mermaid
flowchart LR
  A["1. Cargar y validar MIDI"] --> B["2. Analizar pistas/canales/instrumentos"]
  B --> C["3. Detectar BPM y estructura"]
  C --> D["4. Seleccionar/combinar instrumentos"]
  D --> E["5. Adaptar a 3 synth + drums"]
  E --> F["6. Cuantizar notas"]
  F --> G["7. Gestionar polifonía (>4/step, >8 voces)"]
  G --> H["8. Mapear batería GM"]
  H --> I["9. Dividir en secciones A-D (<=4)"]
  I --> J["10. Generar arreglo (<=16 entradas)"]
  J --> K["11. Asignar presets compatibles"]
  K --> L["12. Serializar .sloopsong (FUN6 + JSON/CRC)"]
  L --> M["13. Validar archivo (parseSloopSong + firmware)"]
  M --> N["14. Vista previa con WASM (SloopEngine/render)"]
  N --> O["15. Descargar .sloopsong"]
```

### 7.3 Flujo detallado (15 pasos)

1. **Cargar y validar MIDI.** Leer `ArrayBuffer`; comprobar `MThd`, longitud, `nTracks`, división PPQ
   (rechazar SMPTE), recorrer `MTrk` con VLQ/running status robustos (límites de longitud/eventos),
   construir `tempoMap` (lista de cambios, no sólo el primero), `timeSignatures`, `Program Change`
   por pista/canal, `trackName`. Rechazar MIDI 2.0/UMP/RMID no SMF; informar errores claros. Límite
   de tamaño/eventos para evitar DoS.
2. **Analizar pistas, canales e instrumentos.** Separar por `(track, channel)` (no sólo track);
   calcular por pista/canal: nº notas, rango de alturas, densidad, polifonía máxima, % pasos,
   si es percusión (canal 10 o notas GM de batería), programa GM inicial y cambios; clasificar rol
   probable: melodía (monofónica, registro medio-alto), bajo (monofónico grave < E3), acordes/pads
   (polifónico, notas largas), arpegio/secundario, batería. Si Type 0 con canales mezclados, hacer
   esta separación por canal antes de todo.
3. **Detectar BPM y estructura musical.** Elegir tempo principal: si hay un solo tempo, usarlo; si
   hay cambios, avisar y ofrecer (a) usar el primero, (b) dividir en tramos/archivos por tempo, o
   (c) reescribir a tempo constante (pérdida); redondear a entero 40..240 (rechazar fuera de rango
   si no se acepta adaptación). Detectar compás 4/4 (si otro, avisar/adaptar). Detectar tonalidad
   (histograma de clases de altura → raíz/escala de las 16 disponibles) para `P_ROOT/P_SCALE` y
   armonización. Detectar estructura: duración en compases, repeticiones de bloques (p. ej. cada
   4 compases), similitud entre bloques, silencios, cambios de instrumentación; proponer secciones
   (A–D) y entradas de arreglo, o respetar marcas si el usuario las define (el MIDI estándar no
   tiene secciones; heurística + previsualización/edición manual futura).
4. **Seleccionar o combinar instrumentos.** Asignar cada rol a una de las 3 pistas synth o drums:
   prioridad melodía → pista 1, acordes → pista 2, bajo → pista 3; si hay 4+ roles synth, fusionar
   por compatibilidad de registro/rol (p. ej. pad + arpegio), octavar, o mover a otra sección; si un
   canal tiene cambios de programa, elegir el dominante y avisar (un `.sloopsong` no tiene
   automatización de programa en steps). Resolver batería a pista drums.
5. **Adaptar la composición a las pistas disponibles.** Ajustar rango: transportar por octavas
   (múltiplos de 12) para entrar en 36..96 (o 0..127); `P_TRANS` no afecta notas ya guardadas, así
   que transponer las notas directamente; si el rango excede, clamp con aviso. Asignar DIV y LEN
   por pista (recomendado 1/16; si la sección no cabe en 64 steps, subir DIV o dividir); alinear
   secciones a compases; convertir duraciones a steps/TIE; decidir swing (el MIDI ya trae timing;
   no aplicar swing adicional). Aplicar gates/velocidad base.
6. **Cuantizar las notas.** Para cada nota: convertir tiempo en ticks (respetando tempo map
   resuelto a beats: `beats = ticks/ppq` o tiempo integrado / tempo) a `pos = beats * stepsPerBar/4`;
   `i = round(pos)`; calcular `moved` si `|pos-i|>0.25`; opcionalmente usar `micro = clamp(round((pos-i)*64), -32, 31)`
   (un solo nudge por step; si varias notas/golpes en el step, usar el primero o el promedio y
   avisar); construir NOTE en `i` y TIE hasta `end = round(endPos)`; `end = max(i+1)`; limitar a
   `LEN`/64; recortar al siguiente acorde (`overlap`) y al final; deduplicar mismo key/step.
7. **Detectar y gestionar excedentes de polifonía.** Por step/pista: si >4 notas, conservar las 4
   de mayor velocity (criterio oficial) o aplicar voice-leading (elegir conjunto que minimice
   saltos); registrar `chordCut` y notas afectadas; si un acorde requiere >4 notas esenciales,
   intentar repartir notas a otra pista synth libre o a la sección siguiente; estimar voces
   simultáneas globales (notas sonando por paso con ties) frente a 8 voces y topes por motor;
   si excede, proponer reducción (bajo mono, recortar duraciones, eliminar doblajes), avisar y
   calcular el robo de voz que haría el firmware; nunca prometer que suena igual.
8. **Mapear batería.** Tomar pista drums (canal 10 / GM): convertir cada nota a lane con la tabla
   `LANE_OF_GM` (35..81; fuera → 0/13), aplicar `levelOf(vel)`; fusionar misma lane/step; si hay
   subdivisiones regulares dentro de un step (p. ej. 2x/3x/4x) convertir opcionalmente a `rat`
   (1..4) en vez de notes en steps adyacentes (si encaja exacto); elegir kit de fábrica (0..36,
   p. ej. según género detectado; `TECHNO`/`808`/`BOOMBAP`), evitar USR/SYN; aplicar TUNE/DECAY 0.
9. **Dividir patrones en secciones.** Convertir la línea temporal en bloques de compases; con DIV
   1/16 cada sección puede tener hasta 4 compases (64 steps); si el material cabe en menos,
   elegir 1–4 compases; agrupar bloques similares en hasta 4 secciones únicas A–D (comparar
   patrones o usar etiquetas de usuario); si hay >4 bloques únicos, reutilizar la sección más
   parecida, fusionar variaciones o dividir en varios `.sloopsong`; cada sección guarda las 4
   pistas completas (aunque una pista esté vacía/REST) con su DIV/LEN, parámetros y patrones.
10. **Generar el arreglo.** Construir `arr_config_t` de 36 bytes: `count` 1..16, `loop` 0/1,
    `reserved=0`, entradas `{scene 0..3, bars 1..64}`; fusionar entradas consecutivas iguales
    sumando `bars` si ≤64; si quedan >16, agrupar/eliminar repeticiones o avisar; validar que
    toda escena referenciada existe (`arr_valid`); decidir `loop` según sea loop o canción;
    calcular duración total/compás y avisar si >1 024 compases.
11. **Asignar presets compatibles.** Para cada pista synth elegir `engine` 0..11 y `preset` de
    fábrica; copiar los 71 parámetros por defecto del motor/preset (tablas del firmware; evitar
    bancos de usuario) y ajustar mezcla: `P_LEVEL` razonable (p. ej. 100–110), `P_PAN` (decorrelacionar
    pistas), `P_MUTE=0`, envíos moderados (`P_REV/CHO/DLY/DIST`), `P_LEN`/`P_SDIV`; para drums:
    `P_E0` kit de fábrica 0..36, `P_LEVEL`, `P_PAN`, `P_MUTE=0`; para FM6: `P_E7` (PTCH) en 0..7
    (factory F1–F8) y parche inicial del WASM; no usar `P_E7>=8`. Aplicar BPM global (40..240),
    `G_SWING` 0 (salvo decisión), `G_TUNE` 0, `G_FILT/G_DUST/G_DUCK` moderados, `G_DRLVL/G_DRREV/G_DRDLY`
    defaults; `P_ROOT/P_SCALE` según tonalidad detectada; `sel=0`; `drdly=0`; `rsv` textura OFF.
12. **Serializar un `.sloopsong`.** Construir cada FUN6 de 3 816 B en little-endian: cabecera,
    `g[0..31]` (clamp a rangos), `sel`, `drdly`, `rsv` textura OFF (o `rsv[0]=0x80|0x40` etc.),
    cada pista `p[53]` + `e[8]` + `x[10]` + `engine/preset` + 64 steps/dsteps + `mf` + `locks`
    (vacío = `step=0xFF`), `sum=fnv1a32(primeros 3812)`; secciones no vacías en objetos `2..5`;
    loop en `0`; `order` 36 B; empaquetar en JSON `sloop-song` v1 (base64 estándar + `len` +
    `crc32` por objeto; `name` ≤40, `date` ISO, `firmware: "SLOOP 2.8.5"` o etiqueta de SloopHub).
13. **Validar el archivo.** Ejecutar `parseSloopSong` de SloopHub (valida estricto, CRC, FNV,
    order, secciones, BPM); además validar contra reglas de firmware: `P_COUNT=71`/rangos,
    `len` 1..64, `div` 0..8, steps `n≤4`, notas `≤127`, `locks` sólo params bloqueables y ≤24,
    `fill` 0..2, `bars` 1..64, `count` 1..16, escenas presentes, sin recursos externos
    (`externalResources.length === 0`), y comprobar `buildWorkletState` + `FirmwareAudio`/WASM
    renderizando unos compases (muestras finitas, no NaN, energía >0, `preview_position` avanza)
    como smoke test; reportar `summary` y advertencias.
14. **Reproducir una vista previa.** En el navegador, usar el motor nativo existente
    (`SloopEngine`/`FirmwareAudio` + `buildWorkletState`/`buildSongEntryState`) con gesto de
    usuario y AudioContext 44,1 kHz; mostrar reproducción del loop/secciones/orden y opcionalmente
    exportar WAV con `lib/sloop/render.ts`/`wav.ts`. No tocar el reproductor global; el futuro
    componente de conversión puede usar el mismo motor en su propia vista previa.
15. **Permitir su descarga.** Generar `Blob` con el JSON UTF-8 y descargar como
    `<slug>.sloopsong` (nombre saneado); opcionalmente ofrecer subida a la biblioteca cuando exista
    consentimiento (fuera de este futuro bloque; no modificar subida sin decisión). Mostrar
    informe de pérdidas/avisos y permitir reintentar con otras opciones.

### 7.4 Qué reutilizar del editor oficial, qué desarrollar y riesgos

| Pieza | Estado oficial | Decisión |
| --- | --- | --- |
| `SMF.read` (VLQ, running status, meta, notas FIFO) | Existe (`editor.html:4149-4196`) | **Reutilizable conceptualmente** (GPL-3.0-only, con atribución) o reimplementar en TS con tempo mapPor pista y diagnóstico; el oficial ignora tempo changes, canales y programas → no suficiente solo |
| `SMF.toSteps` (cuantización, acordes, ties, límites) | Existe (`editor.html:4226-4268`) | **Reutilizable como referencia/port** para la cuantización de una pista y batería; añadir separación por canal, reporte por nota, micro opcional, gestión de >4 notas y validación |
| `SMF.fromSteps`/`fromDrums`/`write` | Existe (`editor.html:4197-4225,4130-4148`) | Reutilizable para un futuro export MIDI de SloopHub, no para el conversor (dirección inversa) |
| `ROLL.DIV_PER_BAR`, `ROLL.chords`, `tie` | Existe (`editor.html:4044-4120`) | Reutilizable para modelo de steps/ties y validación |
| `ARR`/`SONGF` (order, validación, encode) | Existe (`editor.html:2649-2726,4277-4305`) | Reutilizable la estructura `arr_config_t` y las reglas; **no** existe generación de `.sloopsong` completa (solo captura de dispositivo) → implementar encoder/decoder propio |
| Análisis de pistas/roles, detección de BPM/estructura/tonalidad | **No existe** en el editor | Desarrollar propio |
| Selección/mapeo GM→motores/presets, mezcla, asignación de secciones | **No existe** | Desarrollar propio (tablas de `lib/sloop/constants.ts` + firmware) |
| Serialización FUN6 (`project_t`), checksum FNV, CRC de objetos | Firmware `proj_capture`/`proj_sum`; no hay JS que escriba FUN6 | Implementar encoder en TS (tests contra `parseSloopSong` y `FirmwareAudio`); el decoder ya existe en SloopHub |
| Validación de archivo y render de vista previa | SloopHub ya tiene parser + WASM + `FirmwareAudio` | Reutilizar `parseSloopSong`, `buildWorkletState`, `FirmwareAudio`/`SloopEngine`, `render.ts`/`wav.ts` |
| UI/editor del firmware | GPL-3.0-only | No copiar UI; SloopHub tiene su identidad |

**Riesgos técnicos y mitigaciones:**

- **Fidelidad musical:** cuantización, 4 notas/step, 8 voces compartidas, 4 secciones, 64 steps,
  BPM único, 4 niveles de velocity, batería de 16 lanes y presets limitados cambian la música.
  Mitigación: informe de pérdidas por nota/pista, vista previa antes de descargar, opciones de
  adaptación (elegir DIV, conservar loudest/voice-leading, dividir en archivos) y tests con fixtures.
- **Codificación FUN6:** offsets, endianness, `p/e/x` separación, `mf` empaquetado (nudge 6 bits +
  fill 2), `locks` de 4 bytes, checksum FNV, `drum_tw` en `e[1..7]`/`g[G_SAVE]`, textura en
  `rsv`/`g[G_DRCH]`/`g[G_INFO]`, `order` sin magic (36 B). Mitigación: encoder con `DataView` +
  tests de ida y vuelta (`parseSloopSong`), y comparación con un FUN6 real (`techno01`) campo a
  campo; test de límites (valores min/max clampados).
- **Compatibilidad:** generar FUN6 requiere firmware ≥2.6 y `.sloopsong` ≥2.7; firmar
  `firmware` como informativo; no usar recursos externos (USR/FM6 bank/SYN); validar con
  `parseSloopSong` estricto y con el WASM 2.8.5. No prometer compatibilidad con hardware antiguo
  si se necesita conversión FUN.
- **Parser MIDI malicioso/corrupto:** VLQ infinito, longitudes negativas, tracks gigantes,
  running status sin status, notas sin off, tempo 0, PPQ enorme, archivos Type 2, SMPTE.
  Mitigación: límites de tamaño/eventos/notas, validación de longitudes y rangos, timeouts/worker,
  tests fuzz/fixtures; nunca evaluar código ni rutas del archivo.
- **Doctrina de licencias:** si se copia código del editor, mantener GPL-3.0-only, avisos y
  fuente; si se reimplementa, documentar inspiración; no incluir assets de Felucca (iconos,
  panel, Hügelton Sample Pack) ni fuentes del editor; no usar el logo/Fukiai HPL sin revisar.
- **Rendimiento:** MIDI grandes (miles de notas) y cuantización por step O(n × tracks); usar
  estructuras por step/Map, límites y, si hace falta, Web Worker; en cliente evitar bloquear UI.
- **Privacidad/seguridad:** el MIDI puede contener metadatos personales (nombres, letras,
  markers); procesarlo en cliente por defecto y no registrar su contenido; no subir a servicios
  externos sin consentimiento; no exponer credenciales/variables de entorno (este documento no
  las incluye).

### 7.5 Criterios de aceptación para el futuro bloque del conversor (no implementado)

- Tests unitarios de parser MIDI (Type 0/1/2, SMPTE rechazado, running status, tempo map, notas
  solapadas, GM drums), cuantización (redondeo, moved, ties, overlaps, >4, >64, dedup), mapeo de
  roles/GM, secciones/arreglo y encoder FUN6 (round-trip `parseSloopSong`, FNV/CRC, límites).
- Fixtures: MIDI 4 pistas 4 compases 1/16 → `.sloopsong` válido; MIDI monofónico de 8 compases;
  MIDI con batería GM; MIDI con >4 acordes/ >64 steps/ >3 pistas/ cambios de tempo (avisos y
  adaptaciones); MIDI corrupto/SMPTE (errores claros).
- Preview con `FirmwareAudio` en Node (energía >0, finito, transporte avanza) y en navegador
  (AudioContext 44,1 kHz, sin errores de consola); descarga con nombre seguro y SHA-256 del
  archivo generado; sin cambios en UI actual ni BD/dependencias; `npm test`, `typecheck` y `build`
  verdes.

---

## 8. Licencias

> **Aviso:** resumen técnico de licencias leídas en el repositorio oficial y en SloopHub; no es
> asesoría legal. No se incluyen valores de variables de entorno ni credenciales.

### 8.1 Inventario de componentes y licencias

| Componente | Rutas / artefactos | Licencia | Evidencia | Uso en SloopHub / obligaciones |
| --- | --- | --- | --- | --- |
| Firmware SLOOP/Felucca (app, HAL, bootloader, tests, tools, build) | `firmware/`, `tests/`, `tools/`, `build.sh` | **GPL-3.0-only** | Cabeceras `SPDX-License-Identifier: GPL-3.0-only`; `LICENSE`; `LICENSING.md` | **No se redistribuye** firmware ni `.fwsc`; las tablas extraídas sí |
| Editor web oficial | `web/editor.html`, `web/preview.js`, `web/preview-worklet.js`, `web/make_site.py`, `web/test_web.mjs` | **GPL-3.0-only** | Cabeceras SPDX; `LICENSING.md` ("Every file… GPL") | El worklet y WASM se distribuyen verbatim; el HTML/código del editor no se copia (solo lógica documentada; si se porta, misma GPL) |
| WASM del motor | `docs/webapp/editor/sloop-preview.wasm`, `public/sloop/sloop-preview.wasm` | **GPL-3.0-only** (compilado de firmware; obra combinada) | `tools/build_preview.py`, `firmware/host/preview.c`; `NOTICE.txt`; sha256 fijado | **Se distribuye** a cada navegador; obliga a GPL-3.0-only de la obra combinada, fuente y avisos |
| msfa (núcleo FM6 de Dexed) | `firmware/src/fm6_core.c` | **Apache-2.0** | Cabecera SPDX Apache-2.0; `LICENSES/Apache-2.0-msfa.txt` | Dentro del WASM; conservar aviso Apache y texto; compatible con GPL-3.0 |
| DaisySP / Rings (modelos PHYS) | `firmware/src/phys_dsp.c`, `phys_symp.c` | **MIT** | Cabeceras MIT (Electrosmith/Emilie Gillet) | Dentro del WASM; conservar aviso MIT |
| CrispyZebra (oscilador PHASE) | `firmware/src/eng_phase.c` | **GPL-3.0** | `LICENSING.md`; cabecera GPL-3.0-only | Dentro del WASM; GPL-3.0-only |
| Samples internos SAMPLE/GRAIN | `assets/samples-cc0/`, `felucca_samples.h` (generado) | **CC0 1.0** | `assets/samples-cc0/ATTRIBUTION.txt` | Dentro del WASM; sin condiciones; atribución cortés en `NOTICE` |
| Pack hip-hop opcional para slots USR | `assets/hiphop-pack/` | **CC BY 3.0** (Wurlitzer EP200 de Greg Sullivan) + **CC0** (VSCO-2 CE, VCSL, Sonic Pi) | `assets/hiphop-pack/CREDITS.txt`, `pack.json` | **No incluido** en SloopHub ni en el WASM; si se distribuye, mantener crédito a Greg Sullivan en las muestras |
| Assets Felucca (icon atlas, panel, Hügelton Sample Pack de `gen_waves.py`) | `assets/icons.png`, `docs/panel.jpg`, `tools/gen_waves.py` (pack de batería Hügelton) | **Todos los derechos reservados** (Hügelton Instruments) | `LICENSING.md` | **No reutilizar** sin permiso; SLOOP no incluye el Sample Pack; solo permiso GPL-3.0 §7 para combinar con Felucca assets |
| Fuente Terminus (8×16 / editor) | `assets/fonts/ter-*.bdf`, `web/editor.html` (fuente inline) | **SIL OFL 1.1** | `assets/fonts/Terminus-LICENSE.txt` | No se copia la fuente del editor; SloopHub tiene su Terminus y `public/fonts/terminus/COPYING` (OFL) |
| Fuente Fukiai del editor | `web/fukiai.ttf` | **MIT** (Hügelton Instruments) | `web/FUKIAI-LICENSE.txt` | No se copia; ojo: SloopHub usa `public/fukiai` con **HPL 1.0** (licencia distinta; ver H6) |
| SDK JieLi AC79 | `uboot.boot`, `cfg_tool.bin`, `eq_cfg_hw.bin` (se leen del SDK al compilar el `.fwsc`) | **Apache-2.0** | `LICENSING.md` | **No están en el árbol**; si se distribuye firmware `.fwsc`, incluir avisos Apache-2.0 del SDK |
| Documentación oficial | `README.md`, `GUIDE.md`, `SLOOP.md`, `web/EDITOR_PROTOCOL.md` | Repo GPL-3.0-only (textos; citar) | `LICENSE`, `LICENSING.md` | Citar como referencia; no redistribuir assets propietarios |
| SloopHub (código propio) | `app/`, `components/`, `context/`, `lib/`, `public/` | **GPL-3.0-only** | `LICENSE`, `THIRD_PARTY.md`, D21 | Obra combinada por el WASM/worklet; ofrecer fuente y avisos |
| Dependencias npm de SloopHub | `package.json` | Next.js/React/Tailwind **MIT**; postgres **Unlicense**; PGlite/AWS SDK/sharp **Apache-2.0**; TypeScript **Apache-2.0**; tsx **MIT** | `THIRD_PARTY.md`; package-lock | Conservar licencias/avisos; `sharp` Apache-2.0; no añadir dependencias de producción en este encargo |
| Herramientas de desarrollo | Pillow, numpy, ffmpeg, etc. | MIT-CMU, BSD-3-Clause, LGPL/GPL según build | `THIRD_PARTY.md` | Solo desarrollo; no redistribuidas en runtime |
| Iconos Fukiai de SloopHub | `public/fukiai/` | **HPL 1.0** (comunitaria/no comercial) | `public/fukiai/LICENSE`; `THIRD_PARTY.md` | **Riesgo legal** con GPL-3.0-only y monetización; revisar/sustituir antes de comercializar |

### 8.2 Qué código se puede reutilizar y bajo qué condiciones

- **GPL-3.0-only** (firmware, editor, WASM, worklet, tests, tools): se puede usar, estudiar,
  modificar y distribuir si **toda la obra combinada** se distribuye bajo GPL-3.0-only, conservando
  avisos de copyright y licencia, y entregando la **fuente completa correspondiente** (incluido el
  script de build del WASM y, si se modificó, los cambios). SloopHub ya cumple al ser GPL-3.0-only
  y enlazar repo propio + upstream en el commit fijado (`public/sloop/NOTICE.txt`). El WASM y el
  worklet se usan **verbatim** (sin modificar); las tablas de datos derivadas del repo oficial son
  GPL-3.0-only y están declaradas en `THIRD_PARTY.md`.
- **Apache-2.0** (msfa, SDK JieLi, PGlite, AWS SDK, sharp, TypeScript): se puede usar en obra
  GPL-3.0 (Apache-2.0 es compatible con GPLv3) conservando avisos, licencia y cambios indicados;
  no añade cláusulas incompatibles con GPLv3. El SDK JieLi solo se incorpora si se compila/distribuye
  firmware `.fwsc`.
- **MIT** (DaisySP, Rings, Fukiai del editor, Next.js, React, Tailwind, tsx): se puede usar,
  modificar y distribuir conservando copyright y permiso; compatible con GPL-3.0.
- **CC0 1.0** (samples internos, parte del pack hip-hop): uso libre sin condiciones; se recomienda
  mantener atribución (ya incluida en el WASM/NOTICE).
- **CC BY 3.0** (E.PIANO del pack hip-hop): se puede compartir/adaptar con crédito a Greg Sullivan
  (y enlace/licencia) si se distribuyen las muestras; las canciones creadas con ellas son del
  usuario.
- **OFL 1.1** (Terminus): se puede usar/embeber en documentos/software respetando la OFL; el
  editor inlinea una versión modificada (`tools/gen_webfont.py`), SloopHub usa sus propios
  `.ttf` con `COPYING` OFL.
- **Todos los derechos reservados** (assets de Felucca: iconos, panel, Hügelton Sample Pack):
  **no reutilizar** sin permiso expreso; no están en el WASM ni en `.sloopsong`; la permiso GPL §7
  solo aplica a quien combine Felucca con esos assets, no autoriza extraerlos a SloopHub.
- **HPL 1.0** (iconos Fukiai de SloopHub, distintos del editor oficial): licencia comunitaria/no
  comercial; **podría no ser compatible** con GPL-3.0-only por la restricción no comercial y puede
  impedir redistribución comercial de la obra combinada; revisar con el titular o sustituir iconos
  si SloopHub se monetiza.

### 8.3 Obligaciones legales y de atribución

1. **GPL-3.0-only (SloopHub como obra combinada):** distribuir `LICENSE` (GPLv3), avisos de
   copyright de SLOOP/Felucca y terceros (msfa Apache-2.0, DaisySP/Rings MIT, CrispyZebra GPL-3.0,
   samples CC0), y ofrecer/entregar la **fuente correspondiente completa**: el código de SloopHub
   (repo público/enlace) y el código del motor upstream en el commit exacto, incluyendo
   `tools/build_preview.py`, `firmware/host/preview.c`, `firmware/src/*`, `tools/wasm_shim/` y
   cualquier modificación. `public/sloop/NOTICE.txt`, `THIRD_PARTY.md`, `LICENSE` y `/help` ya lo
   documentan; mantenerlos actualizados y accesibles a los usuarios de la web.
2. **Copyleft:** no se pueden añadir restricciones adicionales al uso, copia, modificación o
   distribución del código GPL; cualquier componente no-GPL incompatible (p. ej. iconos HPL 1.0
   con cláusula no comercial) debe resolverse o separarse. La GPL no prohíbe cobrar por el
   servicio ni requiere publicar el código de servidor que no se distribuye, pero **sí** el código
   GPL que se envía al navegador (WASM/worklet/bundles) y la obra combinada.
3. **Apache-2.0:** incluir una copia de la licencia y avisos de cambios; el archivo
   `LICENSES/Apache-2.0-msfa.txt` upstream y la mención en `NOTICE.txt`/`THIRD_PARTY.md` cubren
   msfa; si se distribuye un `.fwsc` con SDK JieLi, añadir aviso Apache-2.0 del SDK.
4. **MIT/CC0/CC BY/OFL:** conservar avisos MIT (DaisySP/Rings, Fukiai MIT si se usara), crédito
   CC BY 3.0 a Greg Sullivan si se distribuye el pack hip-hop, y OFL para Terminus. Las muestras
   CC0 no exigen atribución pero se recomienda mantener procedencia.
5. **Marcas:** “Felucca”, “Hügelton Instruments”, “M‑VAVE”, “FM‑1” son marcas de sus titulares;
   SLOOP/Felucca es firmware independiente no afiliado ni respaldado por M‑VAVE; no usar los
   nombres de forma que sugiera afiliación (SloopHub ya lo aclara en `THIRD_PARTY.md`/NOTICE).
6. **Sin garantía:** GPLv3/MIT/Apache se distribuyen “AS IS”; no prometer soporte del fabricante.
7. **Datos de usuario:** los `.sloopsong` subidos son contenido de usuario; la licencia del código
   no cambia su titularidad; evitar registrar datos personales en logs (SloopHub ya registra solo
   códigos seguros de error; no exponer variables de entorno/credenciales en documentación).

### 8.4 Compatibilidad con la licencia actual de SloopHub

- **SloopHub es GPL-3.0-only** desde D21 por incorporar `sloop-preview.wasm` y
  `preview-worklet.js` (GPL-3.0-only) y datos derivados del repo GPL; la obra combinada se
  distribuye bajo GPL-3.0-only (`LICENSE`, `THIRD_PARTY.md`, `public/sloop/NOTICE.txt`). Es
  **compatible** con firmware/editor GPL-3.0-only, msfa Apache-2.0, DaisySP/Rings MIT, samples
  CC0, Terminus OFL (como recurso separado) y datos propios.
- **Punto de atención:** los iconos Fukiai de SloopHub (`public/fukiai`, **HPL 1.0**) no son los
  del editor oficial (MIT); la cláusula no comercial puede ser incompatible con la libertad de
  redistribución comercial de GPL-3.0. Es un riesgo preexistente (H6), no derivado del motor.
  También revisar que cualquier recurso gráfico/fuente/asset futuro no introduzca restricciones
  adicionales.
- **Atribución:** mantener los avisos ya existentes; si en el futuro se porta código del editor
  (`SMF`, `ROLL`, etc.), añadir copyright de Leo Kuroshita/Hügelton Instruments y la misma
  licencia GPL-3.0-only con enlace al commit. Alternativamente reimplementar desde la
  especificación de §3/§4 para reducir acoplamiento (la especificación es documentación propia).
- **Cambios de este encargo:** solo documentación (`docs/sloop-fm1-audit.md` y `.ai/*.md`); no se
  modificó código, dependencias, base de datos, reproductor ni firmware. No se hicieron commits ni
  despliegues.

### 8.5 Implicaciones de ofrecer SloopHub como servicio web (SaaS)

- **GPLv3 vs AGPL:** GPL-3.0 **no** es AGPL; ejecutar el software en un servidor y servir solo
  respuestas no obliga por sí solo a publicar el código del servidor. **Pero** SloopHub sirve a
  cada visitante el WASM y el worklet GPL (y el bundle JS que los integra): eso es **conveying**
  de copias del programa al usuario, por lo que sí aplican las obligaciones de GPLv3: licencia,
  avisos y **oferta de fuente correspondiente** accesible a los usuarios de la web (repo/enlace
  en la UI/`NOTICE`), además de permitir la redistribución y modificación por terceros.
- **Si el futuro conversor se ejecuta en cliente** (recomendado), el código del conversor forma
  parte del bundle GPL distribuido → misma licencia GPL-3.0-only y fuente. Si se ejecutara solo en
  servidor sin enviarlo al navegador, GPLv3 no exigiría su fuente por sí sola (pero SloopHub ya
  es GPL-3.0-only por el motor; mantener la coherencia del proyecto es lo simple y seguro).
- **Fuente:** la oferta de fuente debe cubrir el binario exacto servido (commit fijado) y las
  modificaciones; `public/sloop/NOTICE.txt` y este repo lo hacen; incluir en el sitio un enlace
  visible (README/help/`NOTICE`) y no retirarlo en producción.
- **Marcas y contenido de usuario:** no usar marcas de M‑VAVE/Felucca como propias; los
  `.sloopsong` de usuarios no se relicencian por la GPL del código; si se ofrecen portadas/samples
  subidos, revisar derechos de autor del usuario (SloopHub ya rechaza audio y solo acepta
  `.sloopsong` + portada).
- **Terceros del hosting:** Supabase/R2/Vercel tienen sus propios términos; no afectan a la GPL
  del código, pero no se deben incluir credenciales en el repo/documentación (`publicar` solo
  variables en el proveedor; este documento no contiene valores).

---

## Apéndices

### Apéndice A — Parámetros de pista (`TP`, 0..62) y globales (`GP`, 0..49)

> Extraídos de `firmware/src/params.c` (2.8.5) y verificados con `lib/sloop/tables.json`. Los
> parámetros `P_E0..P_E7` (63..70) son propios de cada motor (8 descriptores por motor; ver
> `firmware/src/eng_*.c` y `tables.json.engines[].edit`). `P_COUNT=71` (ids 0..70).
> Formato: **id · nombre corto · rango · defecto**.

**Pista (0..62):**

| ID | Nombre | Rango | Def. | ID | Nombre | Rango | Def. | ID | Nombre | Rango | Def. |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | LVL | 0..127 | 104 | 21 | SWG (arp) | 0..100 | 0 | 42 | DTUNE | 0..127 | 40 |
| 1 | ATK | 0..127 | 10 | 22 | PROB | 0..127 | 127 | 43 | PAN | −64..63 | 0 |
| 2 | DEC | 0..127 | 70 | 23 | HOLD | 0..1 | 0 | 44 | MUTE | 0..1 | 0 |
| 3 | SUS | 0..127 | 90 | 24 | ORD | 0..1 | 0 | 45 | SLCR | 0..2 | 0 |
| 4 | REL | 0..127 | 60 | 25 | ROOT | 0..11 | 0 | 46 | PAT | 1..16 | 1 |
| 5 | FLT (env) | −64..63 | 0 | 26 | SCL | 0..15 | 0 | 47 | RATE (slicer) | 0..5 | 1 |
| 6 | PIT (env) | −64..63 | 0 | 27 | QNT | 0..2 | 0 | 48 | DEPTH | 0..127 | 127 |
| 7 | SHP (env) | −64..63 | 0 | 28 | TRN | −24..24 | 0 | 49 | CHORD | 0..5 | 0 |
| 8 | FX (trim) | −64..63 | 0 | 29 | LEN | 1..64 | 16 | 50 | FILT (track) | −64..63 | 0 |
| 9 | RATE (LFO) | 0..127 | 60 | 30 | DIV | 0..8 | 2 | 51 | STRUM | −60..60 | 0 |
| 10 | WAVE | 0..4 | 0 | 31 | SWG (track) | 0..100 | 0 | 52 | VLEAD | 0..1 | 0 |
| 11 | PHS | 0..127 | 0 | 32 | GATE | 1..127 | 64 | 53 | INSRT | 0..8 | 0 |
| 12 | FADE | 0..127 | 0 | 33 | DST | 0..127 | 0 | 54 | INS A | 0..127 | 64 |
| 13 | PIT (LFO) | −64..63 | 0 | 34 | CHO | 0..127 | 0 | 55 | INS B | 0..127 | 96 |
| 14 | FLT (LFO) | −64..63 | 0 | 35 | DLY | 0..127 | 0 | 56 | INS C | 0..127 | 96 |
| 15 | SHP (LFO) | −64..63 | 0 | 36 | REV | 0..127 | 0 | 57 | MIX (INS) | 0..127 | 127 |
| 16 | AMP | 0..127 | 0 | 37 | VCE | 0..3 | 0 | 58 | TYPE (ANALOG) | 0..2 | 0 |
| 17 | MODE (arp) | 0..14 | 0 | 38 | GLD | 0..127 | 0 | 59 | ESYNC | 0..1 | 0 |
| 18 | RATE (arp) | 0..5 | 2 | 39 | GLMOD | 0..1 | 0 | 60 | SYNC (LFO2) | 0..10 | 0 |
| 19 | OCT | 1..4 | 1 | 40 | PRIO | 0..2 | 0 | 61 | TRIG | 0..1 | 0 |
| 20 | GATE (arp) | 1..127 | 64 | 41 | ALLOC | 0..1 | 0 | 62 | POL (LFO2) | 0..1 | 0 |

**Globales (0..49):**

| ID | Nombre | Rango | Def. | ID | Nombre | Rango | Def. |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | BPM | 40..240 | 90 | 25 | LVL (drums) | 0..127 | 100 |
| 1 | SWING | 0..100 | 0 | 26 | REV (drums) | 0..127 | 16 |
| 2 | CLICK | 0..2 | 0 | 27 | DUST | 0..127 | 0 |
| 3 | TUNE | −50..50 | 0 | 28 | DUCK | 0..127 | 0 |
| 4 | TIME (delay) | 0..8 | 1 | 29 | FILT | −64..63 | 0 |
| 5 | FDBK | 0..120 | 60 | 30 | ROLL | 0..4 | 1 |
| 6 | COLR | 0..127 | 70 | 31 | NEW | 0..1 | 0 |
| 7 | MIX (delay) | 0..127 | 90 | 32 | DLY (drums) | 0..127 | 0 |
| 8 | SIZE (reverb) | 0..127 | 90 | 33 | CH1 | 0..16 | 1 |
| 9 | DAMP | 0..127 | 60 | 34 | CH2 | 0..16 | 2 |
| 10 | CRT | 0..127 | 40 | 35 | CH3 | 0..16 | 3 |
| 11 | CDP | 0..127 | 60 | 36 | OTHER | 0..1 | 0 |
| 12 | OUT (MIDI) | 0..1 | 0 | 37 | SRC (texture) | 0..10 | 0 |
| 13 | SYNC | 0..2 | 0 | 38 | LEVEL (texture) | 0..127 | 64 |
| 14 | IN (MIDI) | 0..17 | 0 | 39 | TONE (texture) | −64..63 | 0 |
| 15 | CPU/INFO | 0..0 | 0 | 40 | MOVE (texture) | 0..127 | 40 |
| 16 | SECT | 1..4 | 1 | 41 | RATE (texture) | 0..4 | 2 |
| 17 | NAME | 0..0 | 0 | 42 | WHEN (texture) | 0..1 | 0 |
| 18 | LOAD | 0..1 | 0 | 43 | DUCK (texture) | 0..1 | 0 |
| 19 | SAVE | 0..1 | 0 | 44 | BEND | 1..12 | 2 |
| 20 | ENG | 0..11 | 0 | 45 | FX CH | 0..16 | 0 |
| 21 | SET | 0..1 | 0 | 46 | DR MAP | 0..1 | 0 |
| 22 | CLRSQ | 0..1 | 0 | 47 | REMOTE | 0..16 | 0 |
| 23 | INIT | 0..1 | 0 | 48 | CLOCK | 0..1 | 0 |
| 24 | CH4 (drums) | 0..16 | 10 | 49 | FADE | 0..15 | 0 |

> Nota: `G_TXSRC`=37; en FUN6 la textura se empaqueta en `rsv`/`g[15]`/`g[24]` (v. §3.2). Los
> globales 12–15, 24, 33–36 y 44–49 son ajustes de dispositivo/UI y no se persisten en FUN6 (salvo
> los bytes empaquetados indicados).

### Apéndice B — Motores y 153 presets de fábrica (2.8.5)

| Motor (índice) | Nº | Presets de fábrica |
| --- | --- | --- |
| ANALOG (0) | 22 | 808 BOOM, 808 DIRTY, SUB BASS, 808 SLIDE, ACID 303, PLUGG BASS, REESE, WOBBLE, FUNK BASS, G-FUNK LD, TRAP PLUCK, SYN BRASS, SUPERSAW, WARM PAD, DARK STR, ATMOS PAD, PAN FLUTE, FAT LEAD, MONO BASS, PWM LEAD, SAW BASS, SINE PAD |
| DIGITAL (1) | 22 | RHODES, DX RHODES, WURLI, CLAV, M1 PIANO, AFRO KEYS, TRAP BELL, MUSIC BOX, MARIMBA, KALIMBA, PLUGG BELL, GLASS PAD, FM BASS, STEEL DRUM, GLOCKEN, CELESTA, XYLOPHONE, HARP, BASS GTR, TUBE BELL, FM PLUCK, FM GRAND |
| PHASE (2) | 8 | CZ BASS, SOFT KEYS, CZ STRING, RESO PLUCK, CZ BRASS, CZ LEAD, CZ PAD, CZ RESO |
| LOFI (3) | 8 | GAME LEAD, GB BASS, 8BIT ARP, NES BASS, CHIP CHORD, 1BIT BEEP, WAVE LEAD, CHIP NOISE |
| SAMPLE (4) | 11 | GRAND PNO, UP BASS, VIBES, HORN STAB, STRING STB, LOFI FLUTE, SCRATCH, GM KIT, DUSTY PNO, LOFI KEYS, DEEP BASS |
| VOICE (5) | 7 | CHOIR AAH, SOUL OOH, TALKBOX, WOW BASS, HARMONICA, ROBOT, VOX PAD |
| TRIO (6) | 14 | FAT BASS, MIN STAB, MIN7 STAB, RAVE STAB, DUB CHORD, SAW PAD, SYNC LEAD, HOOVER, ACCORDION, ENSEMBLE, 80S POLY, SQR LEAD, POWER STAB, PULSE PAD |
| WHEEL (7) | 8 | SOUL ORGAN, GOSPEL, JAZZ ORGAN, DIRTY B3, HOUSE ORGN, ROCK ORGAN, CHAPEL, REGGAE ORG |
| GRAIN (8) | 8 | LOFI CLOUD, VIBE HAZE, FLUTE DUST, STR CLOUD, SHIMMER, DRONE, PNO FREEZE, HORN CLOUD |
| FM6 (9) | 8 | TINE EP, GLASS BELL, ROUND BASS, BRASS SECT, SOFT PAD, WOOD BARS, DRAWBARS, NYLON PICK (banco usuario B1–B27 aparte, 27 parches) |
| PHYS (10) | 26 | BELL TREE, MODAL BAR, STR PLUCK, BOWED MTL, THUMB PNO, HAND DRUM, MEMB TOMS, SITAR, PHYS HARP, NYLON GTR, STEEL GTR, MUTED GTR, PLUCK BASS, KOTO, BANJO, CELLO BOW, TANPURA, CHIMES, BIG BELL, VIBRA BAR, GLASS BOWL, STEEL PAN, WOOD BLOCK, TABLA, CONGA, TIMPANI |
| NOISE (11) | 11 | WIND, RAIN, NZ ARCADE, NZ METAL, OCEAN, VINYL, HISS, RISER, NZ SNARE, BITCRUSH, RADIO |

### Apéndice C — Batería: lanes, notas GM y kits

**Lanes (16) y nota GM:**

| Lane | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Nombre | KICK | KICK 2 | SNARE | CLAP | HAT | OPEN HAT | PEDAL | RIM | SNARE 2 | LOW TOM | HI TOM | CRASH | RIDE | SHAKER | CONGA | COWBELL |
| Nota GM | 36 | 35 | 38 | 39 | 42 | 46 | 44 | 37 | 40 | 43 | 48 | 49 | 51 | 70 | 63 | 56 |

**Kits (46 índices):** 0 ACOUSTIC, 1 DEEP, 2 TIGHT, 3 BRIGHT, 4 DUST (muestreados); 5 808, 6 909,
7 606, 8 80S, 9 VINTAGE, 10 TRAP, 11 DRILL, 12 BOOMBAP, 13 LO-FI, 14 PHONK, 15 HOUSE, 16 D.HOUSE,
17 TECHNO, 18 MINIMAL, 19 ELECTRO, 20 DISCO, 21 GARAGE, 22 JUNGLE, 23 DUBSTEP, 24 DEMBOW,
25 AMAPIANO, 26 AFRO, 27 LATIN, 28 TRIBAL, 29 SYNTHWV, 30 CHIP, 31 ARCADE, 32 GLITCH, 33 INDUSTR,
34 HYPER, 35 AMBIENT, 36 JAZZ; 37 USR1, 38 USR2, 39 USR3, 40 USR4, 41 USR3+4; 42 SYN1, 43 SYN2,
44 SYN3, 45 SYN4. **Fábrica/autocontenidos: 0..36**; 37..45 dependen de flash del dispositivo.

### Apéndice D — Fuentes primarias y comandos de verificación

- **Firmware/editor oficial (clon local `v2.8.5` commit `bac9c05`):**
  `firmware/src/core.h`, `params.c`, `engines.c`, `eng_*.c`, `seq.c`, `drums.c`, `arranger.h`,
  `arranger.c`, `arranger_scene.c`, `project.c`, `storage.c`, `editor.c`, `midi_uart.c`,
  `host/preview.c`, `tools/gen_samples.py`, `tools/build_preview.py`, `web/editor.html`,
  `web/EDITOR_PROTOCOL.md`, `LICENSING.md`, `LICENSE`, `LICENSES/Apache-2.0-msfa.txt`,
  `web/FUKIAI-LICENSE.txt`, `assets/fonts/Terminus-LICENSE.txt`,
  `assets/samples-cc0/ATTRIBUTION.txt`, `assets/hiphop-pack/CREDITS.txt`, `README.md`,
  `GUIDE.md`, `SLOOP.md`, `RAM.md`.
- **SloopHub:** `lib/sloopsong.ts`, `lib/sloop/constants.ts`, `lib/sloop/tables.json`,
  `lib/sloop/snapshot.ts`, `lib/sloop/firmware-audio.ts`, `lib/sloop/engine.ts`,
  `lib/sloop/playback.ts`, `lib/sloop/render.ts`, `lib/sloop/wav.ts`,
  `lib/sloop/song-source.ts`, `lib/upload.ts`, `public/sloop/NOTICE.txt`, `THIRD_PARTY.md`,
  `LICENSE`, `docs/sloop-integration.md`, `techno01.sloopsong`.
- **Verificación de esta auditoría:**
  - `node /tmp/opencode/smf-audit.cjs` → resultados de §4.10 (SMF/ROLL extraídos de
    `web/editor.html`; no toca el repo).
  - Inspección de `techno01.sloopsong` con Node: claves `format/version/name/firmware/date/order/
    objects`, `order` 36 B, objeto 0 `len 3816`, CRC y FNV verificados por `parseSloopSong` en
    tests.
  - `grep -n` de símbolos en el clon oficial para límites/constantes citadas; recuento de presets
    de fábrica por fuente (153) y comparación con `tables.json` (115 nombres).
- **No verificado:** unidad FM-1 física, compilación/render del WASM desde cero (se usa el binario
  fijado con sha256), releases/changelog remotos (solo tag local), comportamiento de hardware con
  flash UC25HQ80, y pruebas E2E de SloopHub en producción en este encargo (no se tocó código).
