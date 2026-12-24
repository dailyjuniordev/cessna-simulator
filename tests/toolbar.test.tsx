/** Toolbar penerbangan: urutan, nama untuk pembaca layar, dan tanda yang sedang aktif. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToString } from 'react-dom/server';
import { Toolbar } from '../src/app/Flight.tsx';
import { GameContext } from '../src/app/gameContext.ts';
import type { GameApi } from '../src/app/gameContext.ts';
import { Store } from '../src/core/Store.ts';
import type { UiState } from '../src/game/uiState.ts';

const render = (state: Partial<UiState>) => {
  const ui = new Store({ view: 'cockpit', showInstruments: false, drawer: null, task: null, ...state } as UiState);
  return renderToString(<GameContext value={{ ui } as unknown as GameApi}><Toolbar /></GameContext>);
};
const labels = (html: string) => [...html.matchAll(/<button([^>]*)>.*?<span>(.*?)<\/span><\/button>/g)].filter(([, attributes]) => !/ hidden=/.test(attributes)).map(([, , label]) => label);

test('Toolbar: alat penerbangan, tampilan, lalu jeda; Instrumen hanya di kamera luar', () => {
  assert.deepEqual(labels(render({})), ['Peta', 'Checklist', 'Sistem', 'Kokpit', 'Jeda']);
  assert.deepEqual(labels(render({ view: 'chase' })), ['Peta', 'Checklist', 'Sistem', 'Instrumen', 'Belakang', 'Jeda']);
});

test('Toolbar: laci terbuka dan petunjuk tugas ditandai di tombolnya', () => {
  assert.match(render({ drawer: 'systems' }), /aria-pressed="true"[^>]*><svg.*?<span>Sistem/);
  assert.match(render({ task: { action: 'systems' } as UiState['task'] }), /class="hint"[^>]*><svg/);
  assert.match(render({}), /aria-label="Kamera: Kokpit"/);
});
