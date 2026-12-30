# Integración del motor musical de SLOOP FM1 en SloopHub

> Análisis técnico y estrategia de integración. Fecha: 2026-12-29.
> Fuente analizada: clon del repositorio oficial en `/tmp/opencode/sloop-fm1`
> (fuera de este repositorio).

## 1. Resumen ejecutivo

- El editor oficial **no tiene un motor musical en JavaScript**: el audio lo produce el
  **firmware real compilado a WebAssembly** (`sloop-preview.wasm`, 796 155 bytes, 0 imports),
  cargado dentro de un `AudioWorklet` (`preview-worklet.js`). Ese WASM es el DSP, el reloj y el
  secuenciador del firmware (SLOOP 2.8.5) con hardware y flash de usuario sustituidos por RAM.
- El editor oficial **sabe leer el contenedor `.sloopsong`** (JSON con objetos base64 + CRC32),
  pero **no sabe decodificar el proyecto FUN6 en JavaScript**: el proyecto se escribe en la FM-1
  y es el firmware C (`firmware/src/project.c`) quien lo interpreta. Por eso el editor **no puede
  reproducir un `.sloopsong` sin hardware**: su preview toca el estado del dispositivo conectado
  (o del dispositivo simulado `?mock=1`, cuyo formato de backup es JSON, no FUN6; comprobado:
  el mock rechaza el objeto 0 FUN6 con `rc=2`).
- SloopHub **ya tiene** subida autenticada, validación del contenedor, almacenamiento (local/R2)
  y descarga verificada por SHA-256. Le falta la **decodificación completa de FUN6** y el puente
  al motor WASM.
- Estrategia: **vendorizar el WASM y el worklet oficiales** (GPL-3.0-only, sin modificar),
  escribir en SloopHub el **decodificador FUN6 → estado del motor** (isomorfo navegador/servidor,
  a partir del formato documentado en `firmware/src/project.c` y `core.h`) y un adaptador de
  navegador (AudioContext 44.1 kHz + AudioWorklet) con UI propia de SloopHub.
- Licencia: el código de SLOOP/Felucca es **GPL-3.0-only**. Incorporar el WASM/worklet obliga a
  distribuir SloopHub como obra combinada bajo **GPL-3.0-only** con atribución y oferta de
  fuente. Decisión registrada (D21). No se copia la interfaz del editor.

## 2. Referencias oficiales fijadas

| Dato | Valor |
| --- | --- |
| Repositorio | `https://github.com/isod89/sloop-fm1` (rama `main`) |
| Commit | `bac9c05ea7627449405aa10e48da21d75b6c8c56` |
| Fecha / versión | 2026-11-03 · **SLOOP 2.8.5** (Felucca) |
| Editor en vivo | `https://isod89.github.io/sloop-fm1/webapp/editor/` (sirve `docs/webapp/editor/`) |
| WASM | `docs/webapp/editor/sloop-preview.wasm` · 796 155 bytes · sha256 `6cecf8ee73bfbc6f653e6dbdce2371183813083b1269af208109d45ee28c2fb0` (idéntico al servido en vivo) |
| Worklet | `web/preview-worklet.js` · idéntico al servido en vivo (`docs/webapp/editor/preview-worklet.js`) |
| Wrapper | `web/preview.js` (idéntico al servido en vivo) |

## 3. Licencias verificadas

Documentos: `LICENSING.md`, `LICENSE` (GPL-3.0), `LICENSES/Apache-2.0-msfa.txt`,
`web/FUKIAI-LICENSE.txt`, `assets/fonts/Terminus-LICENSE.txt`,
`assets/samples-cc0/ATTRIBUTION.txt`.

| Material | Licencia | Dónde | ¿Se usa en SloopHub? |
| --- | --- | --- | --- |
| Firmware SLOOP/Felucca (`firmware/`), web del editor (`web/`), tests, `tools/` | **GPL-3.0-only** | Cabeceras `SPDX-License-Identifier: GPL-3.0-only` | Sí: el WASM derivado de `firmware/` y el worklet de `web/` |
| `sloop-preview.wasm` (compilado de `firmware/host/preview.c` + `firmware/src/*`) | **GPL-3.0-only** | `docs/webapp/editor/sloop-preview.wasm` | Sí, verbatim |
| Samples internos del motor SAMPLE/GRAIN (VSCO-2 CE, VCSL, Sonic Pi) | **CC0 1.0** | `assets/samples-cc0/ATTRIBUTION.txt`, generados a `felucca_samples.h` | Incluidos dentro del WASM; atribución en NOTICE |
| msfa (núcleo FM6, de Dexed) | **Apache-2.0** | `firmware/src/fm6_core.c`, `LICENSES/Apache-2.0-msfa.txt` | Incluido dentro del WASM |
| Modelos PHYS (DaisySP, Rings) | **MIT** | `firmware/src/phys_dsp.c`, `phys_symp.c` | Incluidos dentro del WASM |
| CrispyZebra (oscilador PHASE) | **GPL-3.0** | `firmware/src/eng_phase.c` | Incluido dentro del WASM |
| Fuente Fukiai del editor (`web/fukiai.ttf`) | MIT (Hügelton) | `web/FUKIAI-LICENSE.txt` | No (SloopHub ya usa sus propios iconos Fukiai HPL 1.0) |
| Terminus | OFL 1.1 | `assets/fonts/Terminus-LICENSE.txt` | No (SloopHub ya tiene Terminus propio) |
| Felucca Assets (Hügelton Sample Pack de `gen_waves.py`) | No GPL; no publicado | `LICENSING.md` | No: SLOOP no lo incluye |

