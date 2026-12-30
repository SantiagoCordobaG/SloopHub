/**
 * Codificador WAV PCM 16-bit estéreo. Puro, sin DOM ni APIs de Node.
 */

function clamp16(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const v = value < -1 ? -1 : value > 1 ? 1 : value;
  return Math.round(v < 0 ? v * 0x8000 : v * 0x7fff);
}

export function encodeWavPcm16(
  left: Float32Array,
  right: Float32Array,
  sampleRate = 44100,
): Uint8Array {
  const frames = Math.min(left.length, right.length);
  const dataBytes = frames * 4;
  const out = new Uint8Array(44 + dataBytes);
  const dv = new DataView(out.buffer);
  const writeAscii = (offset: number, text: string): void => {
    for (let i = 0; i < text.length; i++) out[offset + i] = text.charCodeAt(i);
  };

  writeAscii(0, 'RIFF');
  dv.setUint32(4, 36 + dataBytes, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  dv.setUint32(16, 16, true); // tamaño del bloque fmt
  dv.setUint16(20, 1, true); // PCM
  dv.setUint16(22, 2, true); // estéreo
  dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, sampleRate * 4, true); // byte rate
  dv.setUint16(32, 4, true); // block align
  dv.setUint16(34, 16, true); // bits por muestra
  writeAscii(36, 'data');
  dv.setUint32(40, dataBytes, true);

  let p = 44;
  for (let i = 0; i < frames; i++) {
    dv.setInt16(p, clamp16(left[i]!), true);
    dv.setInt16(p + 2, clamp16(right[i]!), true);
    p += 4;
  }
  return out;
}
