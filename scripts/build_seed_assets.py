#!/usr/bin/env python3
"""Genera los assets demo de SloopHub de forma reproducible.

Uso: python3 scripts/build_seed_assets.py

Salidas (todas dentro de public/):
  - seeds/<slug>.sloopsong : derivados del archivo real public/sample/techno01.sloopsong
    (BPM y transposición opcional en las pistas de synth; FNV-1a, CRC32 y base64 recalculados)
  - covers/<slug>.webp     : portadas 600x600 generadas con PIL + Terminus Bold
  - audio/<slug>.mp3       : vista previa web aproximada (mono, 96 kbps, 16 compases)
  - seed-manifest.json     : metadatos deterministas que consume server/seed.ts

Los datos demo son ficticios. Las vistas previas son una síntesis web aproximada de los
patrones del .sloopsong, NO el motor FM-1 ni el sonido real del hardware.
"""

from __future__ import annotations

import base64
import hashlib
import io
import json
import math
import random
import struct
import subprocess
import tempfile
import wave
import zlib
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
SAMPLE = PUBLIC / "sample" / "techno01.sloopsong"
FONT_BOLD = PUBLIC / "fonts" / "terminus" / "Terminus-Bold.ttf"
FONT_REGULAR = PUBLIC / "fonts" / "terminus" / "Terminus.ttf"

DEMO_PASSWORD = "sloophub-demo"

USERS = [
    ("santi_c", "Santiago Cárdenas", "Demo · techno y secuenciadores en Cali.", "2026-11-01T10:00:00.000Z"),
    ("luna_wires", "Luna Herrera", "Demo · cables, trance y noches largas.", "2026-11-02T11:30:00.000Z"),
    ("kilo_byte", "Kilo Restrepo", "Demo · máquinas de baile y bajos sucios.", "2026-11-03T09:15:00.000Z"),
    ("mara_fm", "Mara Salazar", "Demo · synthwave y melodías de neón.", "2026-11-04T18:45:00.000Z"),
    ("oscar_sine", "Óscar Beltrán", "Demo · trance melódico y arpegios.", "2026-11-05T13:20:00.000Z"),
    ("nina_pulse", "Nina Cuervo", "Demo · cintas gastadas y ritmos lentos.", "2026-11-06T08:10:00.000Z"),
    ("teo_drift", "Teo Lozano", "Demo · ambientes y paisajes extensos.", "2026-11-07T16:05:00.000Z"),
    ("julia_mod", "Julia Pardo", "Demo · house casero y lo-fi.", "2026-11-08T12:40:00.000Z"),
]

