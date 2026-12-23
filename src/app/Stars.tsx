import { MAX_STARS } from '../game/Progress.ts';

/** Deretan bintang; yang diraih diberi kelas `on`. */
export function Stars({ count, max = MAX_STARS, className = 'stars' }: { count: number; max?: number; className?: string }) {
  return (
    <span className={className} role="img" aria-label={`${count} dari ${max} bintang`}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} className={i < count ? 'on' : ''} style={{ '--i': i } as React.CSSProperties}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" /></svg>
        </i>
      ))}
    </span>
  );
}
