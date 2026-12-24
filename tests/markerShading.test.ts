import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MARKER_STEPS, createMarkerMaterial, markerRamp } from '../src/render/markerShading.ts';

test('Pencahayaan spidol: tangga terang tajam tanpa gradasi, naik dari bayangan ke terang penuh', () => {
  const ramp = markerRamp();
  assert.equal(ramp.magFilter, THREE.NearestFilter);
  assert.equal(ramp.minFilter, THREE.NearestFilter);
  assert.equal(ramp.generateMipmaps, false);
  assert.deepEqual([...(ramp.image.data as Uint8Array)], MARKER_STEPS.map((step) => Math.round(step * 255)));
  for (let i = 1; i < MARKER_STEPS.length; i++) assert.ok(MARKER_STEPS[i] >= MARKER_STEPS[i - 1]);
});

test('Pencahayaan spidol: semua material memakai satu tekstur tangga yang sama', () => {
  const a = createMarkerMaterial({ vertexColors: true }), b = createMarkerMaterial();
  assert.ok(a instanceof THREE.MeshToonMaterial);
  assert.equal(a.gradientMap, b.gradientMap);
  assert.equal(a.vertexColors, true);
});