SONGS = [
    {
        "slug": "techno01", "title": "Techno01", "genre": "Techno", "bpm": 132,
        "firmware": "FELUCCA SLOOP 2.8.5", "creator": "santi_c",
        "description": "Archivo real de techno grabado en el FM-1: bajo ANALOG, lead GRAIN, acordes SAMPLE y batería en cuatro secciones A–D.",
        "tags": ["techno", "hardware", "fm1"],
        "createdAt": "2026-12-28T20:15:00.000Z", "transpose": 0, "real": True,
        "likes": ["luna_wires", "kilo_byte", "mara_fm", "oscar_sine", "nina_pulse"],
    },
    {
        "slug": "neon-circuit", "title": "Neon Circuit", "genre": "Electro", "bpm": 128,
        "firmware": "FELUCCA SLOOP 2.8.3", "creator": "luna_wires",
        "description": "Electro de circuitos abiertos: bajos cortantes y arpegios que parpadean como neón.",
        "tags": ["electro", "arpegio", "noche"],
        "createdAt": "2026-12-27T18:40:00.000Z", "transpose": -5,
        "likes": ["santi_c", "kilo_byte", "mara_fm", "julia_mod"],
    },
    {
        "slug": "afterglow", "title": "Afterglow", "genre": "Synthwave", "bpm": 104,
        "firmware": "FELUCCA SLOOP 2.8.1", "creator": "mara_fm",
        "description": "Resplandor de carretera al atardecer, con pads lentos y una melodía que se queda.",
        "tags": ["synthwave", "pads", "retro"],
        "createdAt": "2026-12-22T21:05:00.000Z", "transpose": 3,
        "likes": ["santi_c", "luna_wires", "oscar_sine", "nina_pulse", "teo_drift", "julia_mod"],
    },
    {
        "slug": "midnight-static", "title": "Midnight Static", "genre": "Lo-Fi", "bpm": 88,
        "firmware": "FELUCCA SLOOP 2.7.2", "creator": "nina_pulse",
        "description": "Cinta gastada a medianoche: estática suave, acordes apagados y un pulso que respira.",
        "tags": ["lofi", "cinta", "calma"],
        "createdAt": "2026-12-18T23:30:00.000Z", "transpose": -2,
        "likes": ["santi_c", "mara_fm", "teo_drift", "julia_mod"],
    },
    {
        "slug": "alone-in-orbit", "title": "Alone in Orbit", "genre": "Ambient", "bpm": 80,
        "firmware": "FELUCCA SLOOP 2.8.0", "creator": "teo_drift",
        "description": "Deriva orbital en compases largos; texturas GRAIN y silencios que pesan.",
        "tags": ["ambient", "espacio", "lento"],
        "createdAt": "2026-12-12T05:20:00.000Z", "transpose": 5,
        "likes": ["luna_wires", "mara_fm", "nina_pulse", "oscar_sine"],
    },
    {
        "slug": "rumble-machine", "title": "Rumble Machine", "genre": "Techno", "bpm": 140,
        "firmware": "FELUCCA SLOOP 2.8.5", "creator": "kilo_byte",
        "description": "Máquina de golpes secos a 140 BPM para horas punta.",
        "tags": ["techno", "140bpm", "club"],
        "createdAt": "2026-12-10T22:10:00.000Z", "transpose": -7,
        "likes": ["santi_c", "luna_wires", "julia_mod", "nina_pulse", "oscar_sine"],
    },
    {
        "slug": "chill-window", "title": "Chill Window", "genre": "Lo-Fi", "bpm": 92,
        "firmware": "FELUCCA SLOOP 2.8.2", "creator": "julia_mod",
        "description": "Una ventana abierta y la ciudad de fondo; ritmo suave para estudiar.",
        "tags": ["lofi", "estudio", "suave"],
        "createdAt": "2026-12-05T15:55:00.000Z", "transpose": -3,
        "likes": ["santi_c", "nina_pulse", "mara_fm"],
    },
    {
        "slug": "cali-dusk", "title": "Cali Dusk", "genre": "House", "bpm": 124,
        "firmware": "FELUCCA SLOOP 2.7.0", "creator": "santi_c",
        "description": "House cálido de atardecer, con un bajo saltarín y acordes abiertos.",
        "tags": ["house", "cali", "atardecer"],
        "createdAt": "2026-11-29T19:25:00.000Z", "transpose": 2,
        "likes": ["luna_wires", "kilo_byte", "julia_mod", "mara_fm"],
    },
    {
        "slug": "dreamline", "title": "Dreamline", "genre": "Trance", "bpm": 138,
        "firmware": "FELUCCA SLOOP 2.8.4", "creator": "oscar_sine",
        "description": "Línea de ensueño con arpegios brillantes y subida constante.",
        "tags": ["trance", "arpegio", "melodía"],
        "createdAt": "2026-11-24T01:10:00.000Z", "transpose": 4,
        "likes": ["santi_c", "teo_drift", "kilo_byte", "luna_wires"],
    },
    {
        "slug": "echo-chamber", "title": "Echo Chamber", "genre": "Progressive", "bpm": 122,
        "firmware": "FELUCCA SLOOP 2.8.5", "creator": "luna_wires",
        "description": "Progresivo de cámara lenta: cada capa repite a la anterior.",
        "tags": ["progressive", "capas", "hipnótico"],
        "createdAt": "2026-11-19T20:35:00.000Z", "transpose": -4,
        "likes": ["mara_fm", "nina_pulse", "santi_c", "oscar_sine", "teo_drift"],
    },
    {
        "slug": "night-drive", "title": "Night Drive", "genre": "Synthwave", "bpm": 112,
        "firmware": "FELUCCA SLOOP 2.6.0", "creator": "kilo_byte",
        "description": "Conducción nocturna con bajos analógicos y luces de neón.",
        "tags": ["synthwave", "conducción", "neón"],
        "createdAt": "2026-11-14T22:50:00.000Z", "transpose": 1,
        "likes": ["santi_c", "mara_fm", "julia_mod", "luna_wires", "teo_drift"],
    },
    {
        "slug": "bloom-sequence", "title": "Bloom Sequence", "genre": "House", "bpm": 118,
        "firmware": "FELUCCA SLOOP 2.8.3", "creator": "mara_fm",
        "description": "Secuencia que florece compás a compás, luminosa y directa.",
        "tags": ["house", "floración", "verano"],
        "createdAt": "2026-11-08T17:15:00.000Z", "transpose": 2,
        "likes": ["santi_c", "nina_pulse", "oscar_sine", "kilo_byte"],
    },
]

