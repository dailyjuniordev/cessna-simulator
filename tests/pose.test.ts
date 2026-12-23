import assert from 'node:assert/strict';
import test from 'node:test';
import { quatFromEuler } from '../src/core/math.ts';
import { blendPose } from '../src/sim/pose.ts';

const at = (x: number, yaw: number) => ({ position: { x, y: 0, z: -300 }, attitude: quatFromEuler(0, 0, yaw) });

test('blendPose berada di antara dua langkah', () => {
  const pose = blendPose(at(0, 0), at(1, 0.2), 0.25);
  assert.ok(Math.abs(pose.position.x - 0.25) < 1e-6);
  assert.equal(pose.position.z, -300);
  assert.ok(Math.abs(2 * Math.atan2(pose.attitude.z, pose.attitude.w) - 0.05) < 1e-3);
});

test('blendPose memilih jalan putar terpendek walau tanda kuaternion berlawanan', () => {
  const to = at(1, 0.2), flipped = { ...to, attitude: { w: -to.attitude.w, x: -to.attitude.x, y: -to.attitude.y, z: -to.attitude.z } };
  const pose = blendPose(at(0, 0), flipped, 0.5);
  assert.ok(Math.abs(Math.abs(2 * Math.atan2(pose.attitude.z, pose.attitude.w)) - 0.1) < 1e-3);
  assert.ok(Math.abs(Math.hypot(pose.attitude.w, pose.attitude.x, pose.attitude.y, pose.attitude.z) - 1) < 1e-6);
});

test('blendPose tidak menghaluskan pindah tempat atau tanpa langkah sebelumnya', () => {
  const to = at(500, 0);
  assert.equal(blendPose(at(0, 0), to, 0.5), to);
  assert.equal(blendPose(null, to, 0.5), to);
});