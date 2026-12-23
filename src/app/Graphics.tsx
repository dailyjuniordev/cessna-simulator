/** Pilihan kualitas grafis, dipakai di menu dan laci Sistem. */
import type { QualityChoice } from '../render/FrameGovernor.ts';
import { QUALITY } from '../render/SceneRenderer.ts';
import { useGame, useSetup, useUi } from './gameContext.ts';
import { Segments, labelled } from './Segments.tsx';

const OPTIONS: ReadonlyArray<readonly [QualityChoice, string]> = [['auto', 'Otomatis'], ...labelled(QUALITY)];

/** Ringkasan seperti "Otomatis · Sedang · 80%". */
export function useGraphicsSummary() {
  const { quality } = useSetup().settings;
  const level = useUi((state) => state.quality), resolution = useUi((state) => state.resolution);
  const parts = quality === 'auto' ? ['Otomatis', QUALITY[level].label] : [QUALITY[level].label];
  if (resolution < 100) parts.push(`${resolution}%`);
  return parts.join(' · ');
}

export function GraphicsPicker() {
  const game = useGame(), { quality } = useSetup().settings;
  const level = useUi((state) => state.quality), resolution = useUi((state) => state.resolution);
  const notes = [];
  if (quality === 'auto') notes.push(`Menyesuaikan dengan perangkat. Sekarang: ${QUALITY[level].label}.`);
  if (resolution < 100) notes.push(`Resolusi diturunkan ke ${resolution}% supaya gerakan tetap lancar.`);
  return (
    <>
      <Segments options={OPTIONS} value={quality} onPick={(choice) => game.configure({ quality: choice })} />
      {notes.length > 0 && <p className="note">{notes.join(' ')}</p>}
    </>
  );
}
