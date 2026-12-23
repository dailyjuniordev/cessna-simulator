/**
 * Simulasi satu pesawat. Tidak tahu apa pun tentang layar, sehingga bisa diuji di Node
 * atau dipindah ke Web Worker tanpa perubahan.
 */
import { add, approach, bodyToWorld, clamp, cross, dot, eulerFromQuat, integrateQuat, length, lerp, quatFromEuler, scale, slew, sub, vec, worldToBody } from '../core/math.js';
import { DEG, FPM, FT, G, KT, LB } from '../core/units.js';
import { computeAerodynamics } from './aerodynamics.js';
import { airAt } from './atmosphere.js';
import { createAutopilotState, stepAutopilot } from './autopilot.js';
import { createControls } from './controls.js';
import { createElectricalState, stepElectrical } from './electrical.js';
import { drawFuel } from './fuel.js';
import { createInstrumentState, stepInstruments } from './instruments.js';
import { computeGear, findStrike } from './landingGear.js';
import { applyAssists, createAssistState } from './pilotAssist.js';
import { createEngineState, fuelBurned, gallonsToKg, stepPowerplant } from './powerplant.js';

const GEAR_SUBSTEPS = 4;

/** Keadaan awal pesawat, seluruhnya data polos supaya mudah disimpan. */
function createState(aircraft, start, altitude, isAirborne, running) {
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
    alpha: 0, beta: 0, stalled: 0, alphaDot: 0,
    onGround: !isAirborne, contacts: [!isAirborne, !isAirborne, !isAirborne, false],
    airborneTime: isAirborne ? 10 : 0,
    crashed: /** @type {string|null} */ (null), peakG: 1, distanceM: 0,
  };
}

/**
 * @typedef {object} StartState
 * @property {{x:number,y:number}} position  utara, timur (m)
 * @property {number} headingDeg
 * @property {number} [altitudeM]   ketinggian MSL; tanpa ini pesawat mulai di darat
 * @property {number} [speedKt]
 * @property {number} [trim]       setelan trim awal −1…1
 * @property {boolean} [engineRunning]
 * @property {number} [fuelGallons]
 * @property {{front:number, rear:number}} [payloadKg]
 */
export class Simulation {
  /**
   * @param {object} options
   * @param {import('../config/aircraft.js').AircraftConfig} options.aircraft
   * @param {{sample:(x:number,y:number)=>{height:number,normal:any,surface:string}}} options.terrain
   * @param {import('./WindField.js').WindField} options.wind
   * @param {object} options.assists  salah satu isi REALISM
   * @param {StartState} options.start
   */
  constructor({ aircraft, terrain, wind, assists, start }) {
    this.aircraft = aircraft;
    this.terrain = terrain;
    this.wind = wind;
    this.assists = assists;
    /** @type {Array<{type:string, [key:string]:any}>} kejadian sejak terakhir diambil */
    this.events = [];
    this.failures = { engine: false, alternator: false, vacuum: false, pitot: false, static: false, flaps: false };
    /** Arah menuju titik navigasi untuk mode NAV autopilot. @type {number|null} */
    this.desiredTrackDeg = null;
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
  step(dt) {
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
    this.#checkLimits(ground);
    this.derived = this.#derive(ground, airspeed, gust.velocity);
  }

  /** Selisih sudut serang menuju stall (radian). */
  #stallMargin(alpha) {
    const { aero, flaps, stall } = this.aircraft;
    const i = this.state.surfaces.flaps / 10, lo = Math.floor(i), hi = Math.min(lo + 1, 3);
    const CLmax = lerp(flaps.CLmax[lo], flaps.CLmax[hi], i - lo), extra = lerp(flaps.dCL[lo], flaps.dCL[hi], i - lo);
    return (CLmax - aero.CL0 - extra) / aero.CLa + stall.roundWidth / 2 - 1.2 * DEG - alpha;
  }

