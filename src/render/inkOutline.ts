/**
 * Garis tinta di tepi pesawat, seperti stiker yang digambar pulpen: teknik inverted hull.
 * Tiap bagian mendapat salinan yang hanya digambar sisi belakangnya, digembungkan sepanjang normal yang dihaluskan
 * sebanding jarak kamera dan lebar sudut pandang, jadi lebar garis di layar tetap sama dari dekat maupun jauh, dan saat kamera di-zoom.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { THEME } from '../config/theme.ts';

/** Lebar garis sebagai bagian dari setengah tinggi layar: sekitar 2 piksel pada layar setinggi 720 piksel, berapa pun sudut pandangnya. */
export const INK_WIDTH = 0.006;

export function createInkMaterial(width = INK_WIDTH) {
  const material = new THREE.MeshBasicMaterial({ color: THEME.ink, side: THREE.BackSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uInkWidth = { value: width };
    shader.vertexShader = `uniform float uInkWidth;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `vec3 transformed = vec3( position );
      float inkDistance = length( ( modelViewMatrix * vec4( position, 1.0 ) ).xyz );
      transformed += normalize( normal ) * uInkWidth * inkDistance / projectionMatrix[1][1];`,
    );
  };
  material.customProgramCacheKey = () => 'ink-outline';
  return material;
}

/**
 * Salinan geometri dengan sudut yang disatukan dan normal yang dihaluskan,
 * supaya garis tidak retak di sudut kotak dan sambungan warna.
 */
export function outlineGeometry(source: THREE.BufferGeometry) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', source.getAttribute('position').clone());
  const index = source.getIndex();
  if (index) geometry.setIndex(index.clone());
  const merged = mergeVertices(geometry, 1e-4);
  merged.computeVertexNormals();
  geometry.dispose();
  return merged;
}

/** Pasang garis tinta sebagai anak tiap mesh di `root`, sehingga ikut bergerak dan ikut tersembunyi bersamanya. */
export function addInkOutlines(root: THREE.Object3D, material: THREE.Material, skip: (mesh: THREE.Mesh) => boolean = () => false) {
  const meshes: THREE.Mesh[] = [];
  root.traverse((node) => { if (node instanceof THREE.Mesh && !skip(node)) meshes.push(node); });
  return meshes.map((mesh) => {
    const outline = new THREE.Mesh(outlineGeometry(mesh.geometry), material);
    outline.name = 'ink-outline';
    mesh.add(outline);
    return outline;
  });
}
