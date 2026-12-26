/**
 * Simulasi satu pesawat. Tidak tahu apa pun tentang layar, sehingga bisa diuji di Node
 * atau dipindah ke Web Worker tanpa perubahan.
 */
import { add, approach, bodyToWorld, clamp, cross, dot, eulerFromQuat, integrateQuat, length, lerp, quatFromEuler, scale, slew, sub, vec, worldToBody } from '../core/math.ts';
import { DEG, FPM, FT, G, KT, LB } from '../core/units.ts';
import { computeAerodynamics } from './aerodynamics.ts';
import { airAt } from './atmosphere.ts';
import { createAutopilotState, isOverridden, stepAutopilot, trimForAutopilot } from './autopilot.ts';
import { createControls } from './controls.ts';
import { createElectricalState, stepElectrical } from './electrical.ts';
import { drawFuel } from './fuel.ts';
import { createInstrumentState, stepInstruments } from './instruments.ts';
import { computeGear, findStrike } from './landingGear.ts';
import { applyAssists, createAssistState } from './pilotAssist.ts';
import { createEngineState, fuelBurned, gallonsToKg, stepPowerplant } from './powerplant.ts';
import { flapLimitKt } from '../config/aircraft.ts';
import type { AircraftConfig } from '../config/aircraft.ts';
import { createAutoTrimState, stepAutoTrim } from './autoTrim.ts';
import { createRunUpState, stepRunUp } from './runUp.ts';
import type { Assists } from '../config/assists.ts';
import type { Euler, Vec3 } from '../core/math.ts';
import type { Controls } from './controls.ts';
import type { GroundSample, TerrainSampler } from './landingGear.ts';
import type { Stick } from './pilotAssist.ts';
import type { WindField } from './WindField.ts';

const GEAR_SUBSTEPS = 4;
/**
 * Flap yang dipaksa turun di atas `margin` kali batas kecepatannya menumpuk beban, makin cepat makin besar kelebihannya
 * (satu detik beban per detik tiap `excess`, paling banyak `maxRate`), lalu macet setelah `jamSeconds`.
 */
const FLAP_STRESS = { margin: 1.1, excess: 0.1, maxRate: 3, jamSeconds: 3 };

/** Keadaan awal pesawat, seluruhnya data polos supaya mudah disimpan. */
function createState(aircraft: AircraftConfig, start: StartState, altitude: number, isAirborne: boolean, running: boolean) {
  const fuel = Math.min(start.fuelGallons ?? 40, aircraft.fuel.usableGallonsPerTank * 2);
  const engine = createEngineState(running);
  if (isAirborne && running) engine.rpm = 2200;
  return {
    time: 0,
    position: vec(start.position.x, start.position.y, -altitude),
    velocity: vec((start.speedKt ?? 0) * KT, 0, 0),
    attitude: quatFromEuler(0, isAirborne ? 1.5 * DEG : 0.3 * DEG, start.headingDeg * DEG),
    rates: vec(),
    acceleration: vec(0, 0, -G),
    surfaces: { elevator: 0, aileron: 0, rudder: 0, flaps: 0 },
    fuel: { left: fuel / 2, right: fuel / 2 },
    engine,
    electrical: createElectricalState(running),
    instruments: createInstrumentState(start.headingDeg),
    autopilot: createAutopilotState(),
    assist: createAssistState(),
    autoTrim: createAutoTrimState(),
    runUp: createRunUpState(),
    alpha: 0, beta: 0, stalled: 0, alphaDot: 0,
    /** Beban flap yang menumpuk karena terlalu cepat (detik). */ flapStress: 0,
    onGround: !isAirborne, contacts: [!isAirborne, !isAirborne, !isAirborne, false],
    airborneTime: isAirborne ? 10 : 0,
    /** Sudah mendarat setidaknya sekali sejak penerbangan dimulai. */
    landed: false,
    crashed: null as string | null, peakG: 1, distanceM: 0,
  };
}

