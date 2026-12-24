/** Laci Sistem: saklar kokpit dan autopilot. */
import { useRef } from 'react';
import type { ReactNode, SyntheticEvent } from 'react';
import { isTouchDevice } from '../core/device.ts';
import { nudgeAltitude, nudgeClimb, nudgeHeading, toggleAutopilot } from '../game/systems.ts';
import type { SystemsView, ToggleSwitch } from '../game/systems.ts';
import { alignHeading } from '../sim/instruments.ts';
import type { Simulation } from '../sim/Simulation.ts';
import { useGame, useUi } from './gameContext.ts';
import { GraphicsPicker, useGraphicsSummary } from './Graphics.tsx';
import { Segments } from './Segments.tsx';

const MAGNETOS = ['Magneto OFF', 'R', 'L', 'R+L'];
const TANKS = { left: 'Kiri', both: 'Ki+Ka', right: 'Kanan', off: 'BBM OFF' };
const pad = (n: number) => String(Math.round(n)).padStart(3, '0');

export function SystemsDrawer() {
  const view = useUi((state) => state.systems), isOpen = useUi((state) => state.drawer === 'systems');
  return (
    <aside id="systems" className="drawer" hidden={!isOpen}>
      {view && <Systems view={view} />}
    </aside>
  );
}

function Systems({ view }: { view: SystemsView }) {
  const { operate } = useGame();
  const { switches: w, autopilot: ap } = view;
  const toggle = (name: string, key: ToggleSwitch) => (
    <Toggle name={name} isOn={w[key]} onFlip={() => operate((sim) => { sim.controls.switches[key] = !sim.controls.switches[key]; })} />
  );
  const set = (change: (sim: Simulation) => void) => operate(change);
  const quiet = (change: (sim: Simulation) => void) => operate(change, { sound: false });
  const graphics = useGraphicsSummary();
  return (
    <>
      <Section title="Autopilot" status={ap.engaged ? `${ap.lateral} · ${ap.vertical === 'ALT' ? `${ap.targetAltitudeFt} kaki` : `${ap.targetFpm} fpm`}` : 'OFF'}>
        <Toggle name="Autopilot" isOn={ap.engaged} onFlip={() => operate(toggleAutopilot)} />
        <Segments options={[['ROL', 'Datar'], ['HDG', 'Arah'], ['NAV', 'Tujuan']]} value={ap.lateral} onPick={(lateral) => set((sim) => { sim.state.autopilot.lateral = lateral; })} />
        <Stepper name="Arah" value={pad(ap.headingBug || 360)} steps={[[-10, '−10'], [10, '+10']]} onStep={(d) => quiet((sim) => nudgeHeading(sim, d))} />
        <Segments options={[['ALT', 'Tahan ketinggian'], ['VS', 'Laju naik']]} value={ap.vertical} onPick={(vertical) => set((sim) => { sim.state.autopilot.vertical = vertical; })} />
        <Stepper name="Ketinggian" value={String(ap.targetAltitudeFt)} steps={[[-500, '−500'], [500, '+500']]} onStep={(d) => quiet((sim) => nudgeAltitude(sim, d))} />
        <Stepper name="Laju" value={String(ap.targetFpm)} steps={[[-100, '−100'], [100, '+100']]} onStep={(d) => quiet((sim) => nudgeClimb(sim, d))} />
      </Section>
      <Section title="Mesin dan bahan bakar" status={`${MAGNETOS[w.magnetos]} · ${TANKS[w.fuelSelector]}`}>
        <Segments options={[[0, 'OFF'], [1, 'R'], [2, 'L'], [3, 'R+L']]} value={w.magnetos} onPick={(magnetos) => set((sim) => { sim.controls.switches.magnetos = magnetos; })} />
        <div className="row">
          Starter
          <button
            type="button" className="switch" aria-label="Starter" aria-pressed={w.starter}
            onPointerDown={() => quiet((sim) => { sim.controls.switches.starter = true; })}
            onPointerUp={() => quiet((sim) => { sim.controls.switches.starter = false; })}
            onPointerLeave={() => quiet((sim) => { sim.controls.switches.starter = false; })}
            onPointerCancel={() => quiet((sim) => { sim.controls.switches.starter = false; })}
          >Tahan</button>
        </div>
        <div className="row">
          Campuran
          <input id="mixture" type="range" min="0" max="1" step="0.01" aria-label="Campuran" value={view.mixture} onChange={(event) => { const value = Number(event.target.value); quiet((sim) => { sim.controls.mixture = value; }); }} />
        </div>
        {toggle('Pompa bantu', 'fuelPump')}
        <Segments options={[['left', 'Kiri'], ['both', 'Ki+Ka'], ['right', 'Kanan'], ['off', 'OFF']]} value={w.fuelSelector} onPick={(tank) => set((sim) => { sim.controls.switches.fuelSelector = tank; })} />
      </Section>
      <Section title="Listrik" status={w.master ? (w.avionics ? 'Master · Avionik' : 'Master ON') : 'Master OFF'}>
        {toggle('Master', 'master')}
        {toggle('Alternator', 'alternator')}
        {toggle('Avionik', 'avionics')}
        {toggle('Lampu navigasi', 'navLights')}
        {toggle('Lampu landing', 'landingLight')}
      </Section>
      <Section title="Instrumen" status={`QNH ${view.altimeterHpa}`}>
        <Stepper name="QNH" value={String(view.altimeterHpa)} steps={[[-1, '−1'], [1, '+1']]} onStep={(d) => quiet((sim) => { sim.state.instruments.altimeterHpa += d; })} />
        {toggle('Pemanas pitot', 'pitotHeat')}
        {toggle('Statis cadangan', 'alternateStatic')}
        <div className="row">Indikator arah<button type="button" onClick={() => set((sim) => alignHeading(sim.state.instruments))}>Cocokkan</button></div>
        {toggle('Rem parkir', 'parkingBrake')}
      </Section>
      <Section title="Grafis" status={graphics}>
        <GraphicsPicker />
      </Section>
    </>
  );
}

