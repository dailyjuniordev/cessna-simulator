/** Isi dialog hasil: bintang, hadiah, rincian nilai pendaratan, briefing, dan buku log. */
import { useState } from 'react';
import type { Scenario } from '../config/scenarios.ts';
import { isTouchDevice } from '../core/device.ts';
import { save } from '../core/storage.ts';
import type { MissionOutcome } from '../game/DialogController.ts';
import type { LandingResult } from '../game/LandingJudge.ts';
import { MAX_STARS, PATH } from '../game/Progress.ts';
import { useGame } from './gameContext.ts';
import { Glyph } from './icons.tsx';
import { Essentials } from './keys.tsx';
import { Stars } from './Stars.tsx';

const STAMP_INK = ['#d6293b', '#2f6bff', '#14a37f', '#6a3df0', '#e8590c'];
const date = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const cssVars = (vars: Record<string, string | number>) => vars as React.CSSProperties;

/** Hasil misi: bintang besar lalu hadiah yang baru didapat. */
export function Rewards({ outcome, unlockedName, stampName, streak = 0 }: { outcome: MissionOutcome | null; unlockedName?: string; stampName?: string; streak?: number }) {
  const hasRewards = Boolean(unlockedName || streak || stampName);
  return (
    <>
      {outcome && (
        <div className="result-stars">
          <Stars count={outcome.stars} max={MAX_STARS} className="stars big" />
          <p>{outcome.stars ? `${outcome.stars} bintang${outcome.gained ? `, +${outcome.gained} baru` : ''}` : 'Belum dapat bintang. Coba lagi!'}</p>
        </div>
      )}
      {hasRewards && (
        <ul className="rewards">
          {unlockedName && <li className="reward unlock"><span className="reward-icon"><Glyph name="unlock" /></span><b>Misi baru terbuka</b>{unlockedName}</li>}
          {streak > 0 && <li className="reward streak"><span className="reward-icon"><Glyph name="flame" /></span><b>Tantangan harian selesai</b>{streak > 1 ? `Rentetan ${streak} hari berturut-turut` : 'Hari pertama rentetanmu. Kembali besok!'}</li>}
          {stampName && <li className="reward stamp-new"><span className="reward-icon"><Glyph name="stamp" /></span><b>Stempel baru di paspor</b>{stampName}</li>}
        </ul>
      )}
    </>
  );
}

/** Satu saran untuk penerbangan berikutnya. */
export function Tip({ text }: { text: string }) {
  return <div className="result-tip"><b>Coba berikutnya</b><p>{text}</p></div>;
}

/** Nilai total dan rincian tiap aspek pendaratan. */
export function Grades({ result }: { result: LandingResult }) {
  return (
    <>
      <div className="score">{result.total}<small>{`dari 100, ${result.place}`}</small></div>
      <ul className="grades">
        {result.rows.map((row) => (
          <li key={row.label}><span>{row.label}</span><b>{row.value}</b><i style={cssVars({ '--part': `${row.max ? (row.points / row.max) * 100 : 0}%` })} /></li>
        ))}
      </ul>
    </>
  );
}

