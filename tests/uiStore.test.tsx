/** Jembatan permainan ke React: Store hanya memberi tahu saat ada yang berubah, dan useUi membaca nilainya. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToString } from 'react-dom/server';
import { GameContext, useUi } from '../src/app/gameContext.ts';
import type { GameApi } from '../src/app/gameContext.ts';
import { Store } from '../src/core/Store.ts';
import type { UiState } from '../src/game/uiState.ts';

const state = (speedKt: number, mode: UiState['mode'] = 'flying'): UiState => ({
  mode, isPaused: false, timeScale: 1, view: 'chase', scenarioId: 'mendarat', showInstruments: true, isPanelShown: false, deckClass: '', parkingBrake: false, isRealistic: false,
  drawer: null, task: null, alert: null, wind: null, chips: [], checklist: null, systems: null, throttle: 0, quality: 'medium', resolution: 100, replay: null,
  flight: mode === 'menu' ? null : { speedKt, altitudeFt: 3000, headingDeg: 240, climbFpm: 0 },
});

test('Store: pendengar hanya dipanggil saat isi berubah, objek yang sama dipertahankan', () => {
  const store = new Store(state(80));
  let calls = 0;
  const stop = store.subscribe(() => calls++);
  const flight = store.get().flight;
  store.set(state(80));
  assert.equal(calls, 0);
  assert.equal(store.get().flight, flight, 'bagian yang sama tidak diganti');
  store.set(state(81));
  assert.equal(calls, 1);
  assert.equal(store.get().flight?.speedKt, 81);
  store.set(state(81, 'menu'));
  assert.equal(calls, 2);
  assert.equal(store.get().flight, null);
  stop();
  store.set(state(90));
  assert.equal(calls, 2, 'tidak dipanggil lagi setelah berhenti berlangganan');
});

test('useUi membaca keadaan permainan untuk komponen React', () => {
  const ui = new Store(state(77));
  const Speed = () => <b>{useUi((s) => s.flight?.speedKt)}</b>;
  const html = renderToString(<GameContext.Provider value={{ ui } as unknown as GameApi}><Speed /></GameContext.Provider>);
  assert.equal(html, '<b>77</b>');
});