/**
 * Bagian yang bisa dibuka-tutup dengan ringkasan status di judulnya.
 * Di layar sentuh hanya Autopilot yang terbuka di awal, dan membuka satu bagian menutup yang lain.
 */
function Section({ title, status, children }: { title: string; status: string; children: ReactNode }) {
  const isInitiallyOpen = useRef(!isTouchDevice() || title === 'Autopilot').current;
  const onToggle = (event: SyntheticEvent<HTMLDetailsElement>) => {
    const section = event.currentTarget;
    if (!section.open || !isTouchDevice()) return;
    for (const other of section.parentElement!.querySelectorAll('details')) if (other !== section) other.open = false;
    section.scrollIntoView({ block: 'nearest' });
  };
  return (
    <details open={isInitiallyOpen} onToggle={onToggle}>
      <summary><h3>{title}</h3><span className="section-status">{status}</span></summary>
      {children}
    </details>
  );
}

function Toggle({ name, isOn, onFlip }: { name: string; isOn: boolean; onFlip: () => void }) {
  return <div className="row">{name}<button type="button" className="switch" aria-label={name} aria-pressed={isOn} onClick={onFlip}>{isOn ? 'ON' : 'OFF'}</button></div>;
}

function Stepper({ name, value, steps, onStep }: { name: string; value: string; steps: [[number, string], [number, string]]; onStep: (delta: number) => void }) {
  const [down, up] = steps;
  return (
    <div className="row">
      {name}
      <div className="stepper">
        <button type="button" aria-label={`${name} ${down[1]}`} onClick={() => onStep(down[0])}>{down[1]}</button>
        <output>{value}</output>
        <button type="button" aria-label={`${name} ${up[1]}`} onClick={() => onStep(up[0])}>{up[1]}</button>
      </div>
    </div>
  );
}
