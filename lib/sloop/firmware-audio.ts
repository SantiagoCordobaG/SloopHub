/**
 * Adaptador tipado de `FirmwareAudio` (misma lógica que
 * `public/sloop/preview-worklet.js`, GPL-3.0-only). Usable en Node (tests,
 * render offline) y en navegador. Sin DOM.
 */
import type {
  WorkletDrumStep,
  WorkletLock,
  WorkletState,
  WorkletSynthStep,
  WorkletTrack,
} from './snapshot';

export interface PreviewExports {
  memory: WebAssembly.Memory;
  _initialize?: () => void;
  preview_init(): void;
  preview_buffer(): number;
  preview_frames(): number;
  preview_render(): number;
  preview_position(track: number): number;
  preview_track(track: number, engine: number, preset: number): void;
  preview_param(track: number, param: number, value: number): void;
  preview_global(index: number, value: number): void;
  preview_select(sel: number, solo: number): void;
  preview_step(track: number, step: number): void;
  preview_locks(track: number, count: number): void;
  preview_fm6(track: number): void;
  preview_sample(index: number): void;
  preview_kit(index: number): void;
  preview_play(on: number): void;
  preview_panic(): void;
  preview_note(track: number, note: number, on: number): void;
  preview_hit(kit: number, lane: number, velocity: number): void;
}

export interface TransportInfo {
  positions: number[];
}

export class FirmwareAudio {
  readonly w: PreviewExports;
  readonly bytes: Uint8Array;
  readonly transfer: number;
  readonly frames: number;
  readonly audio: Float32Array;
  private previous: WorkletState | null = null;
  private position: number;

  constructor(module: WebAssembly.Module) {
    const imports = WebAssembly.Module.imports(module);
    if (imports.length) {
      throw new Error(`Unexpected DSP imports: ${imports.map((x) => x.name).join(', ')}`);
    }
    const instance = new WebAssembly.Instance(module, {});
    this.w = instance.exports as unknown as PreviewExports;
    this.w._initialize?.();
    this.w.preview_init();
    this.bytes = new Uint8Array(this.w.memory.buffer);
    this.transfer = this.w.preview_buffer();
    this.frames = this.w.preview_frames();
    this.audio = new Float32Array(this.w.memory.buffer, this.w.preview_render(), this.frames * 2);
    this.position = this.frames;
  }

  /** Compila el WASM, comprueba que no tenga imports y crea el adaptador. */
  static async create(source: Uint8Array | ArrayBuffer): Promise<FirmwareAudio> {
    const module = await WebAssembly.compile(source as Parameters<typeof WebAssembly.compile>[0]);
    return new FirmwareAudio(module);
  }

  write(data: Uint8Array): void {
    this.bytes.set(data, this.transfer);
  }

  transport(): TransportInfo {
    return { positions: [0, 1, 2, 3].map((k) => this.w.preview_position(k)) };
  }

  sync(state: WorkletState): void {
    const old = this.previous;
    state.g.forEach((v, i) => {
      if (!old || v !== old.g[i]) this.w.preview_global(i, v);
    });
    this.w.preview_select(state.sel, state.solo);
    state.tracks.forEach((t: WorkletTrack, k: number) => {
      const before = old?.tracks[k];
      const changedSound = !before || t.engine !== before.engine || t.preset !== before.preset;
      if (changedSound) this.w.preview_track(k, t.engine, t.preset);
      t.p.forEach((v, i) => {
        if (changedSound || !before || v !== before.p[i]) this.w.preview_param(k, i, v);
      });
      for (let i = 0; i < t.step.length; i++) {
        const source = [
          k === 3 ? t.dstep[i] : t.step[i],
          t.micro[i],
          (t.fill[i >> 2]! >> ((i & 3) * 2)) & 3,
        ];
        const prior = before && [
          k === 3 ? before.dstep[i] : before.step[i],
          before.micro[i],
          (before.fill[i >> 2]! >> ((i & 3) * 2)) & 3,
        ];
        if (prior && JSON.stringify(source) === JSON.stringify(prior)) continue;
        const data = new Uint8Array(12);
        const [s, micro, fill] = source as [
          WorkletSynthStep | WorkletDrumStep | undefined,
          number,
          number,
        ];
        if (k === 3) {
          const d = s as WorkletDrumStep;
          data[0] = d.on & 255;
          data[1] = (d.on >> 8) & 255;
          for (let l = 0; l < 16; l++) {
            data[2 + (l >> 2)]! |= ((d.lvl[l] ?? 0) & 3) << ((l & 3) * 2);
            data[6 + (l >> 2)]! |= ((d.rat[l] ?? 0) & 3) << ((l & 3) * 2);
          }
        } else {
          const ss = s as WorkletSynthStep;
          data.set([
            ...ss.notes.slice(0, 4),
            ss.n,
            ss.time,
            ss.flags,
            ss.vel,
            ss.lvl || 0,
            ss.rat || 0,
          ]);
        }
        data[10] = micro;
        data[11] = fill;
        this.write(data);
        this.w.preview_step(k, i);
      }
      if (!before || JSON.stringify(t.locks) !== JSON.stringify(before.locks)) {
        const data = new Uint8Array(24 * 4);
        t.locks.slice(0, 24).forEach((l: WorkletLock, i: number) => {
          data.set([l.step, l.param, l.value & 255, (l.value >> 8) & 255], i * 4);
        });
        this.write(data);
        this.w.preview_locks(k, t.locks.length);
      }
      if (
        k < 3 &&
        (changedSound ||
          t.p[70] !== before!.p[70] ||
          JSON.stringify(t.fm6) !== JSON.stringify(before!.fm6))
      ) {
        this.write(Uint8Array.from(t.fm6));
        this.w.preview_fm6(k);
      }
    });
    state.samples?.forEach((s, k) => {
      this.write(s);
      this.w.preview_sample(k);
    });
    state.kits?.forEach((kit, k) => {
      this.write(kit);
      this.w.preview_kit(k);
    });
    this.previous = state;
  }

  render(left: Float32Array, right: Float32Array): void {
    for (let i = 0; i < left.length; i++) {
      if (this.position >= this.frames) {
        this.w.preview_render();
        this.position = 0;
      }
      left[i] = this.audio[this.position * 2]!;
      right[i] = this.audio[this.position * 2 + 1]!;
      this.position++;
    }
  }

  play(on: boolean): void {
    this.w.preview_play(on ? 1 : 0);
  }

  panic(): void {
    this.w.preview_panic();
  }

  note(track: number, note: number, on: boolean): void {
    this.w.preview_note(track, note, on ? 1 : 0);
  }

  hit(kit: number, lane: number, velocity: number): void {
    this.w.preview_hit(kit, lane, velocity);
  }
}