LISTS = [
    {
        "owner": "santi_c", "name": "Techno", "isPublic": True,
        "description": "Techno para probar bajos y baterías en el FM-1.",
        "createdAt": "2026-12-01T10:00:00.000Z", "updatedAt": "2026-12-27T12:00:00.000Z",
        "songs": ["techno01", "rumble-machine", "night-drive"],
    },
    {
        "owner": "santi_c", "name": "Quiero hacerlas", "isPublic": False,
        "description": "Referencias pendientes de versionar (lista privada).",
        "createdAt": "2026-12-02T10:00:00.000Z", "updatedAt": "2026-12-26T12:00:00.000Z",
        "songs": ["afterglow", "cali-dusk", "dreamline", "echo-chamber", "neon-circuit"],
    },
    {
        "owner": "santi_c", "name": "Para cover", "isPublic": True,
        "description": "Canciones que me gustaría versionar con mi propio sonido.",
        "createdAt": "2026-12-03T10:00:00.000Z", "updatedAt": "2026-12-25T12:00:00.000Z",
        "songs": ["midnight-static", "chill-window", "alone-in-orbit", "bloom-sequence", "afterglow"],
    },
]

GENRE_PALETTES = {
    "Techno": ("#0b0d10", "#00e5a0", "#17322a"),
    "Trance": ("#0a0f1f", "#6ee7ff", "#1e2a5c"),
    "Synthwave": ("#170b20", "#ff4fd8", "#4a1d5c"),
    "Lo-Fi": ("#14110c", "#e0b877", "#463a26"),
    "House": ("#0c1412", "#ffd23f", "#1f5a45"),
    "Ambient": ("#08131a", "#7dd3fc", "#14405a"),
    "Progressive": ("#0d0b1a", "#a78bfa", "#34216b"),
    "Electro": ("#111009", "#f97316", "#3a2a1a"),
}

ENGINE_NAMES = ["ANALOG", "DIGITAL", "PHASE", "LOFI", "SAMPLE", "VOICE", "TRIO", "WHEEL", "GRAIN", "FM6", "PHYS", "NOISE", "SLICE"]
NSTEP = 64
TRACK_BASE = 76
TRACK_SIZE = 934
SAMPLE_RATE = 22050


# --------------------------------------------------------------------------- #
# .sloopsong                                                                  #
# --------------------------------------------------------------------------- #

def load_sample() -> dict:
    return json.loads(SAMPLE.read_text(encoding="utf-8"))


def fnv1a32(data: bytes) -> int:
    h = 0x811C9DC5
    for b in data:
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def build_project(sample_doc: dict, spec: dict) -> tuple[dict, bytes]:
    raw = bytearray(base64.b64decode(sample_doc["objects"][0]["data"]))

    if not spec.get("real"):
        struct.pack_into("<h", raw, 8, spec["bpm"])
        transpose = spec.get("transpose", 0)
        if transpose:
            for t in range(3):  # solo pistas de synth; drums no llevan notas
                base = TRACK_BASE + t * TRACK_SIZE
                for s in range(NSTEP):
                    off = base + 134 + s * 10
                    n = raw[off + 4]
                    if n > 0:
                        for k in range(min(n, 4)):
                            note = max(0, min(127, raw[off + k] + transpose))
                            raw[off + k] = note

    fnv = fnv1a32(bytes(raw[:-4]))
    struct.pack_into("<I", raw, len(raw) - 4, fnv)
    raw_bytes = bytes(raw)

    doc = {
        "format": "sloop-song",
        "version": sample_doc.get("version", 1),
        "name": spec["title"],
        "firmware": spec["firmware"],
        "date": spec["createdAt"],
        "order": sample_doc["order"],
        "objects": [
            {
                "id": 0,
                "len": len(raw_bytes),
                "crc": zlib.crc32(raw_bytes) & 0xFFFFFFFF,
                "data": base64.b64encode(raw_bytes).decode("ascii"),
            }
        ],
    }
    return doc, raw_bytes