**Consecuencia legal**: al distribuir el WASM y el worklet dentro de SloopHub, la obra combinada
debe distribuirse bajo GPL-3.0-only, entregando el código fuente correspondiente (repo de
SloopHub + repo oficial en el commit fijado) y conservando avisos. No se distribuyen binarios
aparte. Ver `public/sloop/NOTICE.txt`, `LICENSE` y `THIRD_PARTY.md`.

## 4. Arquitectura del proyecto oficial

### 4.1 Mapa de componentes

| Funcionalidad | Archivos / funciones / estructuras exactas | Reutilizable en SloopHub |
| --- | --- | --- |
| Motor de audio y síntesis | `firmware/src/engines.c` (`ENGINES[12]`), `eng_analog.c`, `eng_digital.c`, `eng_phase.c`, `eng_lofi.c`, `eng_sample.c`, `eng_formant.c` (VOICE), `eng_trio.c`, `eng_drawbar.c` (WHEEL), `eng_grain.c`, `eng_fm6.c` + `fm6_core.c` (FM6), `eng_phys.c` + `phys_dsp.c` + `phys_symp.c`, `eng_noise.c`; `voice.c` (`sound_change`, `engine_block`), `drums.c`, `drum_synth.c`, `fx.c`, `dsp.c` (`CTL = 32` frames/block), `core.h` (`FS = 44100`, `NENGINES = 12` con `FELUCCA_SLICE = 0`, `NSTEP = 64`, `NLOCK = 24`) | **Directa** vía `sloop-preview.wasm` (verbatim) |
| Adaptador WASM | `firmware/host/preview.c`: `preview_init`, `preview_buffer`, `preview_frames` (=32), `preview_rate` (=44100), `preview_track`, `preview_param`, `preview_global`, `preview_select`, `preview_step`, `preview_locks`, `preview_fm6`, `preview_sample`, `preview_kit`, `preview_hit`, `preview_note`, `preview_play`, `preview_position`, `preview_panic`, `preview_render`; `user_flash[4][0x14000]` en RAM; sin `arranger.c`, sin `fm6_bank.c`, sin flash ni USB | **Directa** (compilado en el WASM) |
| Compilación del WASM | `tools/build_preview.py` (clang `--target=wasm32` + `wasm-ld` con `tools/wasm_shim`, o `emcc`); genera `felucca_tables.h`, `felucca_samples.h`, `felucca_drumkits.h`, `felucca_fm6.h`; memoria inicial 16 MiB, stack 128 KiB, 19 exports `preview_*` | No se recompila en SloopHub; se fija el binario publicado y su sha256 (sin toolchain WASM en la máquina) |
| AudioWorklet | `web/preview-worklet.js`: clase `FirmwareAudio` (`sync(state)`, `render(l, r)`, `transport()`), `SloopProcessor` (procesador `sloop-preview`; mensajes `state`, `play`, `note`, `hit`, `panic`; emite `peak` cada 4096 frames y `transport.positions` al cambiar) | **Directa** (verbatim, GPL-3.0-only) |
| Wrapper de navegador | `web/preview.js`: clase `LocalPreview` (`start`, `load`, `sync`, `play`, `note`, `hit`, `panic`, `setVolume`, `close`); `AudioContext({sampleRate: 44100})`, exige 44.1 kHz, `audioWorklet.addModule`, `AudioWorkletNode('sloop-preview')`, `GainNode` | **Adaptada** (reescrita en TypeScript como `lib/sloop/engine.ts`, misma lógica) |
| Parser `.sloopsong` (contenedor) | `web/editor.html` bloque PROTO (líneas 1215–4517): `SONGF` (2649), `songObjects` (2694), `songCapture` (2677), `songLoad` (2709), `bkReadObj`/`bkWriteObj` (2656/2663) | **Sustituida** por `lib/sloopsong.ts` de SloopHub (ya existe, se amplía) |
| Proyecto FUN6 (datos) | `firmware/src/project.c`: `project_t`, `proj_trk_t`, `plock_t`, `step_t`, `dstep_t`, `PROJ_MAGIC = 0x46554E36` ("FUN6"), `proj_import`/`proj_export`, `project_apply`; `core.h`: `step_t` (10 B), `dstep_t` (10 B), `plock_t` (4 B) | **Reimplementada** en SloopHub (`lib/sloopsong.ts` isomorfo) a partir del formato; no existe decodificador JS oficial |
| Tablas del formato | `firmware/src/params.c` (`TP` 63 parámetros de pista + `GP` 50 globales), `engines.c` (12 motores y presets de fábrica), `core.h` (`P_*`, `G_*`), `web/editor.html` (`makeMockDevice` 2918: `TP`, `GP`, `ENG`, `KIT`, `DRUM_LANES` 1343, `FM6.INIT_PK`, `FM6.FACTORY_PK`) | **Datos reutilizados** (nombres, valores por defecto, parches FM6 de fábrica) con atribución GPL-3.0-only |
| Secuenciador y reloj | `firmware/src/seq.c` (un reloj sample-accurate; `transport_req`, `seq_tick`, steps, micro, locks, fill, swing, ratchets, arp), `preview_play`, `preview_position(k)` → índice de paso 0..63 o −1 | **Directa** dentro del WASM |
| Piano roll (UI) | `web/editor.html`: `rollAt`, `rollApply`, `rollNoteAt`, `rollColors`, `renderSteps`, etc. | **No se copia**: UI del editor; SloopHub dibuja su propia visualización desde los pasos decodificados |
| Patrones de batería | `dstep_t` (16 lanes: `on[2]`, `lvl[4]` 2 bits/lane, `rat[4]` 2 bits/lane), `drums.c`, `drum_synth.c`, `KIT` (`P_E0` de la pista 4 = índice de kit; `DRUM_LANES` 16 nombres: KICK, KICK 2, SNARE, CLAP, HAT, OPEN HAT, PEDAL, RIM, SNARE 2, LOW TOM, HI TOM, CRASH, RIDE, SHAKER, CONGA, COWBELL) | Datos **decodificados** por SloopHub; audio **directo** en el WASM |
| Presets e instrumentos | Por pista: `engine` (0–11), `preset` (índice en la tabla de fábrica del motor), `p[71]` (53 params `P_LEVEL..P_VLEAD` + 10 `P_ITYPE..P_LPOL` en `x[10]` + 8 `P_E0..P_E7`); el proyecto guarda **todos los parámetros**, no una referencia al preset: el preset es una etiqueta y el sonido viaja en el proyecto. Presets de usuario (objetos 6–7) no son necesarios para reproducir. FM6: `P_E7` = PTCH; F1–F8 = 8 parches de fábrica (`FM6_FACTORY[]` en `felucca_fm6.h`, `FM6.FACTORY_PK` en el editor); B1–B27 = banco de usuario (objeto 8, **no** en `.sloopsong`); `preview_fm6(k)` recibe el parche empaquetado de 128 bytes | Motor/presets **directos** en WASM; nombres y parches de fábrica como datos |
| Samples | `eng_sample.c` (SAMPLE: 8 sets internos + `USR1..USR4`), `eng_grain.c` (GRAIN: ídem), `eng_slice.c` (SLICE, **no compilado**: `FELUCCA_SLICE 0`), `eng_drawbar.c`; slots de usuario = 80 KiB por slot en flash (objetos 32–35: `FSMP` + ADPCM IMA 4 bits, `EDITOR_PROTOCOL.md`); `preview_sample(k)` permite cargarlos en RAM; sets internos = IMA ADPCM CC0 dentro del WASM (`felucca_samples.h`) | Sets internos **directos**; samples de usuario **no viajan en `.sloopsong`** (solo se detectan referencias) |
| Secciones A–D | Objetos 2–5 del `.sloopsong`, cada uno un proyecto FUN6 completo (`st.slots[id-2]` en el mock; `proj_slot[4]` en firmware); `firmware/src/arranger.h`: `arr_config_t {count, loop, reserved[2], entry[16]{scene, bars}}`, `arr_valid`, `arr_begin`, `arr_next`, `arr_elapse`; `arranger.c`, `arranger_scene.c`, `ui_song.c`; reloj: compás 4/4 = `FS·240/BPM` muestras | **No está en el WASM**: el orden se orquesta en el adaptador de SloopHub |
| Control de BPM y sincronización | `g[0] = G_BPM` (40–240) en el proyecto; `seq.c` único reloj; `G_SWING` global; swing por pista (`P_SWG` p[31]); `DIV` por pista (`P_DIV` p[30]: 0 `1/4`, 1 `1/8`, 2 `1/16`, 3 `1/32`, 4 `8T`, 5 `16T`, 6 `1/2`, 7 `1BAR`, 8 `2BAR`); `LEN` `P_LEN` p[29] (1–64) | **Directo** en WASM |
| Mezclador | Por pista: `P_LEVEL` p[0], `P_PAN` p[39] (BIPCT −64..63), `P_MUTE` p[40] (0/1), envíos `P_DST` p[41], `P_CHO` p[42], `P_DLY` p[43], `P_REV` p[44]; solo: máscara `song.solo` (`preview_select(sel, solo)`); batería: nivel global `G_DRLVL`; master: `G_FILT`, `G_DUST`, `G_DUCK`, `G_LOVL`… (50 globales `GP`) | **Directo** en WASM (`preview_param`, `preview_select`, `preview_global`) |
| Exportación WAV | Editor: `wavFile` (2191) solo para samples; no hay render de canción a WAV en el navegador; LIVE graba por USB audio del hardware | **Propia**: render offline con el mismo WASM (clase `FirmwareAudio` en el hilo principal/worker) + codificador WAV PCM 16-bit 44.1 kHz en SloopHub |
| Protocolo con hardware | `web/EDITOR_PROTOCOL.md`, `firmware/src/editor.c` (comandos 1–71, SysEx `F0 7D 46 4C … F7`), `editor_live.c`, `editor_dsyn.c`, `editor_fm6.c` | **No necesario** (sin hardware); el WASM sustituye al dispositivo |
| Mock del editor | `makeMockDevice` (2918), `previewSnapshot` (3923): estado `{tracks:[{engine, preset, drum, fm6, p[71], step[64], dstep[64], micro[64], locks[], fill[16]}], g[50], sel, solo}` + `samples[]`, `kits[]` opcionales | **Esquema de estado reutilizado** (`previewSnapshot` es la interfaz exacta de `FirmwareAudio.sync`) |
| Tests oficiales | `tests/preview_test.mjs` (WASM vs C nativo por motor, secuencia, mute, stop, samples, protocolo→audio), `tests/run_preview_tests.sh`, `tests/preview_native.c` | Referencia de verificación; no se ejecuta el nativo (sin compilador C en esta máquina) |

