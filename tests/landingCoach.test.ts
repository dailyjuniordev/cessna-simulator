import assert from 'node:assert/strict';
import test from 'node:test';
import { LandingCoach } from '../src/game/LandingCoach.ts';
import type { NavReading } from '../src/game/Navigation.ts';
import type { Simulation } from '../src/sim/Simulation.ts';

const good = { speed: 66, height: 600, climb: -400, glideslope: 0, localizer: 0, distance: 2, track: 245, running: true, landingHelp: true, engaged: false, onGround: false };
type Flight = typeof good;

/** Jalankan pelatih selama `seconds` dan kumpulkan petunjuknya. */
function tips(change: Partial<Flight>, seconds = 3, coach = new LandingCoach('keyboard')) {
  const f = { ...good, ...change }, list: string[] = [];
  const sim = {
    assists: { landingHelp: f.landingHelp },
    state: { onGround: f.onGround, autopilot: { engaged: f.engaged }, engine: { running: f.running }, instruments: { airspeedKt: f.speed, headingDeg: 245 } },
    derived: { heightFt: f.height, climbFpm: f.climb, trackDeg: f.track },
  } as unknown as Simulation;
  const nav = { localizer: f.localizer, glideslope: f.glideslope, distanceNm: f.distance, courseDeg: 245 } as NavReading;
  for (let t = 0; t < seconds; t += 0.1) { const tip = coach.update(sim, nav, 0.1); if (tip) list.push(tip); }
  return list;
}

test('Pelatih mendarat: petunjuk sesuai kesalahan', () => {
  const cases: Array<[Partial<Flight>, RegExp]> = [
    [{ speed: 50 }, /pelan/], [{ glideslope: 1.1 }, /rendah/], [{ speed: 90, height: 400 }, /cepat/], [{ glideslope: -1.1 }, /tinggi/],
    [{ localizer: 0.8 }, /ke kanan/], [{ localizer: -0.8 }, /ke kiri/], [{ height: 20, distance: 0.1 }, /ratakan/],
  ];
  for (const [change, expected] of cases) { const list = tips(change); assert.equal(list.length, 1, JSON.stringify(change)); assert.match(list[0], expected); }
});

test('Pelatih mendarat: yang paling berbahaya didahulukan', () => assert.match(tips({ speed: 50, glideslope: 1.1, localizer: 1 })[0], /pelan/));

test('Pelatih mendarat: diam bila pendekatan baik, sudah dikoreksi, di Realistis, dengan autopilot, atau jauh', () => {
  for (const change of [{}, { glideslope: 1.1, climb: -50 }, { localizer: 0.8, track: 255 }, { speed: 50, landingHelp: false }, { speed: 50, engaged: true }, { speed: 50, distance: 9 }, { speed: 50, onGround: true }]) {
    assert.deepEqual(tips(change), [], JSON.stringify(change));
  }
});

test('Pelatih mendarat: menunggu 1,5 detik, memberi jeda, dan berhenti setelah tiga kali', () => {
  assert.equal(tips({ speed: 50 }, 1).length, 0);
  assert.equal(tips({ speed: 50 }, 9).length, 1);
  assert.equal(tips({ speed: 50 }, 90).length, 3);
});

test('Pelatih mendarat: saat mesin mati tidak pernah menyebut gas', () => {
  for (const change of [{ speed: 50 }, { glideslope: 1.1 }, { glideslope: -1.1 }, { speed: 95 }, { height: 20, distance: 0.1 }]) {
    for (const tip of tips({ ...change, running: false })) assert.doesNotMatch(tip, /gas/i);
  }
});