/** Tips rudder manual untuk mode Realistis, sesuai perangkat. */
function RudderTips() {
  const tips = isTouchDevice()
    ? ['Saat lepas landas, pesawat menarik ke kiri. Geser bilah Rudder sedikit ke kanan supaya tetap lurus.', 'Saat memiringkan sayap, geser bilah Rudder searah supaya pesawat tidak tergelincir.']
    : ['Saat lepas landas, pesawat menarik ke kiri. Ketuk E (rudder kanan) berulang, jangan ditahan.', 'Saat memiringkan sayap, ketuk rudder searah: Q kiri, E kanan.'];
  return (
    <div className="brief-rudder">
      <h3>Mode Realistis: rudder manual</h3>
      <ul>{tips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
    </div>
  );
}

/** Briefing sebelum terbang: urutan tugas, kontrol dasar, dan pilihan menyembunyikan briefing. */
export function Briefing({ scenario, isManualRudder }: { scenario: Scenario; isManualRudder: boolean }) {
  const [isHidden, setHidden] = useState(false);
  return (
    <div className="brief-grid">
      <div className="brief-mission">
        {scenario.conditions && <ul className="conditions">{scenario.conditions.map((item) => <li key={item}>{item}</li>)}</ul>}
        {scenario.steps.length ? (
          <>
            <h3>Yang akan kamu lakukan</h3>
            <ol className="brief-steps">{scenario.steps.map((step, i) => <li key={i}>{step.text}</li>)}</ol>
          </>
        ) : (
          <p className="brief-free">Tidak ada tugas. Terbanglah ke mana saja. Buka Peta untuk memilih bandara tujuan.</p>
        )}
      </div>
      <div className="brief-controls">
        <h3>Kontrol dasar</h3>
        <Essentials />
        <p className="brief-tip">Kotak tugas di atas layar selalu menunjukkan langkah berikutnya dan tombol yang dipakai.</p>
        {isManualRudder && <RudderTips />}
      </div>
      <label className="brief-toggle">
        <input type="checkbox" checked={isHidden} onChange={(event) => { setHidden(event.target.checked); save('briefing', !event.target.checked); }} />
        Jangan tampilkan briefing lagi
      </label>
    </div>
  );
}

function Stat({ label, value, unit = '' }: { label: string; value: string; unit?: string }) {
  return <div><dt>{label}</dt><dd>{value}{unit && <small>{` ${unit}`}</small>}</dd></div>;
}

/** Buku log pilot: statistik, jalur belajar, dan paspor bandara. */
export function Logbook() {
  const { progress, world: { airports } } = useGame();
  const { log } = progress, stamped = airports.filter((airport) => progress.stamp(airport.code)).length;
  const hours = Math.floor(log.seconds / 3600), minutes = Math.floor(log.seconds / 60) % 60;
  return (
    <>
      <dl className="log-stats">
        {hours ? <Stat label="Jam terbang" value={String(hours)} unit={`j ${minutes} mnt`} /> : <Stat label="Jam terbang" value={String(minutes)} unit="mnt" />}
        <Stat label="Penerbangan" value={String(log.flights)} />
        <Stat label="Pendaratan" value={String(log.landings)} />
        {log.smoothestFpm === null ? <Stat label="Terhalus" value="–" /> : <Stat label="Terhalus" value={String(log.smoothestFpm)} unit="kaki/mnt" />}
        <Stat label="Nilai tertinggi" value={log.bestScore ? String(log.bestScore) : '–'} />
        <Stat label="Kecelakaan" value={String(log.crashes)} />
        <Stat label="Rentetan harian" value={String(log.longestStreak)} unit="hari terpanjang" />
      </dl>
      <h3>
        {'Jalur belajar '}<span className="h3-meta">{`${progress.pathDone}/${PATH.length} misi`}</span>
        <Stars count={1} max={1} className="stars solo" /><span className="h3-meta">{`${progress.starTotal}/${PATH.length * MAX_STARS}`}</span>
      </h3>
      <h3>{'Paspor bandara '}<span className="h3-meta">{`${stamped}/${airports.length} stempel`}</span></h3>
      <p className="brief-free">Mendarat di landasan lalu berhenti untuk mendapat stempel. Terbang bebas juga dihitung.</p>
      <ul className="passport">
        {airports.map((airport, i) => {
          const stamp = progress.stamp(airport.code);
          return (
            <li key={airport.code} className={stamp ? 'stamp on' : 'stamp'} style={cssVars({ '--ink': STAMP_INK[i % STAMP_INK.length], '--tilt': `${((i * 7) % 9) - 4}deg` })}>
              <b>{airport.code}</b><span className="stamp-name">{airport.name}</span>
              <small>{stamp ? `${date(stamp.first)} · ${stamp.count}× mendarat` : airport.city}</small>
            </li>
          );
        })}
      </ul>
    </>
  );
}
