/** Tombol tahan: pointer, Spasi, dan Enter memutar starter; lepas atau pindah fokus menghentikannya. */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { KeyboardEvent } from 'react';
import { holdButton } from '../src/app/holdButton.ts';

const key = (code: string, repeat = false) => {
  const event = { code, repeat, prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; } };
  return event as typeof event & KeyboardEvent;
};

test('Spasi dan Enter menahan tombol sampai dilepas, tanpa diteruskan ke rem', () => {
  const log: boolean[] = [], handlers = holdButton((isHeld) => log.push(isHeld));
  for (const code of ['Space', 'Enter']) {
    const down = key(code);
    handlers.onKeyDown(down);
    assert.ok(down.prevented && down.stopped, `${code} tidak sampai ke kontrol global`);
    handlers.onKeyDown(key(code, true));
    handlers.onKeyUp(key(code));
  }
  assert.deepEqual(log, [true, false, true, false], 'tombol yang diulang browser tidak dihitung dua kali');
});

test('Tombol lain diabaikan; pindah fokus dan pointer melepas tombol', () => {
  const log: boolean[] = [], handlers = holdButton((isHeld) => log.push(isHeld));
  const other = key('KeyR');
  handlers.onKeyDown(other);
  assert.equal(other.stopped, false, 'tombol gas tetap sampai ke kontrol global');
  handlers.onKeyDown(key('Space')); handlers.onBlur();
  handlers.onPointerDown(); handlers.onPointerLeave();
  assert.deepEqual(log, [true, false, true, false]);
});