  #moveSurfaces(euler, dt) {
    const { state: s, controls, aircraft, assists } = this;
    const spec = aircraft.surfaces;
    let stick = applyAssists(s.assist, controls.stick, {
      euler, rates: s.rates, beta: s.beta, groundSpeed: s.velocity.x, airspeedKt: s.instruments.airspeedKt, onGround: s.onGround, assists, stallMargin: this.#stallMargin(s.alpha),
    }, dt);
    if (s.autopilot.engaged) {
      if (!s.electrical.hasAvionics) s.autopilot.engaged = false;
      else stick = { ...stick, ...stepAutopilot(s.autopilot, s.instruments, s.rates, this.desiredTrackDeg, dt) };
    }
    const pull = stick.pitch >= 0 ? -stick.pitch * spec.elevatorUp : -stick.pitch * spec.elevatorDown;
    const elevatorGoal = clamp(pull - controls.trim * spec.trimRange, -spec.elevatorUp, spec.elevatorDown);
    const move = (key, goal) => { s.surfaces[key] = slew(s.surfaces[key], goal, spec.slewPerSecond, dt); };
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
  #propellerMoment(slipstream, alpha) {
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

  #integrate(force, moment, ground, surfaces, dt) {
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
        this.events.push({ type: 'touchdown', fpm: sinkRate / FPM, speedKt: s.instruments.airspeedKt, bankDeg: eulerFromQuat(s.attitude).roll / DEG, afterAirborne: s.airborneTime });
        s.airborneTime = 0;
      }
      if (sinkRate / FPM > aircraft.limits.crashFpm && !wasOnGround) this.#crash('Menghantam tanah terlalu keras');
    } else {
      if (wasOnGround && s.airborneTime === 0) this.events.push({ type: 'liftoff', speedKt: s.instruments.airspeedKt });
      s.airborneTime += dt;
    }
  }

  /** Roda depan mengikuti pedal; rem sepihak menambah sudutnya. */
  #steering(yaw, brakes) {
    const { gear } = this.aircraft;
    const speedKt = length(this.state.velocity) / KT;
    const helped = this.assists.easySteering ? lerp(26 * DEG, gear.steerPedals, clamp(speedKt / 25, 0, 1)) : gear.steerPedals;
    const differential = clamp(brakes.right - brakes.left, -1, 1) * (gear.steerWithBrakes - gear.steerPedals);
    return yaw * helped * clamp(1.3 - speedKt / 90, 0.25, 1) + differential;
  }

  #checkLimits(ground) {
    const { state: s, aircraft } = this;
    const { limits, speeds } = aircraft;
    const g = -s.acceleration.z / G;
    if (!s.onGround) s.peakG = Math.max(s.peakG, g);
    const agl = -s.position.z - ground.height;
    if (agl < 7) {
      const strike = findStrike(aircraft, s, ground);
      if (strike) { this.#crash(`Bagian ${strike} menyentuh tanah`); return; }
      if (ground.surface === 'water' && s.onGround) { this.#crash('Pesawat jatuh ke air'); return; }
    }
    if (!this.assists.damage || s.onGround) return;
    if (g > limits.gPositive * limits.structuralMargin || g < limits.gNegative * limits.structuralMargin) this.#crash(`Struktur sayap gagal pada ${g.toFixed(1)} g`);
    else if (s.instruments.airspeedKt > speeds.vne * 1.12) this.#crash('Struktur gagal karena melewati Vne');
  }

  #crash(reason) {
    if (this.state.crashed) return;
    this.state.crashed = reason;
    this.events.push({ type: 'crash', reason });
  }

  /** Nilai turunan yang dibaca tampilan, suara, dan penilaian. */
  #derive(ground, airspeed = length(this.state.velocity), wind = vec()) {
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
  serialize() {
    return structuredClone({ state: this.state, controls: this.controls, failures: this.failures, payloadKg: this.payloadKg });
  }

  restore(snapshot) {
    Object.assign(this, structuredClone(snapshot));
    this.derived = this.#derive(this.terrain.sample(this.state.position.x, this.state.position.y));
  }
}
