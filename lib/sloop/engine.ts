// SPDX-License-Identifier: GPL-3.0-only
/**
 * Motor de audio SLOOP en el navegador (AudioWorklet + WASM oficial).
 * Adaptado del wrapper `web/preview.js` de sloop-fm1 (GPL-3.0-only,
 * https://github.com/isod89/sloop-fm1, commit bac9c05), con gestión
 * explícita de estados y errores para SloopHub.
 * Sin acceso al navegador ni al WASM al importar: el contexto de audio y el
 * módulo se crean únicamente dentro de `start()`, que debe llamarse desde un gesto.
 */
import type { WorkletState } from './snapshot';

export type SloopEngineState = 'idle' | 'running' | 'paused' | 'closed';

interface WorkletMessage {
  error?: string;
  peak?: number;
  transport?: { positions: number[] };
}

export class SloopEngine {
  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private gain: GainNode | null = null;
  private starting: Promise<void> | null = null;
  private closed = false;
  /** Volumen maestro 0..1 (GainNode). */
  volume = 0.8;

  onTransport?: (positions: number[]) => void;
  onPeak?: (peak: number) => void;
  onError?: (err: Error) => void;

  get state(): SloopEngineState {
    if (this.closed) return 'closed';
    if (!this.ctx) return 'idle';
    if (this.ctx.state === 'running') return 'running';
    if (this.ctx.state === 'suspended') return 'paused';
    if (this.ctx.state === 'closed') return 'closed';
    return 'idle';
  }

  get contextTime(): number | null {
    return this.ctx ? this.ctx.currentTime : null;
  }

  async start(): Promise<void> {
    if (this.closed) throw new Error('El motor de audio está cerrado.');
    if (this.node && this.ctx) {
      await this.ctx.resume();
      return;
    }
    if (this.starting) return this.starting;
    const task = this.doStart().finally(() => {
      if (this.starting === task) this.starting = null;
    });
    this.starting = task;
    return task;
  }

  private async doStart(): Promise<void> {
    if (typeof AudioContext === 'undefined' || typeof AudioWorkletNode === 'undefined') {
      throw new Error('Este navegador no soporta AudioWorklet; no se puede reproducir el motor SLOOP.');
    }
    let ctx: AudioContext;
    try {
      ctx = new globalThis.AudioContext({ sampleRate: 44100, latencyHint: 'interactive' });
    } catch {
      throw new Error('El motor SLOOP necesita audio a 44,1 kHz y este dispositivo no lo ofrece.');
    }
    if (ctx.sampleRate !== 44100) {
      await ctx.close();
      throw new Error('El motor SLOOP necesita audio a 44,1 kHz y este dispositivo no lo ofrece.');
    }
    this.ctx = ctx;
    try {
      // Reanudar ya, dentro del gesto del usuario, antes de las esperas de red.
      await ctx.resume();
      const res = await fetch('/sloop/sloop-preview.wasm');
      if (!res.ok) throw new Error(`No se pudo descargar el motor SLOOP (HTTP ${res.status}).`);
      const module = await WebAssembly.compile(await res.arrayBuffer());
      const imports = WebAssembly.Module.imports(module);
      if (imports.length > 0) {
        throw new Error('El motor SLOOP descargado no es válido (contiene imports inesperados).');
      }
      await ctx.audioWorklet.addModule('/sloop/preview-worklet.js');
      const node = new globalThis.AudioWorkletNode(ctx, 'sloop-preview', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        processorOptions: { module },
      });
      node.port.onmessage = (event: MessageEvent) => {
        const data = event.data as WorkletMessage | null;
        if (!data) return;
        if (typeof data.error === 'string') {
          this.onError?.(new Error(data.error));
          return;
        }
        if (typeof data.peak === 'number') this.onPeak?.(data.peak);
        if (data.transport && Array.isArray(data.transport.positions)) {
          this.onTransport?.(data.transport.positions);
        }
      };
      node.onprocessorerror = () => {
        this.onError?.(new Error('El motor de audio SLOOP se detuvo por un error interno.'));
      };
      const gain = ctx.createGain();
      gain.gain.value = this.volume;
      node.connect(gain).connect(ctx.destination);
      this.node = node;
      this.gain = gain;
    } catch (err) {
      this.node?.disconnect();
      this.gain?.disconnect();
      this.node = null;
      this.gain = null;
      this.ctx = null;
      try {
        await ctx.close();
      } catch {
        // el contexto ya podría estar cerrado
      }
      const detail = err instanceof Error ? err.message : 'error desconocido';
      throw new Error(`No se pudo iniciar el motor de audio SLOOP: ${detail}`);
    }
  }

  sync(state: WorkletState): void {
    this.node?.port.postMessage({ type: 'state', state });
  }

  play(on: boolean): void {
    this.node?.port.postMessage({ type: 'play', on });
  }

  panic(): void {
    this.node?.port.postMessage({ type: 'panic' });
  }

  restart(state: WorkletState): void {
    this.sync(state);
    this.play(false);
    this.panic();
    this.play(true);
  }

  setVolume(value: number): void {
    const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
    this.volume = v;
    if (this.gain && this.ctx) {
      this.gain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.01);
    }
  }

  async pause(): Promise<void> {
    if (this.ctx && this.ctx.state === 'running') await this.ctx.suspend();
  }

  async resume(): Promise<void> {
    if (this.ctx) await this.ctx.resume();
  }

  async close(): Promise<void> {
    this.panic();
    const node = this.node;
    const gain = this.gain;
    const ctx = this.ctx;
    this.node = null;
    this.gain = null;
    this.ctx = null;
    this.closed = true;
    try {
      node?.port.close();
    } catch {
      // el puerto ya podría estar cerrado
    }
    node?.disconnect();
    gain?.disconnect();
    if (ctx && ctx.state !== 'closed') await ctx.close();
  }
}
