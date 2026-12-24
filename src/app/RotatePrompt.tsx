/** Ajakan memutar HP ke mendatar. Hanya tampil di HP yang dipegang tegak (lihat styles/touch.css). */
export function RotatePrompt() {
  return (
    <section id="rotate" className="paper" aria-live="polite">
      <svg className="rotate-phone" viewBox="0 0 120 120" aria-hidden="true">
        <path className="rotate-arrow" d="M28 30a44 44 0 0 1 62-4M92 90a44 44 0 0 1-62 4" />
        <path className="rotate-head" d="m84 16 8 10-12 3M36 104l-8-10 12-3" />
        <rect className="rotate-body" x="40" y="22" width="40" height="76" rx="8" />
        <circle className="rotate-dot" cx="60" cy="89" r="3" />
      </svg>
      <h2>Putar HP ke mendatar</h2>
      <p>Langit Priangan dimainkan dalam posisi mendatar supaya pemandangan dan kemudi muat di layar.</p>
    </section>
  );
}
