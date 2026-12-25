/** Medan, bandara, dan permukaan yang diinjak roda. Dipakai bersama oleh simulasi dan tampilan. */
import { AIRPORTS, LANDMARKS, VORS } from '../config/airports.ts';
import { DEG } from '../core/units.ts';
import { wrap360 } from '../core/math.ts';
import type { TerrainData } from './TerrainData.ts';
import type { GroundSample } from '../sim/landingGear.ts';

const TAXIWAY_OFFSET = 190, TAXIWAY_HALF = 11;

export interface RunwayEnd { id: string; x: number; y: number; headingDeg: number }

export interface Runway {
  low: RunwayEnd;
  high: RunwayEnd;
  length: number;
  width: number;
  /** Arah satuan dari low ke high. */
  along: { x: number; y: number };
  /** Arah satuan ke kanan. */
  across: { x: number; y: number };
}

type AirportSource = (typeof AIRPORTS)[number];
/** Bandara dalam koordinat lokal, dengan landasan dan ketinggian tanahnya. */
export type Airport = Omit<AirportSource, 'runways'> & { runways: Runway[]; x: number; y: number; elevation: number };

/** Tempat bernama dalam koordinat lokal, dengan ketinggian tanahnya. */
export type Landmark = World['landmarks'][number];

export class World {
  terrain: TerrainData;
  airports: Airport[];
  vors: Array<(typeof VORS)[number] & { x: number; y: number }>;
  landmarks: Array<(typeof LANDMARKS)[number] & { x: number; y: number; elevation: number }>;
  isWet = false;

  constructor(terrain: TerrainData) {
    this.terrain = terrain;
    this.airports = AIRPORTS.map((airport) => this.#buildAirport(airport));
    this.vors = VORS.map((vor) => ({ ...vor, ...terrain.toLocal(vor.lat, vor.lon) }));
    this.landmarks = LANDMARKS.map((mark) => {
      const at = terrain.toLocal(mark.lat, mark.lon);
      return { ...mark, ...at, elevation: terrain.elevationOf(mark.name) };
    });
  }

  #buildAirport(airport: AirportSource): Airport {
    const runways = airport.runways.map((runway): Runway => {
      const a = this.terrain.toLocal(runway.low.lat, runway.low.lon), b = this.terrain.toLocal(runway.high.lat, runway.high.lon);
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const along = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
      const headingDeg = wrap360(Math.atan2(along.y, along.x) / DEG);
      return {
        low: { id: runway.low.id, ...a, headingDeg }, high: { id: runway.high.id, ...b, headingDeg: wrap360(headingDeg + 180) },
        length, width: runway.widthM, along, across: { x: -along.y, y: along.x },
      };
    });
    const main = runways[0];
    const x = (main.low.x + main.high.x) / 2, y = (main.low.y + main.high.y) / 2;
    return { ...airport, runways, x, y, elevation: this.terrain.elevationOf(airport.code) };
  }

  airport(code: string) {
    const found = this.airports.find((airport) => airport.code === code);
    if (!found) throw new Error(`Bandara ${code} tidak dikenal`);
    return found;
  }

  landmark(name: string) {
    const found = this.landmarks.find((mark) => mark.name === name);
    if (!found) throw new Error(`Tempat ${name} tidak dikenal`);
    return found;
  }

  /** Ujung landasan beserta landasannya. */
  runwayEnd(code: string, id: string) {
    for (const runway of this.airport(code).runways) {
      for (const end of [runway.low, runway.high]) if (end.id === id) return { runway, end };
    }
    throw new Error(`Landasan ${code} ${id} tidak dikenal`);
  }

  /** Posisi relatif terhadap landasan: jarak dari ambang `end` searah pendaratan dan simpangan kanan dari garis tengah. */
  runwayPosition(end: RunwayEnd, x: number, y: number) {
    const cos = Math.cos(end.headingDeg * DEG), sin = Math.sin(end.headingDeg * DEG);
    const dx = x - end.x, dy = y - end.y;
    return { along: dx * cos + dy * sin, right: -dx * sin + dy * cos };
  }

  /** Keadaan tanah di bawah satu titik, untuk roda dan benturan. */
  sample(x: number, y: number): GroundSample {
    const height = this.terrain.heightAt(x, y);
    for (const airport of this.airports) {
      if (Math.abs(x - airport.x) > 4500 || Math.abs(y - airport.y) > 4500) continue;
      if (airport.runways.some((runway) => this.#isPaved(airport, runway, x, y))) {
        return { height, normal: FLAT, surface: this.isWet ? 'wetAsphalt' : 'asphalt' };
      }
    }
    const isWater = this.terrain.coverAt(x, y).water > 0.6 && !this.#isNearRunway(x, y);
    return { height, normal: this.terrain.normalAt(x, y), surface: isWater ? 'water' : 'grass' };
  }

  #isPaved(airport: Airport, runway: Runway, x: number, y: number) {
    const { along, right } = this.runwayPosition(runway.low, x, y);
    if (along < -65 || along > runway.length + 65) return false;
    const side = right * airport.apronSide;
    if (Math.abs(right) < runway.width / 2 + 1) return true;
    if (Math.abs(side - TAXIWAY_OFFSET) < TAXIWAY_HALF) return true;
    if (side > 0 && side < TAXIWAY_OFFSET && taxiLinks(runway.length).some((at) => Math.abs(along - at) < TAXIWAY_HALF)) return true;
    return side >= TAXIWAY_OFFSET && side < TAXIWAY_OFFSET + 190 && Math.abs(along - runway.length * 0.45) < 420;
  }

  #isNearRunway(x: number, y: number) {
    return this.airports.some((airport) => Math.hypot(x - airport.x, y - airport.y) < 2300);
  }

  /** Bandara terdekat dan jaraknya (m). */
  nearestAirport(x: number, y: number) {
    let best = this.airports[0], distance = Infinity;
    for (const airport of this.airports) {
      const d = Math.hypot(x - airport.x, y - airport.y);
      if (d < distance) { best = airport; distance = d; }
    }
    return { airport: best, distance };
  }

  /** Ujung landasan yang paling menghadap angin. */
  runwayIntoWind(airport: Airport, windFromDeg: number) {
    const ends = [airport.runways[0].low, airport.runways[0].high];
    return ends.sort((a, b) => Math.cos((b.headingDeg - windFromDeg) * DEG) - Math.cos((a.headingDeg - windFromDeg) * DEG))[0];
  }
}

const FLAT = { x: 0, y: 0, z: -1 };
/** Letak penghubung taxiway sepanjang landasan. */
export const taxiLinks = (length: number) => [12, length * 0.3, length * 0.6, length - 12];
export const AIRPORT_LAYOUT = { taxiwayOffset: TAXIWAY_OFFSET, taxiwayHalf: TAXIWAY_HALF, apronDepth: 190, apronHalf: 420, apronAt: 0.45 };