### 4.2 Flujo de audio del editor oficial

1. `LocalPreview.start()` (gesto del usuario) → `AudioContext({sampleRate: 44100})` → `resume()`.
2. `load()`: `fetch('sloop-preview.wasm')` → `WebAssembly.compile` → `audioWorklet.addModule('preview-worklet.js')`
   → `new AudioWorkletNode(ctx, 'sloop-preview', {processorOptions:{module}})` → `GainNode` → `destination`.
3. El worklet crea `FirmwareAudio(module)`: `preview_init()`, obtiene `preview_buffer()`, `preview_frames()` (=32),
   `preview_render()` (buffer Float32 estéreo de 32 frames).
4. `sync(state)`: por pista llama `preview_track`, `preview_param` (solo cambios), `preview_step` (solo pasos cambiados),
   `preview_locks`, `preview_fm6`; `preview_select`, `preview_global`.
5. `play(true)` → `port.postMessage({type:'play', on:true})` → `preview_play(1)`. Cada bloque de 32 frames:
   `preview_render()` → salida; `preview_position(k)` para las 4 pistas → mensaje `transport.positions`;
   cada 4096 frames mensaje `peak`.
6. `panic()` → `preview_panic()` (detiene transporte, libera voces, ARP HOLD).
7. `close()` → `panic`, `disconnect`, `context.close()`.