export interface StartState {
  /** Utara, timur (m). */
  position: { x: number; y: number };
  headingDeg: number;
  /** Ketinggian MSL; tanpa ini pesawat mulai di darat. */
  altitudeM?: number;
  speedKt?: number;
  /** Setelan trim awal −1…1. */
  trim?: number;
  engineRunning?: boolean;
  fuelGallons?: number;
  payloadKg?: { front: number; rear: number };
}

export type SimState = ReturnType<typeof createState>;
export type Failures = Record<'engine' | 'alternator' | 'vacuum' | 'pitot' | 'static' | 'flaps', boolean>;

/** Jenis kecelakaan: benturan keras, sayap atau atap, propeller, air, beban berlebih, atau terlalu cepat. */
export type CrashCause = 'hard' | 'wing' | 'nose' | 'water' | 'overstress' | 'overspeed';

/** Kejadian sejak terakhir diambil: menyentuh tanah, lepas landas, flap macet, autopilot lepas karena stik, atau jatuh. */
export type SimEvent =
  | { type: 'touchdown'; fpm: number; speedKt: number; bankDeg: number; afterAirborne: number }
  | { type: 'liftoff'; speedKt: number }
  | { type: 'flapJam'; degrees: number }
  | { type: 'autopilotOverride' }
  | { type: 'crash'; reason: string; cause: CrashCause; isStalled: boolean };

/** Nilai turunan yang dibaca tampilan, suara, dan penilaian. */
export interface Derived {
  euler: Euler;
  wind: Vec3;
  trueAirspeedKt: number;
  groundSpeedKt: number;
  trackDeg: number;
  climbFpm: number;
  altitudeFt: number;
  heightFt: number;
  massLb: number;
  stallMargin: number;
}

export interface SimulationOptions {
  aircraft: AircraftConfig;
  terrain: TerrainSampler;
  wind: WindField;
  /** Salah satu isi REALISM. */
  assists: Assists;
  start: StartState;
}

/** Data polos hasil `serialize()`. */
export interface SimSnapshot { state: SimState; controls: Controls; failures: Failures; payloadKg: { front: number; rear: number } }

export class Simulation {
  aircraft: AircraftConfig;
  terrain: TerrainSampler;
  wind: WindField;
  assists: Assists;
  events: SimEvent[] = [];
  failures: Failures = { engine: false, alternator: false, vacuum: false, pitot: false, static: false, flaps: false };
  /** Arah menuju titik navigasi untuk mode NAV autopilot. */
  desiredTrackDeg: number | null = null;
  payloadKg: { front: number; rear: number };
  controls: Controls;
  state: SimState;
  derived: Derived;

  constructor({ aircraft, terrain, wind, assists, start }: SimulationOptions) {
    this.aircraft = aircraft;
    this.terrain = terrain;
    this.wind = wind;
    this.assists = assists;
    this.payloadKg = start.payloadKg ?? { front: 77, rear: 0 };

    const running = start.engineRunning ?? true;
    const isAirborne = start.altitudeM !== undefined;
    const ground = terrain.sample(start.position.x, start.position.y);
    this.controls = createControls({ running });
    this.controls.switches.parkingBrake = !isAirborne;
    this.controls.trim = start.trim ?? 0;
    this.state = createState(aircraft, start, start.altitudeM ?? ground.height + 1.235, isAirborne, running);
    this.state.instruments.altimeterHpa = Math.round(wind.weather.qnhHpa);
    this.derived = this.#derive(ground);
  }

  get massKg() {
    const { fuel } = this.state;
    return this.aircraft.mass.emptyKg + this.payloadKg.front + this.payloadKg.rear + gallonsToKg(fuel.left + fuel.right);
  }

  /** Geseran titik berat terhadap acuan, dalam fraksi chord (positif = lebih ke belakang). */
  get cgShift() {
    const m = this.aircraft.mass, fuelKg = gallonsToKg(this.state.fuel.left + this.state.fuel.right);
    const arm = (m.emptyKg * m.emptyArm + this.payloadKg.front * m.frontSeatArm + this.payloadKg.rear * m.rearSeatArm + fuelKg * m.fuelArm) / this.massKg;
    return ((arm - m.referenceArm) * 0.0254) / this.aircraft.wing.chord;
  }

