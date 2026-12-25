/** Tujuan terpilih: arah, jarak, waktu, dan simpangan terhadap jalur pendekatan 3°. */
import { clamp, wrap180, wrap360 } from '../core/math.ts';
import { DEG, NM } from '../core/units.ts';
import type { Simulation } from '../sim/Simulation.ts';
import type { Airport, Landmark, RunwayEnd, World } from '../world/World.ts';

export interface NavReading {
  name: string;
  bearingDeg: number;
  distanceNm: number;
  minutes: number | null;
  /** Simpangan localizer −1.2…1.2, null di luar jangkauan. */
  localizer: number | null;
  glideslope: number | null;
  courseDeg: number;
  /** Tujuannya tempat wisata, bukan landasan. */
  isSight: boolean;
}

export class Navigation {
  readonly world: World;
  target: { airport: Airport; end: RunwayEnd } | null = null;
  /** Tempat wisata yang sedang dituju; didahulukan dari `target`. */
  sight: Landmark | null = null;
  readonly reading: NavReading = { name: '', bearingDeg: 0, distanceNm: Infinity, minutes: null, localizer: null, glideslope: null, courseDeg: 0, isSight: false };

  constructor(world: World) {
    this.world = world;
  }

  setTarget(code: string | null, runwayId?: string, windFromDeg = 0) {
    this.sight = null;
    if (!code) { this.target = null; return; }
    const airport = this.world.airport(code);
    const end = runwayId ? this.world.runwayEnd(code, runwayId).end : this.world.runwayIntoWind(airport, windFromDeg);
    this.target = { airport, end };
  }

  setSight(name: string | null) { this.sight = name ? this.world.landmark(name) : null; }

  update(sim: Simulation) {
    const { x, y, z } = sim.state.position, r = this.reading;
    r.isSight = this.sight !== null;
    if (this.sight) { this.#toSight(this.sight, sim); return; }
    if (!this.target) { r.name = ''; r.distanceNm = Infinity; r.localizer = r.glideslope = r.minutes = null; sim.desiredTrackDeg = null; return; }
    const { airport, end } = this.target;
    r.name = `${airport.code} ${end.id}`;
    r.courseDeg = end.headingDeg;
    this.#aim(end, sim);

    // Localizer dipasang di ujung jauh landasan, glideslope di zona sentuh.
    const at = this.world.runwayPosition(end, x, y), before = -at.along;
    const isOnApproach = before > -600 && before < 12 * NM && Math.abs(at.right) < before * 0.7 + 400;
    r.localizer = isOnApproach ? clamp(-Math.atan2(at.right, before + 2800) / DEG / 2.5, -1.2, 1.2) : null;
    r.glideslope = isOnApproach && before > -250 ? clamp((3 - Math.atan2(-z - airport.elevation, before + 300) / DEG) / 0.7, -1.2, 1.2) : null;

    let track = r.bearingDeg;
    if (r.localizer !== null && before > 0) track = r.courseDeg + clamp(-at.right * 0.045, -35, 35);
    this.#steer(track, sim);
  }

  #toSight(sight: Landmark, sim: Simulation) {
    const r = this.reading;
    r.name = sight.name;
    r.localizer = r.glideslope = null;
    this.#aim(sight, sim);
    r.courseDeg = r.bearingDeg;
    this.#steer(r.bearingDeg, sim);
  }

  /** Arah, jarak, dan waktu ke satu titik. */
  #aim(point: { x: number; y: number }, sim: Simulation) {
    const r = this.reading, dx = point.x - sim.state.position.x, dy = point.y - sim.state.position.y;
    r.bearingDeg = wrap360(Math.atan2(dy, dx) / DEG);
    r.distanceNm = Math.hypot(dx, dy) / NM;
    r.minutes = sim.derived.groundSpeedKt > 25 ? (r.distanceNm / sim.derived.groundSpeedKt) * 60 : null;
  }

  /** Koreksi hanyutan angin untuk autopilot: arah hidung = arah tujuan + sudut hanyut. */
  #steer(track: number, sim: Simulation) { sim.desiredTrackDeg = wrap360(track + wrap180(sim.state.instruments.headingDeg - sim.derived.trackDeg)); }
}