# --------------------------------------------------------------------------- #
# Portadas                                                                    #
# --------------------------------------------------------------------------- #

def wrap_title(title: str, max_chars: int = 11) -> list[str]:
    words = title.upper().split()
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if len(candidate) <= max_chars:
            current = candidate
        else:
            if current:
                lines.append(current)
            while len(word) > max_chars:
                lines.append(word[:max_chars])
                word = word[max_chars:]
            current = word
    if current:
        lines.append(current)
    return lines[:3]


def build_cover(spec: dict, out: Path) -> None:
    bg, accent, dim = GENRE_PALETTES.get(spec["genre"], ("#0b0d10", "#00e5a0", "#17322a"))
    rng = random.Random(hashlib.sha256(spec["slug"].encode()).digest())
    img = Image.new("RGB", (600, 600), bg)
    draw = ImageDraw.Draw(img)

    def hex_rgb(value: str) -> tuple[int, int, int]:
        value = value.lstrip("#")
        return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))  # type: ignore[return-value]

    bg_rgb, accent_rgb, dim_rgb = hex_rgb(bg), hex_rgb(accent), hex_rgb(dim)
    style = spec["genre"]

    if style in ("Synthwave", "Electro", "Trance"):
        # Sol y rejilla en perspectiva
        for y in range(0, 340, 4):
            t = y / 340
            color = tuple(int(dim_rgb[i] * (0.4 + 0.6 * t) + accent_rgb[i] * 0.12 * (1 - t)) for i in range(3))
            draw.line([(0, y), (600, y)], fill=color)
        cx, cy, r = 300, 245, 120
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=accent_rgb)
        stripes = 7
        for i in range(stripes):
            y0 = cy + 10 + i * 18
            draw.rectangle([cx - r, y0, cx + r, y0 + 6 + i * 2], fill=bg_rgb)
        horizon = 365
        draw.rectangle([0, horizon, 600, 600], fill=bg_rgb)
        for i in range(-10, 11):
            x_top = 300 + i * 26
            x_bot = 300 + i * 120
            draw.line([(x_top, horizon), (x_bot, 600)], fill=dim_rgb, width=2)
        for i in range(1, 9):
            y = horizon + int((i * i) * 2.4)
            if y < 598:
                draw.line([(0, y), (600, y)], fill=dim_rgb, width=2)
    elif style in ("Techno", "House", "Progressive"):
        # Barras de ecualizador y anillos
        for i in range(24):
            h = rng.randint(40, 280)
            x = 30 + i * 23
            color = accent_rgb if i % 4 == 0 else dim_rgb
            draw.rectangle([x, 520 - h, x + 14, 520], fill=color)
        for k in range(4):
            r = 70 + k * 46
            draw.arc([300 - r, 235 - r, 300 + r, 235 + r], 200, 340, fill=dim_rgb, width=3)
    else:
        # Líneas suaves + burbujas (Lo-Fi, Ambient)
        for i in range(18):
            y = 60 + i * 30
            pts = []
            for x in range(0, 601, 20):
                dy = int(math.sin((x + rng.randint(0, 40)) / 70 + i) * 9)
                pts.append((x, y + dy))
            draw.line(pts, fill=dim_rgb, width=2)
        for _ in range(14):
            bx, by = rng.randint(40, 560), rng.randint(60, 520)
            br = rng.randint(4, 16)
            draw.ellipse([bx - br, by - br, bx + br, by + br], outline=accent_rgb, width=2)

    # Rejilla tenue y marco
    for i in range(1, 12):
        draw.line([(i * 50, 0), (i * 50, 600)], fill=tuple(int(c * 0.55) for c in dim_rgb), width=1)
        draw.line([(0, i * 50), (600, i * 50)], fill=tuple(int(c * 0.55) for c in dim_rgb), width=1)
    draw.rectangle([16, 16, 583, 583], outline=accent_rgb, width=3)

    # Banda para el título
    draw.rectangle([32, 352, 568, 356], fill=accent_rgb)
    lines = wrap_title(spec["title"])
    font_size = 72 if max(len(l) for l in lines) <= 8 else 54 if max(len(l) for l in lines) <= 11 else 42
    font = ImageFont.truetype(str(FONT_BOLD), font_size)
    small = ImageFont.truetype(str(FONT_BOLD), 22)
    tiny = ImageFont.truetype(str(FONT_REGULAR), 17)

    y = 386
    for line in lines:
        draw.text((38, y), line, font=font, fill=(244, 247, 245))
        y += int(font_size * 1.05)

    draw.text((38, 42), spec["genre"].upper(), font=small, fill=accent_rgb)
    draw.text((38, 68), f"{spec['bpm']} BPM", font=tiny, fill=(200, 210, 205))
    draw.text((38, 548), "SLOOPHUB · DEMO", font=tiny, fill=accent_rgb)

    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, "WEBP", quality=82, method=6)