  /** Majukan simulasi satu langkah tetap. */
  step(dt: number) {
    const { state: s, controls, aircraft, failures, assists } = this;
    if (s.crashed) return;
    s.time += dt;
    const { switches } = controls;

    // 1. Udara di sekitar pesawat
    const ground = this.terrain.sample(s.position.x, s.position.y);
    const altitude = -s.position.z;
    const agl = altitude - ground.height;
    const air = airAt(altitude, this.wind.weather);
    const speed = length(s.velocity);
    const gust = this.wind.step(s.position, agl, speed, ground.normal, dt);
    const relative = sub(s.velocity, worldToBody(s.attitude, gust.velocity));
    const airspeed = length(relative);
    const alpha = airspeed > 1 ? Math.atan2(relative.z, relative.x) : 0;
    s.alphaDot = approach(s.alphaDot, airspeed > 12 ? clamp((alpha - s.alpha) / dt, -3, 3) : 0, 0.05, dt);
    s.alpha = alpha;
    s.beta = airspeed > 5 ? Math.asin(clamp(relative.y / airspeed, -1, 1)) : 0;
    const qbar = 0.5 * air.density * airspeed * airspeed;

    // 2. Pilot, bantuan, dan autopilot menggerakkan bidang kendali
    const euler = eulerFromQuat(s.attitude);
    const surfaces = this.#moveSurfaces(euler, dt);

    // 3. Mesin dan bahan bakar
    const isCranking = switches.starter && s.electrical.hasPower && s.engine.rpm < 500;
    const hasFuel = drawFuel(s.fuel, switches.fuelSelector, fuelBurned(s.engine, dt));
    stepPowerplant(aircraft, s.engine, {
      throttle: controls.throttle, mixture: controls.mixture, magnetos: switches.magnetos, starter: switches.starter,
      hasFuel, hasStarterPower: s.electrical.hasPower, failed: failures.engine, autoMixture: assists.autoMixture,
      fuelPump: switches.fuelPump && s.electrical.hasPower, autoPrime: assists.autoPrime,
    }, air, Math.max(relative.x, 0), dt);

    // 4. Gaya aerodinamika dan propeller
    const discArea = (Math.PI / 4) * aircraft.propeller.diameter ** 2;
    const slipstream = Math.max(s.engine.thrust / discArea, 0);
    const aero = computeAerodynamics(aircraft, {
      u: relative.x, v: relative.y, w: relative.z, density: air.density,
      p: s.rates.x + gust.rollRate, q: s.rates.y, r: s.rates.z, alphaDot: s.alphaDot,
    }, surfaces, { wingHeight: agl + aircraft.wing.heightAboveCg, slipstream, cgShift: this.cgShift, handling: assists.propEffects });
    s.stalled = aero.stalled;
    const force = add(aero.force, vec(s.engine.thrust, 0, 0));
    const moment = add(aero.moment, this.#propellerMoment(slipstream, alpha));

    // 5. Integrasi, dengan sub-langkah untuk suspensi yang kaku
    this.#integrate(force, moment, ground, surfaces, dt);

    // 6. Sistem dan instrumen
    stepElectrical(s.electrical, switches, { rpm: s.engine.rpm, isCranking, isFlapMoving: surfaces.isFlapMoving, alternatorFailed: failures.alternator }, dt);
    stepInstruments(s.instruments, {
      air, qbar, euler, rates: s.rates, acceleration: s.acceleration, rpm: s.engine.rpm, stallMargin: this.#stallMargin(alpha),
    }, {
      hasPower: s.electrical.hasPower, pitotBlocked: failures.pitot && !switches.pitotHeat, staticBlocked: failures.static,
      alternateStatic: switches.alternateStatic, vacuumFailed: failures.vacuum, airspeedCalibration: aircraft.airspeedCalibration,
    }, dt);
    stepRunUp(s.runUp, s.engine, switches.magnetos, s.onGround, dt);
    this.#checkFlaps(dt);
    this.#checkLimits(ground);
    this.derived = this.#derive(ground, airspeed, gust.velocity);
  }

  /** Selisih sudut serang menuju stall (radian). */
  #stallMargin(alpha: number) {
    const { aero, flaps, stall } = this.aircraft;
    const i = this.state.surfaces.flaps / 10, lo = Math.floor(i), hi = Math.min(lo + 1, 3);
    const CLmax = lerp(flaps.CLmax[lo], flaps.CLmax[hi], i - lo), extra = lerp(flaps.dCL[lo], flaps.dCL[hi], i - lo);
    return (CLmax - aero.CL0 - extra) / aero.CLa + stall.roundWidth / 2 - 1.2 * DEG - alpha;
  }