## 5. Formato `.sloopsong`

### 5.1 Contenedor (JSON)

```
{
  "format": "sloop-song", "version": 1,
  "name": "…", "firmware": "FELUCCA SLOOP 2.8.5", "date": "ISO-8601",
  "order": "<base64 de 36 bytes> | null",
  "objects": [ { "id": 0|2|3|4|5, "len": N, "crc": CRC32, "data": "<base64>" } ]
}
```

- `id 0`: loop de trabajo (proyecto FUN6, 3 816 bytes). Obligatorio.
- `id 2..5`: secciones A, B, C, D (cada una un FUN6 de 3 816 bytes); solo se exportan las no vacías.
- `id 1`: ajustes del dispositivo; **no se guarda** en el archivo, solo se extrae de él el bloque
  `order` (36 bytes en el offset 48, cabecera `PER3` = `0x50455233`) si existe.
- `order` (36 bytes) = `arr_config_t`: `count` (1–16), `loop` (0/1), `reserved[2]`, y 16 entradas
  `{scene 0..3, bars 1..64}`.
- Validación oficial (`songObjects`): `format`, `version ≥ 1`, cada objeto `id ∈ {0,2,3,4,5}`,
  `base64` estricto, `len` = bytes reales, `crc32(data)` = `crc`, objeto 0 presente, `order` de 36
  bytes si existe. SloopHub añade validación de orden y de cada FUN6 de sección.

### 5.2 Proyecto FUN6 (binario, little-endian, 3 816 bytes)

| Offset | Tamaño | Campo |
| --- | --- | --- |
| 0 | 4 | magic `FUN6` (`0x46554E36`) |
| 4 | 4 | `size` = 3 816 |
| 8 | 64 | `g[32]` int16: globales 0–31 (`G_BPM`=0, `G_SWING`=1, `G_DRLVL`=24, `G_ENGSEL`=20, …) |
| 72 | 1 | `sel` pista seleccionada (0–3) |
| 73 | 1 | `drdly` = `G_DRDLY` (global 32) |
| 74 | 2 | reservado |
| 76 | 4 × 934 | 4 pistas (`proj_trk_t`) |
| 3 812 | 4 | FNV-1a 32 de los primeros 3 812 bytes |

