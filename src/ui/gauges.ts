/** Instrumen analog. Tiap fungsi menggambar pada lingkaran satuan berjari-jari 100. */
import type { AircraftConfig } from '../config/aircraft.ts';
import { clamp, lookup, wrap360 } from '../core/math.ts';
import type { NavReading } from '../game/Navigation.ts';
import type { SimState } from '../sim/Simulation.ts';
import type { Controls } from '../sim/controls.ts';
import type { WindReport } from '../sim/windReport.ts';

type G = CanvasRenderingContext2D;

/** Semua yang dibaca instrumen pada satu gambar. */
export interface GaugeData {
  inst: SimState['instruments'];
  engine: SimState['engine'];
  fuel: SimState['fuel'];
  electrical: SimState['electrical'];
  autopilot: SimState['autopilot'];
  nav: NavReading & { headingDeg: number };
  speeds: AircraftConfig['speeds'];
  controls: Controls;
  flaps: number;
  wind: WindReport;
  /** Instrumen kecil: teks tambahan disembunyikan. */
  isSmall: boolean;
}

/** `face` digambar sekali dan disimpan; `draw` digambar ulang tiap pembaruan. */
interface Gauge { title: string; face: (g: G, data: GaugeData) => void; draw: (g: G, data: GaugeData) => void }

const INK = '#f4f4ee', DIM = '#a9aeaa', FACE = '#141616', RED = '#ff4b3a', GREEN = '#35b86b', AMBER = '#f0b429', SKY = '#3f86c6', EARTH = '#7b5636';
const FONT = 'B612, "Helvetica Neue", Arial, sans-serif';
const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;