# --------------------------------------------------------------------------- #
# Vista previa de audio                                                       #
# --------------------------------------------------------------------------- #

def midi_to_hz(note: int) -> float:
    return 440.0 * (2.0 ** ((note - 69) / 12.0))


def render_track(raw: bytes, track_idx: int, seconds: float, bpm: float, genre: str) -> np.ndarray:
    total_samples = int(seconds * SAMPLE_RATE)
    out = np.zeros(total_samples, dtype=np.float64)
    base = TRACK_BASE + track_idx * TRACK_SIZE
    track_len = max(1, min(NSTEP, struct.unpack_from("<h", raw, base + 29 * 2)[0]))
    engine_idx = raw[base + 132]
    step_samples = int((60.0 / bpm / 4.0) * SAMPLE_RATE)
    total_steps = int(math.ceil(seconds / (60.0 / bpm / 4.0)))
    is_drums = track_idx == 3

    soft = genre in ("Lo-Fi", "Ambient")
    long_tail = genre in ("Ambient", "Progressive", "Trance")

    for gstep in range(total_steps):
        s = gstep % track_len
        off = base + 134 + s * 10
        start = gstep * step_samples
        if start >= total_samples:
            break

        if is_drums:
            on = struct.unpack_from("<H", raw, off)[0]
            if on == 0:
                continue
            levels = raw[off + 2 : off + 6]
            for lane in range(16):
                if not (on & (1 << lane)):
                    continue
                lvl = levels[lane % 4] if lane < 4 else 1
                gain = 0.5 + 0.18 * lvl
                hit, length = drum_hit(lane, genre)
                n = min(length, total_samples - start)
                out[start : start + n] += hit[:n] * gain * 0.42
            continue

        n_notes = raw[off + 4]
        if n_notes == 0:
            continue
        vel = raw[off + 7] / 127.0
        vel = 0.35 + 0.65 * vel
        # Duración según pista y género
        if track_idx == 0:
            dur_steps = 2.4 if not long_tail else 4.0
        elif track_idx == 2:
            dur_steps = 5.0
        else:
            dur_steps = 1.6 if not long_tail else 4.0
        note_len = int(step_samples * dur_steps)
        n = min(note_len, total_samples - start)
        if n <= 0:
            continue
        t = np.arange(n, dtype=np.float64) / SAMPLE_RATE
        for k in range(min(n_notes, 4)):
            note = raw[off + k]
            if note == 0:
                continue
            freq = midi_to_hz(note)
            attack = 0.004 if not soft else 0.035
            if long_tail and track_idx == 2:
                attack = 0.08
            env_attack = np.clip(t / attack, 0.0, 1.0)
            decay = 2.2 if track_idx == 0 else 1.2 if track_idx == 1 else 0.7
            env = env_attack * np.exp(-t * decay / max(dur_steps, 1.0))
            if long_tail and track_idx == 2:
                env = env_attack * np.exp(-t * 0.35)
            phase = 2.0 * np.pi * freq * t
            kind = engine_idx if not soft else 4
            if genre == "Synthwave" and track_idx == 1:
                phase = phase + 0.004 * freq * np.sin(2 * np.pi * 5.5 * t)
            if kind in (0, 9):  # ANALOG / FM6: diente de sierra suave
                wave_f = (2.0 / np.pi) * np.arctan(np.tan(phase / 2.0))
            elif kind in (1, 2):  # DIGITAL / PHASE: cuadrada
                wave_f = np.tanh(np.sin(phase) * 3.0)
            elif kind == 8:  # GRAIN: seno + octava
                wave_f = 0.7 * np.sin(phase) + 0.25 * np.sin(2 * phase)
            elif kind == 4:  # SAMPLE: triángulo
                wave_f = (2.0 / np.pi) * np.arcsin(np.sin(phase))
            elif kind in (11,):  # NOISE
                wave_f = rng_noise(n)
            else:
                wave_f = np.sin(phase) + 0.3 * np.sin(2 * phase)
            if soft:
                wave_f = np.tanh(wave_f * 0.6)
            gain = {0: 0.34, 1: 0.26, 2: 0.2}.get(track_idx, 0.2)
            # Reparte el volumen entre notas del acorde
            out[start : start + n] += wave_f * env * (vel * gain / max(1, min(n_notes, 4)) ** 0.6)
    return out