Pista (`proj_trk_t`, 934 bytes):

| Offset local | Tamaño | Campo |
| --- | --- | --- |
| 0 | 106 | `p[53]` int16 = parámetros `P_LEVEL`(0) … `P_VLEAD`(52) (`P_LEN`=29, `P_DIV`=30, `P_ROOT`=25, `P_SCL`=26, `P_PAN`=39, `P_MUTE`=40, `P_DST`=41, `P_CHO`=42, `P_DLY`=43, `P_REV`=44, …) |
| 106 | 16 | `e[8]` int16 = `P_E0..P_E7` (63–70; en pistas 0–2 parámetros del motor/parche; en pista 4 `P_E0` = kit) |
| 122 | 10 | `x[10]` uint8 = `P_ITYPE..P_LPOL` (53–62, parámetros 2.6) |
| 132 | 1 | `engine` (0–11; pista 4 sin motor) |
| 133 | 1 | `preset` (índice en la tabla de fábrica del motor; 0xFF = sonido de otro firmware) |
| 134 | 640 | `step[64]` o `dstep[64]`, 10 bytes cada uno |
| 774 | 64 | `mf[64]`: 6 bits bajos = nudge (`−32..31`), 2 bits altos = condición de fill (`0` normal, `1` solo fill, `2` nunca fill) |
| 838 | 96 | `lock[24]` × 4 bytes `{step, param, int16 val}` (`step = 0xFF` libre) |

- `step_t` (pistas 0–2): `note[4]`, `n` (0–4 notas), `time` (0 NOTE, 1 TIE, 2 REST), `flags`
  (1 acento, 2 slide; `0x80` legato interno), `vel`, `lvl` (2 bits/nota), `rat` (2 bits/nota).
- `dstep_t` (pista 3): `on[2]` (bit por lane), `lvl[4]` (2 bits/lane), `rat[4]` (2 bits/lane).
- Motores: 0 ANALOG, 1 DIGITAL, 2 PHASE, 3 LOFI, 4 SAMPLE, 5 VOICE, 6 TRIO, 7 WHEEL, 8 GRAIN,
  9 FM6, 10 PHYS, 11 NOISE (`SLICE` existe en el árbol pero no se compila: `FELUCCA_SLICE 0`).

### 5.3 ¿Contiene el `.sloopsong` todos los recursos necesarios?

| Recurso | ¿En el `.sloopsong`? | Observación |
| --- | --- | --- |
| Patrones, notas, grooves, µ-timing, fills, parameter locks | **Sí** | En el FUN6 (0 y secciones 2–5) |
| Sonido de cada pista (todos los parámetros del motor) | **Sí** | `p[71]` + `engine` + `preset`; el sonido no depende del banco de presets |
| BPM, swing, tonalidad, escala, LEN/DIV | **Sí** | En el FUN6 / globales |
| Mezclador (nivel, pan, mute, envíos), filtro master, dust, duck | **Sí** | Parámetros de pista y globales 0–31 + `drdly` |
| Secciones A–D | **Solo las no vacías** (objetos 2–5) | El orden siempre (36 bytes) |
| Instrumentos de fábrica (motores, presets, kits de batería 0–36, sets SAMPLE/GRAIN internos, parches FM6 F1–F8) | **Sí (en el motor)** | Van dentro del WASM; no dependen del archivo |
| Samples de usuario USR1–USR4 (SAMPLE/GRAIN, kits `USR1..USR4`/`USR3+4`, textura `USRx`) | **No** | Viven en el flash del dispositivo (backup, objetos 32–35). Si el proyecto los referencia, suenan en silencio sin ellos |
| Banco de parches FM6 de usuario (B1–B27) | **No** | Backup, objeto 8. Si `P_E7 ≥ 8` el parche no está en el archivo |
| Kits de batería SYN1–SYN4 | **No** | Backup, objeto 9 |
| Presets de usuario (U01–U32) | No | No hacen falta: el proyecto guarda todo el sonido |
| Ajustes del dispositivo (MIDI, tema, sync, calibración) | No | No afectan a la reproducción musical salvo `G_TXSRC` (textura) que sí va en los globales del proyecto |

Conclusión: **un `.sloopsong` es autosuficiente si no referencia samples de usuario, parches
FM6 de banco ni kits SYN** (caso de `techno01.sloopsong`: ANALOG, GRAIN sobre set interno HORNS,
SAMPLE sobre set interno PIANO, DRUMS kit TECHNO, FM6 no usado). SloopHub debe **detectar** esas
referencias y avisar, sin inventar audio.

## 6. Compatibilidad con el firmware 2.8.5

- El commit fijado **es** la versión 2.8.5; el WASM publicado se compila de ese mismo árbol
  (`tools/build_preview.py` + `firmware/host/preview.c`).
