import assert from 'node:assert/strict';
import test from 'node:test';
import { FrameGovernor } from '../src/render/FrameGovernor.ts';

test('FrameGovernor menurunkan resolusi saat tersendat lalu menaikkannya saat lega', () => {
  const governor = new FrameGovernor('medium', 'medium');
  governor.review(40);
  assert.equal(governor.resolution, 0.9);
  governor.review(46);
  assert.equal(governor.resolution, 0.8);
  governor.review(60);
  assert.equal(governor.resolution, 0.85);
  assert.equal(governor.level, 'medium');
});

test('FrameGovernor mengembalikan resolusi bila layar terkunci 30 Hz', () => {
  const governor = new FrameGovernor('high', 'medium');
  governor.review(30);
  assert.equal(governor.resolution, 0.9);
  governor.review(30);
  assert.equal(governor.resolution, 1);
  for (let i = 0; i < 5; i++) governor.review(30);
  assert.equal(governor.resolution, 1);
  governor.review(20);
  assert.equal(governor.resolution, 0.9);
});

test('FrameGovernor otomatis menurunkan kualitas setelah resolusi rendah, dan tidak menaikkannya lagi', () => {
  const governor = new FrameGovernor('auto', 'medium');
  for (let fps = 30; governor.level === 'medium'; fps += 2.5) governor.review(fps);
  assert.equal(governor.level, 'low');
  assert.equal(governor.resolution, 1);
  for (let i = 0; i < 20; i++) governor.review(60);
  assert.equal(governor.level, 'low');
});

test('FrameGovernor otomatis naik satu tingkat setelah lama lancar, pilihan manual tidak', () => {
  const auto = new FrameGovernor('auto', 'medium'), fixed = new FrameGovernor('medium', 'medium');
  for (let i = 0; i < 8; i++) { auto.review(60); fixed.review(60); }
  assert.equal(auto.level, 'high');
  assert.equal(fixed.level, 'medium');
  for (let i = 0; i < 20; i++) auto.review(60);
  assert.equal(auto.level, 'high');
});