def rng_noise(n: int) -> np.ndarray:
    rng = np.random.default_rng(1234)
    return rng.standard_normal(n)


def drum_hit(lane: int, genre: str) -> tuple[np.ndarray, int]:
    if lane == 0 or lane == 1:  # kick
        dur = 0.26 if genre in ("Techno", "Electro", "House") else 0.2
        n = int(dur * SAMPLE_RATE)
        t = np.arange(n) / SAMPLE_RATE
        freq = 45 + 110 * np.exp(-t * 28)
        phase = 2 * np.pi * np.cumsum(freq) / SAMPLE_RATE
        env = np.exp(-t * 14)
        return np.sin(phase) * env * 0.9, n
    if lane == 3 or lane == 2:  # clap / snare
        n = int(0.16 * SAMPLE_RATE)
        t = np.arange(n) / SAMPLE_RATE
        rng = np.random.default_rng(11 + lane)
        noise = rng.standard_normal(n)
        noise = np.diff(noise, prepend=0.0) * 0.45
        env = np.exp(-t * 28)
        burst = np.ones(n)
        for b in (0.012, 0.035):
            idx = int(b * SAMPLE_RATE)
            burst[idx : idx + 400] += 0.8
        return noise * env * burst * 0.8, n
    if lane == 4 or lane == 5 or lane >= 8:  # hats / percusión
        dur = 0.03 if lane == 4 else 0.14 if lane == 5 else 0.07
        n = int(dur * SAMPLE_RATE)
        t = np.arange(n) / SAMPLE_RATE
        rng = np.random.default_rng(100 + lane)
        noise = rng.standard_normal(n)
        noise = np.diff(noise, prepend=0.0)
        env = np.exp(-t * (90 if lane == 4 else 26))
        return noise * env * 0.55, n
    # toms, conga, cowbell, etc.
    n = int(0.18 * SAMPLE_RATE)
    t = np.arange(n) / SAMPLE_RATE
    freq = 120 + (lane * 37) % 240
    env = np.exp(-t * 20)
    return np.sin(2 * np.pi * freq * t) * env * 0.6 + np.random.default_rng(lane).standard_normal(n) * env * 0.08, n