  #moveSurfaces(euler: Euler, dt: number) {
    const { state: s, controls, aircraft, assists } = this;
    const spec = aircraft.surfaces;
    let stick: Stick = applyAssists(s.assist, controls.stick, {
      euler, rates: s.rates, beta: s.beta, groundSpeed: s.velocity.x, airspeedKt: s.instruments.airspeedKt, onGround: s.onGround, assists, stallMargin: this.#stallMargin(s.alpha),
      autopilotPull: s.autopilot.engaged ? s.autopilot.integral : null,
    }, dt);
    if (s.autopilot.engaged) {
      if (!s.electrical.hasAvionics) s.autopilot.engaged = false;
      else if (isOverridden(s.autopilot, controls.stick, dt)) { s.autopilot.engaged = false; this.events.push({ type: 'autopilotOverride' }); }
      else {
        stick = { ...stick, ...stepAutopilot(s.autopilot, s.instruments, s.rates, this.desiredTrackDeg, dt) };
        if (!s.onGround) controls.trim = trimForAutopilot(s.autopilot, controls.trim, spec.trimRange / (s.autopilot.integral >= 0 ? spec.elevatorUp : spec.elevatorDown), dt);
      }
    }
    if (assists.autoTrim) controls.trim = stepAutoTrim(s.autoTrim, { stickPitch: controls.stick.pitch, airspeedKt: s.instruments.airspeedKt, isOff: s.onGround || s.autopilot.engaged, trim: controls.trim }, dt);
    const pull = stick.pitch >= 0 ? -stick.pitch * spec.elevatorUp : -stick.pitch * spec.elevatorDown;
    const elevatorGoal = clamp(pull - (controls.trim + (assists.autoTrim ? s.autoTrim.correction : 0)) * spec.trimRange, -spec.elevatorUp, spec.elevatorDown);
    const move = (key: 'elevator' | 'aileron' | 'rudder', goal: number) => { s.surfaces[key] = slew(s.surfaces[key], goal, spec.slewPerSecond, dt); };
    move('elevator', elevatorGoal);
    move('aileron', stick.roll * spec.aileron);
    move('rudder', -stick.yaw * spec.rudder);

