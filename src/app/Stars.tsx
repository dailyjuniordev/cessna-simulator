import { STAR_PATH } from '../config/theme.ts';
import { MAX_STARS } from '../game/Progress.ts';

/** Deretan bintang; yang diraih diberi kelas `on`. */
export function Stars({ count, max = MAX_STARS, className = 'stars' }: { count: number; max?: number; className?: string }) {
  return (
    <span className={className} role="img" aria-label={`${count} dari ${max} bintang`}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} className={i < count ? 'on' : ''} style={{ '--i': i } as React.CSSProperties}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={STAR_PATH} /></svg>
        </i>
      ))}
    </span>
  );
}
