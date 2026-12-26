/** Alat ?debug: mengukur waktu tiap langkah dan gambar, serta percobaan mematikan bagian gambar. */
import type * as THREE from 'three';
import type { SceneRenderer } from '../render/SceneRenderer.ts';
import { DebugOverlay } from './DebugOverlay.ts';
import type { DebugExperiment } from './DebugOverlay.ts';
import type { GraphicsTuner } from './GraphicsTuner.ts';

interface LoopHandlers { step: (dt: number) => void; render: (dt: number, blend: number) => void }

/** Bungkus langkah dan gambar supaya lamanya tampil di kotak ?debug. */
export function withDebug({ step, render }: LoopHandlers, { view, graphics, isPanelShown }: { view: SceneRenderer; graphics: GraphicsTuner; isPanelShown: () => boolean }): LoopHandlers {
  const overlay = new DebugOverlay(view.gl, debugExperiments(view, graphics));
  const timed = (run: () => void) => { const start = performance.now(); run(); return performance.now() - start; };
  const sample = () => ({ quality: view.qualityName, resolution: graphics.governor.resolution, isPanelShown: isPanelShown() });
  return {
    step: (dt) => overlay.step(timed(() => step(dt))),
    render: (dt, blend) => overlay.frame(timed(() => render(dt, blend)), dt, sample),
  };
}

/** Percobaan kinerja: matikan satu bagian gambar dan lihat perubahan fps. */
function debugExperiments(view: SceneRenderer, graphics: GraphicsTuner): DebugExperiment[] {
  /** Sembunyikan bagian gambar; keadaannya disimpan sendiri karena sebagian bagian diatur ulang tiap gambar. */
  const hide = (label: string, parts: () => Array<{ visible: boolean }>) => {
    let isHidden = false;
    return { label, toggle: () => { isHidden = !isHidden; for (const part of parts()) part.visible = !isHidden; return isHidden; } };
  };
  return [
    { label: 'Tanpa 3D', toggle: () => (view.isDrawingOff = !view.isDrawingOff) },
    hide('Tanpa awan', () => [view.clouds.group]),
    hide('Tanpa tinta', () => inkMaterials([view.scene, view.nearScene])),
    hide('Tanpa medan', () => [view.terrain.group]),
    hide('Tanpa gedung', () => [view.scenery.group, view.airports.group]),
    { label: 'Resolusi 50%', toggle: () => graphics.toggleHalfResolution() },
    { label: 'Tanpa antialias', isOn: new URLSearchParams(location.search).get('aa') === '0', toggle: reloadWithoutAntialias },
  ];
}

function inkMaterials(scenes: THREE.Object3D[]) {
  const found = new Set<THREE.Material>();
  for (const scene of scenes) scene.traverse((node) => { if (node.name === 'ink-outline') found.add((node as THREE.Mesh).material as THREE.Material); });
  return [...found];
}

/** Antialias hanya bisa diganti saat WebGL dibuat, jadi halaman dimuat ulang. */
function reloadWithoutAntialias() {
  const url = new URL(location.href);
  url.searchParams.set('aa', url.searchParams.get('aa') === '0' ? '1' : '0');
  location.href = url.href;
  return true;
}
