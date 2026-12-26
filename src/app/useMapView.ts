/** Pandangan peta misi: ruang yang tersedia, letak dan skala saat ini, serta cara menggerakkannya. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { lerp } from '../core/math.ts';
import { reducedMotion } from '../core/motion.ts';
import type { World } from '../world/World.ts';
import { bindMapGestures } from './mapGestures.ts';
import { clampView, coverScale, focusScale, viewOf } from './missionMap.ts';
import type { Area, MapView, Point } from './missionMap.ts';

const PADDING = 60, COMPACT_PADDING = 44, COMPACT_WIDTH = 940;
/** Ruang (px) untuk tombol perbesar di tepi kanan layar kecil, supaya tidak menutupi pin. */
const ZOOM_COLUMN = 92;
/** Skala terbesar (px per m) sebelum gambar relief terlihat buram. */
const SHARP_SCALE = 0.016;
const GLIDE_MS = 450;
/** Daftar misi bersudut bulat, jadi peta diteruskan sedikit ke baliknya (px). */
export const TUCK = 24;

/** @param opening titik yang terlihat saat peta dibuka */
export function useMapView(root: RefObject<HTMLDivElement | null>, { terrain }: World, opening: Point[]) {
  const [area, setArea] = useState<Area | null>(null);
  const [view, setView] = useState<MapView | null>(null);
  const latest = useRef<{ area: Area | null; view: MapView | null }>({ area, view }), frame = useRef(0);
  latest.current = { area, view };
  const minScale = area ? coverScale(area, terrain) : 0, maxScale = Math.max(minScale, SHARP_SCALE);

  useLayoutEffect(() => {
    const measure = () => {
      const { width, height } = root.current!.getBoundingClientRect(), list = root.current!.parentElement!.querySelector('.menu-box')!.getBoundingClientRect();
      const isCompact = height < COMPACT_WIDTH / 2 || width < COMPACT_WIDTH, padding = isCompact ? COMPACT_PADDING : PADDING;
      const inset = { top: padding, right: isCompact ? ZOOM_COLUMN : padding, bottom: padding, left: padding };
      const covered = { top: 0, right: 0, bottom: 0, left: 0 };
      if (width < height) { inset.bottom += height - list.top; covered.bottom = height - list.top - TUCK; } else { inset.left += list.right; covered.left = list.right - TUCK; }
      setArea((last) => (last && last.width === width && last.height === height && last.inset.left === inset.left && last.inset.bottom === inset.bottom ? last : { width, height, inset, covered }));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(root.current!);
    measure();
    return () => observer.disconnect();
  }, [root]);
  /** Titik yang terakhir didekati, supaya peta tetap di sana saat ukuran layar berubah. */
  const focused = useRef(opening);
  const limit = useCallback((next: MapView) => (area ? clampView(next, terrain, area, maxScale) : next), [area, maxScale, terrain]);
  useLayoutEffect(() => {
    cancelAnimationFrame(frame.current);
    if (area) setView(limit(viewOf(focused.current, area, focusScale(area))));
  }, [area, limit]);
  /** Ubah pandangan langsung, menghentikan gerak otomatis yang sedang berjalan. */
  const move = useCallback((change: (view: MapView, area: Area) => MapView) => {
    cancelAnimationFrame(frame.current);
    const { area, view } = latest.current;
    if (!area || !view) return;
    latest.current.view = limit(change(view, area));
    setView(latest.current.view);
  }, [limit]);
  /** Geser perlahan ke pandangan baru. */
  const glide = useCallback((goal: MapView) => {
    cancelAnimationFrame(frame.current);
    const from = latest.current.view, to = limit(goal), started = performance.now();
    if (!from || reducedMotion) { setView(to); return; }
    const step = () => {
      const t = Math.min((performance.now() - started) / GLIDE_MS, 1), ease = 1 - (1 - t) ** 3;
      setView(limit({ x: lerp(from.x, to.x, ease), y: lerp(from.y, to.y, ease), scale: from.scale * (to.scale / from.scale) ** ease }));
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, [limit]);
  const focusOn = useCallback((points: Point[]) => { focused.current = points; if (area) glide(viewOf(points, area, focusScale(area))); }, [area, glide]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  /** Sedang ditekan jari atau mouse. */
  const isPressed = useRef(false);
  useEffect(() => bindMapGestures(root.current!, {
    limit, move,
    onPress: (isDown) => {
      // Peta yang masih bergerak dihentikan, supaya pin yang ditekan tidak pindah dari bawah jari.
      if (isDown) cancelAnimationFrame(frame.current);
      isPressed.current = isDown;
    },
  }), [limit, move, root]);

  return { area, view, minScale, maxScale, glide, focusOn, isPressed };
}