- Desde SLOOP 2.6 el proyecto se escribe en formato **FUN6** (3 816 bytes); desde 2.7 el archivo
  de canción es `sloop-song` v1 con objetos 0 y 2–5 + `order`. 2.8.x no cambia el formato de
  canción ni FUN6 (2.8.5 solo añade detección de dos flashes en el firmware).
- SloopHub acepta `sloop-song` v1 con FUN6; rechaza con error 422 explicativo FUN1–FUN5 (el
  firmware los convierte al cargar; SloopHub no implementa esa conversión).
- El WASM expone 12 motores (sin SLICE) y `NSTEP = 64`, `NLOCK = 24`, `FS = 44100`.

## 7. Clasificación de reutilización

| Categoría | Elementos |
| --- | --- |
| **Reutilización directa (verbatim, GPL-3.0-only)** | `sloop-preview.wasm` (DSP + reloj + secuenciador + sets internos + parches FM6 de fábrica), `preview-worklet.js` (`FirmwareAudio`, `SloopProcessor`) |
| **Reutilización con adaptación** | Lógica de `preview.js` → `lib/sloop/engine.ts` (TS, AudioContext 44.1 kHz, worklet, volumen, errores); esquema de estado de `previewSnapshot` → `lib/sloop/snapshot.ts`; tablas de datos (`TP`, `GP`, `ENG`/presets, `KIT`, `DRUM_LANES`, `FM6.FACTORY_PK`, `INIT_PK`) → `lib/sloop/constants.ts`; validación del contenedor ya presente en `lib/sloopsong.ts` |
| **Implementación propia (no existe en JS oficial)** | Decodificador FUN6 → estado del motor; orquestación de secciones A–D y orden (el WASM no incluye `arranger.c`); detección de recursos externos; render offline + WAV; toda la UI (piano roll, rejilla de batería, mezclador, secciones) con la identidad de SloopHub |
| **No reutilizable / depende de hardware o de la UI del editor** | Protocolo SysEx/Web MIDI (`editor.c`), LIVE, grabación, editor de patrones/sonidos/FM6/tema, subida y CHOP de samples (`SMP_*`), `arranger.c` en firmware, UI del editor, fuente Fukiai/Terminus del editor, `eng_slice.c` (no compilado) |

## 8. Estrategia de integración en SloopHub

### 8.1 Módulos

```
public/sloop/
  sloop-preview.wasm     # verbatim del repo oficial (sha256 fijado)
  preview-worklet.js     # verbatim del repo oficial (GPL-3.0-only)
  NOTICE.txt             # origen, commit, sha256, licencia, oferta de fuente
lib/sloopsong.ts         # parser isomorfo (Uint8Array/DataView): contenedor + FUN6 completo + secciones + orden
lib/sloop/constants.ts   # motores, presets, kits, lanes, parámetros, globales, parches FM6 factory (datos)
lib/sloop/snapshot.ts    # Fun6Project -> estado del worklet (previewSnapshot-compatible)
lib/sloop/firmware-audio.ts # FirmwareAudio tipado (offline/render y tests; paridad con el worklet)
lib/sloop/engine.ts      # cliente: AudioContext 44.1k + AudioWorkletNode + mensajes
lib/sloop/wav.ts         # codificador WAV PCM 16-bit
lib/sloop/song-source.ts # fetch /api/songs/[slug]/source + parse
app/api/songs/[slug]/source/route.ts  # original inline (mismo resolveDownload, seeds -> redirect)
components/SloopPlayer.tsx            # reproductor nativo (Fase 1) + mezclador/visuales (Fase 2)
```

### 8.2 Flujo

1. **Subida** (ya existente): `POST /api/songs` → `parseSloopSong` (validación ampliada) → guarda el
   archivo original en R2/local y metadatos en `public.songs`. Sin cambios de esquema.
2. **Ficha** `/song/[slug]`: componente cliente `SloopPlayer` (cargado en el bundle de la página;
   el WASM/worklet solo se piden al pulsar play). `fetch('/api/songs/[slug]/source')` → bytes
   originales → `parseSloopSong` → `buildEngineState(loop)`.
3. **Motor**: gesto del usuario → `SloopEngine.start()` (AudioContext 44.1 kHz, WASM, worklet,
   `GainNode`) → `sync(state)` → `play(true)`. La UI se actualiza con `transport.positions` y
   `peak`; el tiempo se calcula con el reloj de audio y el BPM/longitud del loop.
4. **Secciones (Fase 2)**: cada objeto 2–5 se decodifica como proyecto independiente; reproducir
   una sección = `panic()` + `sync(estadoSeccion)` + `play(true)` (equivale a cargar la sección
   en la FM-1). El orden completo se orquesta en el adaptador contando compases
   (`4·60/BPM` segundos por compás).
5. **Mute/Solo (Fase 2)**: se reenvía al worklet el estado con `p[40]` o `solo` cambiados; el
   motor aplica el cambio en marcha (`preview_param` / `preview_select`), como en el editor.