def build_audio(raw: bytes, spec: dict, out: Path) -> float:
    bpm = spec["bpm"]
    bar_sec = 4 * 60.0 / bpm
    seconds = min(bar_sec * 16, 60.0)
    total_samples = int(seconds * SAMPLE_RATE)
    mix = np.zeros(total_samples, dtype=np.float64)
    for track_idx in range(4):
        track = render_track(raw, track_idx, seconds, bpm, spec["genre"])
        n = min(len(track), total_samples)
        mix[:n] += track[:n]

    # Pequeño eco para géneros espaciales
    if spec["genre"] in ("Trance", "Ambient", "Progressive", "Synthwave"):
        delay = int(SAMPLE_RATE * (60.0 / bpm) * 0.75)
        echo = np.zeros_like(mix)
        echo[delay:] = mix[:-delay] * 0.22
        mix += echo

    peak = float(np.max(np.abs(mix))) if total_samples else 0.0
    if peak > 0:
        mix = mix / peak * 0.9
    mix = np.tanh(mix * 1.05) * 0.94

    fade_in = int(0.02 * SAMPLE_RATE)
    fade_out = int(0.25 * SAMPLE_RATE)
    mix[:fade_in] *= np.linspace(0, 1, fade_in)
    mix[-fade_out:] *= np.linspace(1, 0, fade_out)

    pcm = np.clip(mix * 32767.0, -32768, 32767).astype("<i2")
    with tempfile.TemporaryDirectory() as tmp:
        wav_path = Path(tmp) / "preview.wav"
        with wave.open(str(wav_path), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SAMPLE_RATE)
            wf.writeframes(pcm.tobytes())
        out.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav_path),
             "-ac", "1", "-ar", "44100", "-codec:a", "libmp3lame", "-b:a", "96k", str(out)],
            check=True,
        )
    return round(seconds, 2)


# --------------------------------------------------------------------------- #
# Main                                                                        #
# --------------------------------------------------------------------------- #

def main() -> None:
    sample_doc = load_sample()
    (PUBLIC / "seeds").mkdir(parents=True, exist_ok=True)
    (PUBLIC / "covers").mkdir(parents=True, exist_ok=True)
    (PUBLIC / "audio").mkdir(parents=True, exist_ok=True)

    manifest: dict = {
        "description": "Datos demo ficticios de SloopHub. Las vistas previas de audio son una síntesis web aproximada del patrón, no el motor FM-1.",
        "demoPassword": DEMO_PASSWORD,
        "users": [
            {"username": u[0], "displayName": u[1], "bio": u[2], "createdAt": u[3]}
            for u in USERS
        ],
        "songs": [],
        "likes": [],
        "lists": [],
    }

    for spec in SONGS:
        doc, raw = build_project(sample_doc, spec)
        seed_path = PUBLIC / "seeds" / f"{spec['slug']}.sloopsong"
        seed_path.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

        cover_path = PUBLIC / "covers" / f"{spec['slug']}.webp"
        build_cover(spec, cover_path)

        audio_path = PUBLIC / "audio" / f"{spec['slug']}.mp3"
        duration = build_audio(raw, spec, audio_path)

        manifest["songs"].append(
            {
                "slug": spec["slug"],
                "title": spec["title"],
                "genre": spec["genre"],
                "bpm": spec["bpm"],
                "firmware": spec["firmware"],
                "creator": spec["creator"],
                "description": spec["description"],
                "tags": spec["tags"],
                "createdAt": spec["createdAt"],
                "file": f"public/seeds/{spec['slug']}.sloopsong",
                "cover": f"public/covers/{spec['slug']}.webp",
                "audio": f"public/audio/{spec['slug']}.mp3",
                "durationSec": duration,
                "real": bool(spec.get("real")),
                "likes": spec["likes"],
            }
        )
        for i, liker in enumerate(spec["likes"]):
            manifest["likes"].append(
                {
                    "username": liker,
                    "slug": spec["slug"],
                    "createdAt": f"2026-12-28T{10 + (i % 12):02d}:{(i * 7) % 60:02d}:00.000Z",
                }
            )
        print(f"[seed-assets] {spec['slug']}: {seed_path.stat().st_size} B, {cover_path.stat().st_size} B cover, {audio_path.stat().st_size} B audio, {duration}s")

    manifest["lists"] = LISTS
    (PUBLIC / "seed-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(
        f"[seed-assets] listo: {len(manifest['songs'])} canciones, {len(manifest['users'])} usuarios, "
        f"{len(manifest['likes'])} likes, {len(manifest['lists'])} listas"
    )


if __name__ == "__main__":
    main()
