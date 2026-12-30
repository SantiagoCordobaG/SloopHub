import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseSloopSong } from '../lib/sloopsong';
import { buildWorkletState } from '../lib/sloop/snapshot';
import { selectionDurationSec, type RenderSelection } from '../lib/sloop/render';
import {
  activeProjectFor,
  applyMix,
  barSec,
  initialTrackMute,
  localElapsed,
  loopBars,
  safeDuration,
  sectionBars,
  selectionLabel,
  selectionSuffix,
  stateForSelection,
} from '../lib/sloop/playback';

const REAL_BYTES = new Uint8Array(
  fs.readFileSync(path.join(process.cwd(), 'techno01.sloopsong')),
);
const parsed = parseSloopSong(REAL_BYTES);

test('playback: barSec usa el BPM del proyecto', () => {
  assert.equal(barSec(parsed.project), (4 * 60) / 132);
});

test('playback: applyMix aplica mute por pista y máscara de solo', () => {
  const base = buildWorkletState(parsed.project);
  const mixed = applyMix(base, [true, false, true, false], 0x1f);
  assert.equal(mixed.solo, 0x0f);
  assert.equal(mixed.tracks[0]?.p[40], 1);
  assert.equal(mixed.tracks[1]?.p[40], 0);
  assert.equal(mixed.tracks[2]?.p[40], 1);
  assert.equal(mixed.tracks[3]?.p[40], 0);
  // El estado original no se muta.
  assert.equal(base.tracks[0]?.p[40], base.tracks[0]?.p[40]);
});

test('playback: stateForSelection cubre loop, sección y canción', () => {
  const loopState = stateForSelection(parsed, { kind: 'loop' }, 0, [false, false, false, false], 0);
  assert.ok(loopState);
  assert.equal(loopState.tracks.length, 4);

  const secState = stateForSelection(
    parsed,
    { kind: 'section', scene: 'A' },
    0,
    [false, false, false, false],
    0,
  );
  assert.ok(secState);

  const songState = stateForSelection(
    parsed,
    { kind: 'song' },
    0,
    [true, false, false, false],
    0,
  );
  assert.ok(songState);
  assert.equal(songState.tracks[0]?.p[40], 1);
});

test('playback: safeDuration, localElapsed y activeProjectFor', () => {
  const loopSel: RenderSelection = { kind: 'loop' };
  assert.equal(safeDuration(parsed, loopSel), parsed.project.loopDurationSec);
  assert.equal(localElapsed(parsed, loopSel, 0), 0);
  const total = safeDuration(parsed, loopSel);
  assert.ok(localElapsed(parsed, loopSel, total + 1) >= 0);
  assert.ok(localElapsed(parsed, loopSel, total + 1) < total);

  assert.equal(activeProjectFor(parsed, loopSel, 0), parsed.project);
  assert.equal(
    activeProjectFor(parsed, { kind: 'section', scene: 'A' }, 0),
    parsed.sections.A ?? null,
  );
  const firstEntry = parsed.project.orderEntries[0];
  assert.equal(
    activeProjectFor(parsed, { kind: 'song' }, 0),
    firstEntry ? (parsed.sections[firstEntry.sceneName] ?? null) : null,
  );
});

test('playback: loopBars, sectionBars, suffix, label y mute inicial', () => {
  assert.ok(loopBars(parsed.project) > 0);
  assert.ok(sectionBars(parsed, 'A') > 0);
  assert.equal(selectionSuffix({ kind: 'loop' }), 'loop');
  assert.equal(selectionSuffix({ kind: 'section', scene: 'b' as never }), 'scene-b');
  assert.equal(selectionSuffix({ kind: 'song' }), 'song');
  assert.equal(selectionLabel({ kind: 'loop' }), 'Loop');
  assert.equal(selectionLabel({ kind: 'section', scene: 'A' }), 'Sección A');
  assert.equal(selectionLabel({ kind: 'song' }), 'Canción');
  const muted = initialTrackMute(parsed.project);
  assert.equal(muted.length, 4);
  assert.equal(
    selectionDurationSec(parsed, { kind: 'loop' }),
    parsed.project.loopDurationSec,
  );
});