6. **WAV (Fase 2)**: `FirmwareAudio` en el hilo principal con el mismo WASM,
   `sync(estado)` + `play(true)` + `render()` en bucle (sin tiempo real) → PCM → WAV.
7. **Descarga**: `GET /api/songs/[slug]/download` (existente) sirve el original byte a byte.

### 8.3 SSR y despliegue

- `lib/sloopsong.ts`, `lib/sloop/constants.ts`, `lib/sloop/snapshot.ts` son puros (sin DOM, sin
  `Buffer`): sirven en servidor (subida/metadatos/tests) y en cliente (decodificación).
- `engine.ts`, el componente de reproductor y la carga del WASM son `'use client'`; nada de
  `window`/`AudioContext` en el render de servidor. El WASM y el worklet se sirven como estáticos
  desde `public/sloop/` (mismo origen, necesario para `audioWorklet.addModule`).
- No hay variables de entorno ni cambios de BD nuevos; sigue funcionando sin `DATABASE_URL`
  (build) y con PGlite/R2/Supabase.

### 8.4 Pruebas y verificación

- **Node (en `npm test`)**: decodificación FUN6 de `techno01.sloopsong` (BPM, motores, presets,
  notas, batería, µ-timing, locks), secciones/orden sintéticos, snapshot, render WASM real
  (energía, muestras finitas y acotadas, transporte), paridad `FirmwareAudio` TS vs worklet JS,
  WAV.
- **Paridad con el editor oficial** (script de auditoría fuera del repo): el estado construido
  por SloopHub se carga en el `makeMockDevice` del editor oficial (formato JSON del mock) y se
  renderiza con `previewSnapshot` + `FirmwareAudio` oficiales; el audio debe ser idéntico
  muestra a muestra. (El editor oficial no puede cargar el FUN6 real sin hardware; se compara el
  pipeline de audio y el estado resultante.)
- **PoC ya ejecutada (2026-12-29)**: WASM oficial + `FirmwareAudio` oficial en Node con
  `techno01.sloopsong` → 2 s de audio, suma de |L|+|R| = 27 189, pico 0,5491, todo finito,
  `preview_position` avanza `[1,17,1,1]`, 0 imports.
- **Navegador (Playwright, local aislado)**: subida real y reproducción en `/song/<slug>`.

## 9. Limitaciones conocidas

- Sin samples de usuario ni banco FM6/kits SYN en `.sloopsong`: se avisa cuando el proyecto los
  referencia; no se sustituyen por audio genérico.
- `AudioContext` a 44.1 kHz puede no estar disponible en algunos dispositivos; se muestra error.
- El WASM no trae `arranger.c`: el cambio de sección se orquesta en JS (reinicio de transporte en
  el límite de compás).
- Proyectos FUN1–FUN5 no soportados (el firmware 2.8.5 escribe FUN6).
- El editor oficial en modo mock no acepta FUN6 (su backup es JSON); la comparación de audio se
  hace contra su pipeline de estado/preview con el mismo WASM.
- No se recompila el WASM en SloopHub: se fija el binario publicado con su sha256 y se enlaza la
  fuente y el script de build oficiales.

## 10. Implementación realizada y verificación (2026-12-29)

### 10.1 Módulos entregados

| Archivo | Papel |
| --- | --- |
| `public/sloop/sloop-preview.wasm`, `preview-worklet.js`, `NOTICE.txt` | Motor y worklet oficiales verbatim (sha256 fijados) + aviso de licencia/fuente |
| `lib/sloop/tables.json`, `lib/sloop/constants.ts` | Tablas del formato 2.8.5 (12 motores y presets de fábrica, 63 parámetros de pista, 50 globales, 46 kits, 16 lanes, 8 parches FM6 factory + init) |
| `lib/sloopsong.ts` | Parser isomorfo (sin Node): contenedor, FUN6 completo, secciones 2–5, orden estricto, duraciones reales, `externalResources` |
| `lib/sloop/snapshot.ts` | `buildWorkletState`, `buildSectionState`, `buildSongEntryState` (globales del loop base salvo `G_DRLVL`/`G_DRREV`/`G_DRDLY`, como `proj_apply(p, 0)`) |
| `lib/sloop/firmware-audio.ts` | `FirmwareAudio` tipado (misma lógica que el worklet; offline y tests) |
| `lib/sloop/engine.ts` | `SloopEngine`: AudioContext 44,1 kHz, AudioWorklet `sloop-preview`, volumen, pausa por `suspend()`, `restart` |
| `lib/sloop/song-source.ts` | `fetchSloopSong(slug)` contra `/api/songs/[slug]/source` con caché y errores en español |
| `lib/sloop/render.ts`, `lib/sloop/wav.ts` | Render offline por segmentos (frames exactos por compás), cola de 2 s con fade-out, WAV PCM 16-bit estéreo 44,1 kHz |
| `app/api/songs/[slug]/source/route.ts` | Original inline (`application/json`, `inline`, ETag/sha256; semillas con redirect) |
| `components/SloopPlayer.tsx` | Reproductor nativo: play/pausa/stop, volumen, progreso/tiempo, Loop/secciones/Canción, mezclador Mute/Solo, piano roll, rejilla de batería, aviso de recursos externos, exportar WAV, fallback a la vista previa MP3 |
| `app/song/[slug]/page.tsx` | Usa `SloopPlayer` en lugar de `SongPlayer` |
| `app/globals.css` | Bloque `.sloop-*` con la identidad visual de SloopHub |