function face(g: G) {
  const rim = g.createLinearGradient(-70, -100, 70, 100);
  rim.addColorStop(0, '#5b6062'); rim.addColorStop(0.5, '#2a2d2e'); rim.addColorStop(1, '#17191a');
  disc(g, 100, rim); disc(g, 93, '#0a0b0b'); disc(g, 91, FACE);
}
function disc(g: G, r: number, color: string | CanvasGradient) { g.fillStyle = color; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }
function tick(g: G, deg: number, from: number, to: number, width = 2, color = INK) { const a = rad(deg), c = Math.cos(a), s = Math.sin(a); g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(c * from, s * from); g.lineTo(c * to, s * to); g.stroke(); }
function arc(g: G, from: number, to: number, r: number, width: number, color: string) { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.arc(0, 0, r, rad(from), rad(to)); g.stroke(); }
function text(g: G, value: string, x: number, y: number, size = 16, color = INK, weight = 400) { g.fillStyle = color; g.font = `${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(value, x, y); }
function label(g: G, value: string, deg: number, r: number, size: number) { const a = rad(deg); text(g, value, Math.cos(a) * r, Math.sin(a) * r, size); }
function needle(g: G, deg: number, length: number, width = 5, color = INK, tail = 18) {
  g.save(); g.rotate((deg * Math.PI) / 180); g.fillStyle = color; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 5; g.shadowOffsetY = 2;
  g.beginPath(); g.moveTo(-width / 2, tail); g.lineTo(-width / 2, -length * 0.72); g.lineTo(0, -length); g.lineTo(width / 2, -length * 0.72); g.lineTo(width / 2, tail); g.fill(); g.restore();
}
const hub = (g: G) => disc(g, 8, '#2f3333');

/** Skala ASI tidak linear: rentang rendah lebih lebar. */
const SPEED_SCALE = [[0, 0], [40, 32], [60, 74], [80, 120], [100, 166], [120, 208], [140, 246], [160, 282], [180, 314], [200, 342]];
const speedAngle = (kt: number) => lookup(SPEED_SCALE, kt);

export type GaugeName = 'airspeed' | 'attitude' | 'altimeter' | 'turn' | 'heading' | 'vertical' | 'tachometer' | 'navigation' | 'levers' | 'engine';

export const GAUGES: Record<GaugeName, Gauge> = {
  airspeed: {
    title: 'Kecepatan',
    face(g, { speeds }) {
      face(g);
      arc(g, speedAngle(speeds.vs0), speedAngle(speeds.vfe), 77, 4, INK); arc(g, speedAngle(speeds.vs1), speedAngle(speeds.vno), 85, 9, GREEN);
      arc(g, speedAngle(speeds.vno), speedAngle(speeds.vne), 85, 9, AMBER); tick(g, speedAngle(speeds.vne), 74, 91, 5, RED);
      for (let kt = 40; kt <= 200; kt += 10) { const isMajor = kt % 20 === 0; tick(g, speedAngle(kt), isMajor ? 72 : 79, 90, isMajor ? 3 : 1.6); if (isMajor) label(g, String(kt), speedAngle(kt), 57, 17); }
      text(g, 'KNOT', 0, 30, 11, DIM);
    },
    draw(g, { inst }) { needle(g, speedAngle(inst.airspeedKt), 78); hub(g); },
  },

  attitude: {
    title: 'Sikap',
    face,
    draw(g, { inst }) {
      g.save(); g.beginPath(); g.arc(0, 0, 91, 0, 7); g.clip();
      g.rotate((-inst.rollDeg * Math.PI) / 180);
      const shift = clamp(inst.pitchDeg, -32, 32) * 2.5;
      g.fillStyle = SKY; g.fillRect(-140, -240, 280, 240 + shift); g.fillStyle = EARTH; g.fillRect(-140, shift, 280, 240);
      g.fillStyle = INK; g.fillRect(-140, shift - 1.2, 280, 2.4);
      for (const p of [-20, -15, -10, -5, 5, 10, 15, 20]) { const w = p % 10 ? 13 : 26, y = shift - p * 2.5; g.fillRect(-w, y - 0.9, w * 2, 1.8); if (p % 10 === 0) { text(g, String(Math.abs(p)), -40, y, 12); text(g, String(Math.abs(p)), 40, y, 12); } }
      g.restore();
      g.save(); g.rotate((-inst.rollDeg * Math.PI) / 180);
      arc(g, -62, 62, 86, 11, 'rgba(12,20,24,.55)');
      for (const b of [-60, -30, -20, -10, 0, 10, 20, 30, 60]) tick(g, b, 80, Math.abs(b) % 30 ? 87 : 91, 2.4);
      g.restore();
      g.fillStyle = '#ff8a3c'; g.beginPath(); g.moveTo(0, -80); g.lineTo(-6, -67); g.lineTo(6, -67); g.fill();
      g.strokeStyle = '#ff8a3c'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(-54, 0); g.lineTo(-20, 0); g.lineTo(-11, 9); g.moveTo(54, 0); g.lineTo(20, 0); g.lineTo(11, 9); g.stroke(); g.lineCap = 'butt'; disc(g, 3.4, '#ff8a3c');
      if (inst.gyroSpin < 0.6) { g.fillStyle = RED; g.fillRect(-30, 40, 60, 18); text(g, 'VAKUM', 0, 50, 13, '#fff', 700); }
    },
  },

  altimeter: {
    title: 'Ketinggian',
    face(g) {
      face(g);
      for (let i = 0; i < 50; i++) { const isMajor = i % 5 === 0; tick(g, i * 7.2, isMajor ? 76 : 83, 90, isMajor ? 3 : 1.4); if (isMajor) label(g, String(i / 5), i * 7.2, 62, 20); }
      text(g, 'KAKI × 100', 0, -30, 10, DIM);
    },
    draw(g, { inst }) {
      const ft = inst.altitudeFt;
      g.fillStyle = '#050606'; g.fillRect(18, -10, 36, 20); text(g, String(Math.round(inst.altimeterHpa)), 36, 1, 12.5);
      g.fillStyle = '#050606'; g.fillRect(-30, 24, 60, 21); text(g, String(Math.round(ft / 10) * 10), 0, 35, 16, INK, 700);
      needle(g, ((ft % 10000) / 10000) * 360, 46, 9, DIM, 12); needle(g, ((ft % 1000) / 1000) * 360, 80); hub(g);
    },
  },

  turn: {
    title: 'Koordinasi',
    face(g) {
      face(g);
      for (const side of [-1, 1]) { tick(g, 90 * side, 74, 90, 4); tick(g, 90 * side + 20 * side, 74, 90, 4); }
      text(g, 'L', -62, 42, 15); text(g, 'R', 62, 42, 15); text(g, '2 MENIT', 0, 78, 11, DIM);
      g.fillStyle = '#0a0b0b'; g.beginPath(); g.roundRect(-40, 47, 80, 19, 9); g.fill();
    },
    draw(g, { inst }) {
      g.save(); g.rotate((clamp(inst.turnRateDeg / 3, -2, 2) * 20 * Math.PI) / 180);
      g.fillStyle = INK; g.beginPath(); g.roundRect(-70, -3, 140, 6, 3); g.fill(); g.fillRect(-2.5, -22, 5, 22); disc(g, 9, INK); g.restore();
      g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(-9.5, 47, 19, 19);
      g.fillStyle = '#dfe3df'; g.beginPath(); g.arc(inst.slip * 30, 56.5, 7.8, 0, 7); g.fill();
    },
  },

  heading: {
    title: 'Arah',
    face,
    draw(g, { inst, nav, autopilot, wind, isSmall }) {
      g.save(); g.rotate((-inst.headingDeg * Math.PI) / 180);
      // Panah angin di piringan: berpangkal di arah datang angin, menunjuk ke tengah.
      if (wind && wind.kt >= 0.5) { g.save(); g.rotate((wind.fromDeg * Math.PI) / 180); g.strokeStyle = g.fillStyle = '#8fd3ff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -54); g.lineTo(0, -40); g.stroke(); g.beginPath(); g.moveTo(0, -36); g.lineTo(-6, -45); g.lineTo(6, -45); g.fill(); g.restore(); }
      for (let d = 0; d < 360; d += 5) tick(g, d, d % 10 ? 84 : 78, 90, d % 30 ? 1.4 : 2.8);
      for (let d = 0; d < 360; d += 30) { g.save(); g.rotate((d * Math.PI) / 180); text(g, ({ 0: 'U', 90: 'T', 180: 'S', 270: 'B' } as Record<number, string>)[d] ?? String(d / 10), 0, -63, 18, d % 90 ? INK : '#ffb48f', 700); g.restore(); }
      if (autopilot.engaged || autopilot.hasHeadingBug) { g.save(); g.rotate((autopilot.headingBug * Math.PI) / 180); g.fillStyle = '#ff8a3c'; g.fillRect(-9, -91, 18, 7); g.restore(); }
      if (nav.name) { g.save(); g.rotate((nav.bearingDeg * Math.PI) / 180); g.fillStyle = '#5fd0c5'; g.beginPath(); g.moveTo(0, -90); g.lineTo(-7, -76); g.lineTo(7, -76); g.fill(); g.restore(); }
      g.restore();
      g.fillStyle = '#ff8a3c'; g.beginPath(); g.moveTo(0, -34); g.lineTo(6, -8); g.lineTo(32, 6); g.lineTo(32, 11); g.lineTo(5, 7); g.lineTo(4, 24); g.lineTo(12, 30); g.lineTo(12, 33); g.lineTo(-12, 33); g.lineTo(-12, 30); g.lineTo(-4, 24); g.lineTo(-5, 7); g.lineTo(-32, 11); g.lineTo(-32, 6); g.lineTo(-6, -8); g.fill();
      tick(g, 0, 72, 92, 3, '#ff8a3c');
      if (wind && wind.kt >= 0.5 && !isSmall) text(g, `${Math.round(wind.kt)} KT`, 0, 45, 11, '#8fd3ff', 700);
    },
  },

  vertical: {
    title: 'Naik/turun',
    face(g) {
      face(g);
      for (let v = -20; v <= 20; v++) { const isMajor = v % 5 === 0; tick(g, 270 + v * 8.5, isMajor ? 74 : 82, 90, isMajor ? 3 : 1.4); if (isMajor && Math.abs(v) < 20) label(g, String(Math.abs(v)), 270 + v * 8.5, 58, 17); }
      label(g, '20', 90, 58, 17); text(g, 'KAKI/MNT', 0, -24, 10, DIM); text(g, '× 100', 0, 26, 10, DIM);
    },
    draw(g, { inst }) { needle(g, 270 + clamp(inst.verticalSpeedFpm / 100, -21, 21) * 8.5, 80); hub(g); },
  },

  tachometer: {
    title: 'RPM',
    face(g) {
      face(g);
      const at = (rpm: number) => -130 + (rpm / 3500) * 260;
      arc(g, at(2100), at(2700), 85, 9, GREEN); tick(g, at(2700), 72, 91, 5, RED);
      for (let r = 0; r <= 35; r++) { const isMajor = r % 5 === 0; tick(g, at(r * 100), isMajor ? 74 : 82, 90, isMajor ? 3 : 1.4); if (isMajor) label(g, String(r), at(r * 100), 58, 17); }
      text(g, 'RPM × 100', 0, 34, 10, DIM);
    },
    draw(g, { engine }) { needle(g, -130 + (clamp(engine.rpm, 0, 3500) / 3500) * 260, 80); hub(g); text(g, `${Math.round(engine.rpm / 10) * 10}`, 0, 58, 17, INK, 700); },
  },

  navigation: {
    title: 'Navigasi',
    face(g) { face(g); for (let i = -2; i <= 2; i++) if (i) { g.fillStyle = DIM; g.beginPath(); g.arc(i * 20, 0, 2.6, 0, 7); g.arc(0, i * 20, 2.6, 0, 7); g.fill(); } g.strokeStyle = DIM; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 7, 0, 7); g.stroke(); },
    draw(g, { nav }) {
      text(g, nav.name || 'TANPA TUJUAN', 0, -66, nav.name ? 14 : 11, nav.name ? INK : DIM, 700);
      if (nav.name) text(g, `${nav.distanceNm.toFixed(1)} NM`, 0, 68, 15);
      if (nav.localizer !== null) { g.fillStyle = INK; g.fillRect(nav.localizer * 42 - 2, -48, 4, 96); }
      if (nav.glideslope !== null) { g.fillStyle = INK; g.fillRect(-48, -nav.glideslope * 42 - 2, 96, 4); }
      if (nav.name && nav.localizer === null) { g.save(); g.rotate(((wrap360(nav.bearingDeg - nav.headingDeg)) * Math.PI) / 180); g.fillStyle = '#5fd0c5'; g.beginPath(); g.moveTo(0, -48); g.lineTo(-9, -28); g.lineTo(-3, -28); g.lineTo(-3, 34); g.lineTo(3, 34); g.lineTo(3, -28); g.lineTo(9, -28); g.fill(); g.restore(); }
    },
  },

  levers: {
    title: 'Tuas',
    face(g) { face(g); ['GAS', 'CAMP', 'FLAP', 'TRIM'].forEach((name, i) => { const x = -45 + i * 30; g.fillStyle = '#2b3030'; g.fillRect(x - 5, -52, 10, 92); text(g, name, x, 53, 10.5, DIM); }); },
    draw(g, { controls, flaps }) {
      const bar = (i: number, value: number, color: string) => { const x = -45 + i * 30, h = 92 * value; g.fillStyle = color; g.fillRect(x - 5, 40 - h, 10, h); };
      bar(0, controls.throttle, INK); bar(1, controls.mixture, '#e2564a'); bar(2, flaps / 30, '#5fd0c5');
      g.fillStyle = INK; g.fillRect(35, -8 - controls.trim * 42, 20, 5);
    },
  },

  engine: {
    title: 'Mesin',
    face(g) { face(g); },
    draw(g, { engine, fuel, electrical, inst }) {
      const row = (y: number, name: string, value: number, shown: string, low: number, high: number) => {
        const isBad = value < low || value > high;
        text(g, name, -34, y, 11, DIM); text(g, shown, 32, y, 14, isBad ? RED : INK, 700);
      };
      row(-58, 'TANGKI KI', fuel.left, `${fuel.left.toFixed(0)} gal`, 5, 99); row(-39, 'TANGKI KA', fuel.right, `${fuel.right.toFixed(0)} gal`, 5, 99);
      row(-18, 'OLI PSI', engine.oilPressure, engine.oilPressure.toFixed(0), 20, 115); row(1, 'OLI °F', engine.oilTempF, engine.oilTempF.toFixed(0), 0, 245);
      row(20, 'EGT °F', 0, engine.egtF.toFixed(0), -1, 1); row(39, 'VOLT', electrical.volts, electrical.volts.toFixed(1), 24.5, 31); row(58, 'VAKUM', inst.vacuum, inst.vacuum.toFixed(1), 3, 5.6);
    },
  },
};
