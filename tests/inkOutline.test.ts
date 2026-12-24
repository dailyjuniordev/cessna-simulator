import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { addInkOutlines, createInkMaterial, outlineGeometry } from '../src/render/inkOutline.ts';

test('Garis tinta: sudut kotak disatukan dan normalnya dihaluskan supaya garis tidak retak', () => {
  const box = new THREE.BoxGeometry(1, 1, 1), outline = outlineGeometry(box);
  assert.equal(box.getAttribute('position').count, 24);
  assert.equal(outline.getAttribute('position').count, 8, 'tiap sudut jadi satu titik');
  const normals = outline.getAttribute('normal'), positions = outline.getAttribute('position');
  for (let i = 0; i < normals.count; i++) {
    const normal = new THREE.Vector3().fromBufferAttribute(normals, i), corner = new THREE.Vector3().fromBufferAttribute(positions, i);
    assert.ok(Math.abs(normal.length() - 1) < 1e-6);
    assert.ok(normal.dot(corner.normalize()) > 0.9, 'normal sudut mengarah keluar, mendekati diagonal');
  }
});

test('Garis tinta: menempel sebagai anak tiap mesh, kecuali yang dilewati', () => {
  const root = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)), lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1));
  root.add(body, lamp);
  const material = createInkMaterial(), outlines = addInkOutlines(root, material, (mesh) => mesh === lamp);
  assert.equal(outlines.length, 1);
  assert.equal(outlines[0].parent, body);
  assert.equal(material.side, THREE.BackSide);
  body.visible = false;
  let isShown = true;
  outlines[0].traverseAncestors((node) => { if (!node.visible) isShown = false; });
  assert.equal(isShown, false, 'ikut tersembunyi bersama induknya');
});

test('Garis tinta: tebalnya ikut sudut pandang kamera, jadi tidak membengkak saat kamera di-zoom', () => {
  const material = createInkMaterial(), shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: 'void main() {\n#include <begin_vertex>\n}', fragmentShader: '' };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
  assert.match(shader.vertexShader, /inkDistance \/ projectionMatrix\[1\]\[1\]/);
  assert.doesNotMatch(shader.vertexShader, /#include <begin_vertex>/);
});