    const flapGoal = aircraft.flaps.detents[controls.flapDetent];
    const canMoveFlaps = s.electrical.hasPower && !this.failures.flaps;
    const isFlapMoving = canMoveFlaps && Math.abs(flapGoal - s.surfaces.flaps) > 0.05;
    if (canMoveFlaps) s.surfaces.flaps = slew(s.surfaces.flaps, flapGoal, aircraft.flaps.degreesPerSecond, dt);
    return { ...s.surfaces, yawInput: stick.yaw, isFlapMoving };
  }

  /** Torsi, P-factor, slipstream spiral, dan presesi giroskopik. */
  #propellerMoment(slipstream: number, alpha: number) {
    const { state: s, aircraft, assists } = this;
    const { propeller, wing, engine } = aircraft;
    const k = assists.propEffects;
    const spin = (engine.rotatingInertia * s.engine.rpm * 2 * Math.PI) / 60;
    // Pusaran udara baling-baling yang mengenai sayap mengimbangi sebagian torsi guling.
    return scale(vec(
      -s.engine.torque * (1 - propeller.swirlRollRelief),
      -s.rates.z * spin,
      s.rates.y * spin - s.engine.thrust * 0.34 * propeller.diameter * alpha - propeller.slipstreamYaw * slipstream * wing.area * wing.span,
    ), k);
  }

  #integrate(force: Vec3, moment: Vec3, ground: GroundSample, surfaces: { yawInput: number }, dt: number) {
    const { state: s, aircraft, controls } = this;
    const mass = this.massKg;
    const ratio = mass / aircraft.mass.inertia.referenceKg;
    const I = scale(aircraft.mass.inertia, ratio);
    const gravity = vec(0, 0, G);
    const h = dt / GEAR_SUBSTEPS;
    const parked = controls.switches.parkingBrake ? 1 : 0;
    const brakes = { left: Math.max(controls.brakeLeft, parked), right: Math.max(controls.brakeRight, parked) };
    const steer = this.#steering(surfaces.yawInput, brakes);
    const wasOnGround = s.onGround;
    let sinkRate = 0, total = vec();

    for (let i = 0; i < GEAR_SUBSTEPS; i++) {
      const agl = -s.position.z - ground.height;
      let gearForce = vec(), gearMoment = vec();
      s.onGround = false; s.contacts = [false, false, false, false];
      if (agl < 4) {
        const gear = computeGear(aircraft, s, ground, { steer, brakeLeft: brakes.left, brakeRight: brakes.right });
        gearForce = gear.force; gearMoment = gear.moment; s.onGround = gear.onGround; s.contacts = gear.contacts;
      }
      const world = bodyToWorld(s.attitude, s.velocity);
      if (i === 0) sinkRate = dot(world, scale(ground.normal, -1));
      const specific = scale(add(force, gearForce), 1 / mass);
      total = add(total, scale(specific, 1 / GEAR_SUBSTEPS));
      const M = add(moment, gearMoment);
      const angular = vec(
        (M.x - (I.z - I.y) * s.rates.y * s.rates.z) / I.x,
        (M.y - (I.x - I.z) * s.rates.z * s.rates.x) / I.y,
        (M.z - (I.y - I.x) * s.rates.x * s.rates.y) / I.z,
      );
      const linear = sub(add(specific, worldToBody(s.attitude, gravity)), cross(s.rates, s.velocity));
      s.rates = add(s.rates, scale(angular, h));
      s.velocity = add(s.velocity, scale(linear, h));
      s.attitude = integrateQuat(s.attitude, s.rates, h);
      const step = scale(bodyToWorld(s.attitude, s.velocity), h);
      s.position = add(s.position, step);
      s.distanceM += Math.hypot(step.x, step.y);
    }
    s.acceleration = total;

    if (s.onGround) {
      if (!wasOnGround && s.airborneTime > 1) {
        s.landed = true;
        this.events.push({ type: 'touchdown', fpm: sinkRate / FPM, speedKt: s.instruments.airspeedKt, bankDeg: eulerFromQuat(s.attitude).roll / DEG, afterAirborne: s.airborneTime });
        s.airborneTime = 0;
      }
      if (sinkRate / FPM > aircraft.limits.crashFpm && !wasOnGround) this.#crash('Menghantam tanah terlalu keras', 'hard');
    } else {
      if (wasOnGround && s.airborneTime === 0) this.events.push({ type: 'liftoff', speedKt: s.instruments.airspeedKt });
      s.airborneTime += dt;
    }
  }

  /** Roda depan mengikuti pedal; rem sepihak menambah sudutnya. */
  #steering(yaw: number, brakes: { left: number; right: number }) {
    const { gear } = this.aircraft;
    const speedKt = length(this.state.velocity) / KT;
    const helped = this.assists.easySteering ? lerp(26 * DEG, gear.steerPedals, clamp(speedKt / 25, 0, 1)) : gear.steerPedals;
    const differential = clamp(brakes.right - brakes.left, -1, 1) * (gear.steerWithBrakes - gear.steerPedals);
    return yaw * helped * clamp(1.3 - speedKt / 90, 0.25, 1) + differential;
  }

  /** Flap macet bila lama dipaksa di atas batas kecepatannya; menaikkannya lagi melepaskan beban. */
  #checkFlaps(dt: number) {
    const { state: s, aircraft, failures } = this, { flaps } = s.surfaces;
    if (!this.assists.damage || failures.flaps) return;
    const isRetracting = aircraft.flaps.detents[this.controls.flapDetent] < flaps;
    const over = s.instruments.airspeedKt / flapLimitKt(aircraft, flaps) - FLAP_STRESS.margin;
    s.flapStress = flaps > 1 && !isRetracting && over > 0 ? s.flapStress + Math.min(over / FLAP_STRESS.excess, FLAP_STRESS.maxRate) * dt : Math.max(s.flapStress - dt, 0);
    if (s.flapStress < FLAP_STRESS.jamSeconds) return;
    failures.flaps = true;
    this.events.push({ type: 'flapJam', degrees: flaps });
  }

  #checkLimits(ground: GroundSample) {
    const { state: s, aircraft } = this;
    const { limits, speeds } = aircraft;
    const g = -s.acceleration.z / G;
    if (!s.onGround) s.peakG = Math.max(s.peakG, g);
    const agl = -s.position.z - ground.height;
    if (agl < 7) {
      const strike = findStrike(aircraft, s, ground);
      if (strike) { this.#crash(`Bagian ${strike} menyentuh tanah`, strike === 'propeller' ? 'nose' : 'wing'); return; }
      if (ground.surface === 'water' && s.onGround) { this.#crash('Pesawat jatuh ke air', 'water'); return; }
    }
    if (!this.assists.damage || s.onGround) return;
    if (g > limits.gPositive * limits.structuralMargin || g < limits.gNegative * limits.structuralMargin) this.#crash(`Struktur sayap gagal pada ${g.toFixed(1)} g`, 'overstress');
    else if (s.instruments.airspeedKt > speeds.vne * 1.12) this.#crash('Struktur gagal karena melewati Vne', 'overspeed');
  }

  #crash(reason: string, cause: CrashCause) {
    if (this.state.crashed) return;
    this.state.crashed = reason;
    this.events.push({ type: 'crash', reason, cause, isStalled: this.state.stalled > 0.3 });
  }

  #derive(ground: GroundSample, airspeed = length(this.state.velocity), wind = vec()): Derived {
    const { state: s } = this;
    const euler = eulerFromQuat(s.attitude);
    const world = bodyToWorld(s.attitude, s.velocity);
    return {
      euler, wind, trueAirspeedKt: airspeed / KT, groundSpeedKt: Math.hypot(world.x, world.y) / KT,
      trackDeg: Math.hypot(world.x, world.y) > 2 ? Math.atan2(world.y, world.x) / DEG : euler.yaw / DEG,
      climbFpm: -world.z / FPM, altitudeFt: -s.position.z / FT, heightFt: (-s.position.z - ground.height) / FT,
      massLb: this.massKg / LB, stallMargin: this.#stallMargin(s.alpha),
    };
  }

  /** Ambil dan kosongkan daftar kejadian. */
  takeEvents() {
    const events = this.events;
    this.events = [];
    return events;
  }

  /** Salinan data polos untuk disimpan dan dipulihkan. */
  serialize(): SimSnapshot {
    return structuredClone({ state: this.state, controls: this.controls, failures: this.failures, payloadKg: this.payloadKg });
  }

  restore(snapshot: SimSnapshot) {
    Object.assign(this, structuredClone(snapshot));
    this.derived = this.#derive(this.terrain.sample(this.state.position.x, this.state.position.y));
  }
}