### 10.2 Evidencia ejecutada

- `npm test` → **89/89** (incluye parser completo, snapshot, WAV, WASM real, paridad TS/worklet, endpoint `/source`, upload y el resto de la suite).
- `npm run typecheck` → 0. `npm run build` sin variables de entorno (copia aislada) → 0; `/api/songs/[slug]/source` presente en la tabla de rutas.
- **Fidelidad vs editor oficial** (`makeMockDevice` + `previewSnapshot` de `web/editor.html` @ bac9c05 con el mismo WASM vs `buildWorkletState` + `FirmwareAudio` de SloopHub, `techno01.sloopsong`, 1 s): **maxDiff = 0**, energía 13 269,6, transporte idéntico `[8,8,8,8]`.
- **E2E en Chromium headless (Playwright) sobre copia aislada** (PGlite + storage local, sin Supabase/R2): **37/37 PASS**:
  - registro, subida de `techno01.sloopsong` y de un archivo derivado con secciones A/B + order → 201;
  - `/api/songs/<slug>/source` y `/download` devuelven el original con sha256 `fd765720…150f`;
  - ficha: `ready` → play → `playing`, tiempo/progreso avanzan, paso actual resaltado; pausa congela el progreso; reanudar continúa; Mute/Solo con `aria-pressed`; Stop vuelve a 0:00;
  - mezclador con ANALOG / GRAIN / SAMPLE (DEEP BASS) / DRUMS (TECHNO); 3 piano rolls (38 notas) y rejilla de 16 lanes;
  - secciones: chips Loop/A/B/Canción, cambio en marcha A→B sin parar, modo Canción termina en `ended` a 3,64 s;
  - Exportar WAV: 408 927 frames (4 compases exactos a 132 BPM + 2 s de cola), RIFF/WAVE PCM16 estéreo 44,1 kHz, RMS 0,1726;
  - sin overflow horizontal a 360/390/768/1024/1440 px; botón play 56×56 px en móvil; sin errores de consola;
  - capturas: `.ai/screenshots/sloop-native-desktop.png` (1440×900) y `sloop-native-mobile.png` (390×844).
- `/help` (200) y README actualizados con motor nativo, límites y licencia.

### 10.3 Límites comprobados que permanecen

- El editor oficial (mock) rechaza FUN6 (`BK_PUT` objeto 0 → `rc=2`): la reprodcción sin hardware es aportación de SloopHub.
- `G_TXSRC` (textura con sample de usuario) no es detectable desde el archivo: los globales 33–49 no se guardan en FUN6 (solo 0–31 + `drdly`).
- El índice `preset` puede apuntar fuera de la tabla de fábrica (p. ej. `techno01`: ANALOG preset 20 con 15 presets): se muestra «Sonido del proyecto» y el audio usa los parámetros guardados, no se inventa un nombre.
- Samples USR, banco FM6 de usuario y kits SYN no viajan en `.sloopsong`: se listan en la ficha cuando el proyecto los referencia.
- El cambio de sección en modo Canción se agenda en `requestAnimationFrame` (jitter ≤ 1 frame); en pestañas en segundo plano puede retrasarse hasta que vuelva el frame (el reloj se recupera con `contextTime`).
- `AudioContext` a 44,1 kHz obligatorio; sin `AudioWorklet` o sin esa frecuencia se muestra error y, si existe, se usa la vista previa MP3.
- El WASM no se recompila en SloopHub (sin toolchain en la máquina): se fija el binario publicado con sha256.

### 10.4 Producción (2026-12-30)

- Commit `b2bdac9b7144cace620ef9a144f9c883e01fdcda` en `origin/master` (selectivo, solo esta integración; el trabajo de Turnstile/cuotas de la otra sesión sigue sin commitear). Deployment Vercel `dpl_BZXEAqp5R3xp2x659rbNwxch5GAp` READY, alias `sloop-hub.vercel.app`.
- Verificado en producción sin escrituras: `/song/techno01-2` 200; `/api/songs/techno01-2/source` 200 JSON inline con sha256 `fd76…150f`; WASM servido 200 `application/wasm` con sha256 `6cecf8ee…2fb0`; worklet 200 `application/javascript`; Playwright: play/pausa/stop, mezclador, 3 piano rolls + 16 lanes, Exportar WAV 408 927 frames RMS 0,1726, sin errores de consola (10/10).
