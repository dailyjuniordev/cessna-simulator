/**
 * Data pesawat "Walet 180", berbasis buku manual (POH) pesawat latih 180 hp dan turunan stabilitas Roskam.
 * Semua angka pesawat ada di sini; kode simulasi tidak menyimpan angka khusus pesawat.
 */
import { DEG, FT, INCH, LB, SLUG_FT2 } from '../core/units.ts';

export const WALET_180 = {
  id: 'walet-180',
  name: 'Walet 180',

  mass: {
    emptyKg: 1663 * LB,
    maxTakeoffKg: 2550 * LB,
    /** Inersia pada bobot acuan; diskalakan menurut bobot aktual. */
    inertia: { x: 948 * SLUG_FT2, y: 1346 * SLUG_FT2, z: 1967 * SLUG_FT2, referenceKg: 2300 * LB },
    /** Titik berat dalam inci di belakang firewall. */
    emptyArm: 39.5,
    fuelArm: 48,
    frontSeatArm: 37,
    rearSeatArm: 73,
    referenceArm: 40.6,
  },

  wing: {
    area: 174 * FT * FT,
    span: 35.8 * FT,
    chord: 4.9 * FT,
    /** Tinggi sayap di atas titik berat (m), untuk ground effect. */
    heightAboveCg: 0.95,
    strips: 8,
    /** Akar sayap stall lebih dulu daripada ujungnya. */
    washout: 2.5 * DEG,
  },

  aero: {
    CL0: 0.31, CLa: 4.6, CLq: 3.9, CLde: 0.43,
    CD0: 0.031, K: 0.054, CDbeta: 0.17,
    Cm0: -0.015, Cma: -0.89, Cmq: -12.4, Cmadot: -5.2, Cmde: -1.28,
    CYb: -0.31, CYp: -0.037, CYr: 0.21, CYdr: 0.187,
    Clb: -0.089, Clp: -0.47, Clr: 0.096, Clda: 0.178, Cldr: 0.0147,
    /**
     * Cnb, Cnp, dan Cnda dari uji terbang NASA TM-80163, Tabel X pada CL 0,6. Cnp dan Cnda hanya sah sebagai pasangan.
     * Cnda dikalikan dua dan dibalik tandanya: NASA memakai selisih aileron kiri dan kanan, di sini satu sisi dan positif ke kanan.
     */
    Cnb: 0.042, Cnp: -0.078, Cnr: -0.099, Cnda: 0.008, Cndr: -0.0657,
    /** Penyetelan pabrik agar pesawat lurus saat jelajah. */
    ClRig: 0.0006, CnRig: 0.0006,
  },

  stall: {
    /** Lebar lengkungan kurva CL sebelum puncak, dan lebar jatuhnya setelah puncak. */
    roundWidth: 5 * DEG,
    breakWidth: 11 * DEG,
    CLmin: -1.0,
    /** Bagian elevator yang tetap efektif saat sayap stall penuh. */
    elevatorRetained: 0.6,
  },

  flaps: {
    detents: [0, 10, 20, 30],
    degreesPerSecond: 4,
    dCL: [0, 0.2, 0.34, 0.42],
    dCD: [0, 0.008, 0.026, 0.048],
    dCm: [0, 0.012, 0.022, 0.028],
    CLmax: [1.505, 1.6, 1.69, 1.776],
  },

  surfaces: {
    elevatorUp: 28 * DEG, elevatorDown: 23 * DEG,
    aileron: 17.5 * DEG, rudder: 16 * DEG,
    trimRange: 6.5 * DEG,
    slewPerSecond: 5,
  },

  engine: {
    maxHp: 180, maxRpm: 2700, idleMap: 0.165,
    /** Torsi terindikasi maksimum dan gesekan mesin (N·m). */
    peakTorque: 558, frictionBase: 26, frictionPerRpm: 0.017,
    rotatingInertia: 1.7,
    fuelLbPerHpHour: 0.43,
    /** Pengali torsi saat hanya satu magneto menyala; selisih kecil seperti mesin sungguhan. */
    singleMagneto: { right: 0.915, left: 0.905 },
  },

  propeller: {
    diameter: 76 * INCH,
    /** Koefisien gaya dorong dan daya terhadap advance ratio J. */
    CT: [[0, 0.1015], [0.2, 0.0965], [0.35, 0.0885], [0.489, 0.0775], [0.62, 0.0618], [0.745, 0.0439], [0.85, 0.0225], [0.95, -0.002], [1.2, -0.05], [1.5, -0.11], [2, -0.2]],
    CP: [[0, 0.061], [0.2, 0.061], [0.35, 0.06], [0.489, 0.0575], [0.62, 0.0525], [0.745, 0.0447], [0.85, 0.033], [0.95, 0.017], [1.05, 0], [1.2, -0.036], [1.5, -0.078], [2, -0.125]],
    /** Seberapa kuat aliran propeller membantu ekor dan membelokkan hidung. */
    slipstreamElevator: 0.1, slipstreamRudder: 0.6, slipstreamYaw: 0.0012, swirlRollRelief: 0.6,
  },

  fuel: { usableGallonsPerTank: 26.5, lowWarningGallons: 5 },

  gear: {
    /** Posisi roda dari titik berat (m) saat suspensi terentang penuh. */
    wheels: [
      { name: 'nose', x: 1.26, y: 0, z: 1.3, stiffness: 42000, damping: 3600, maxCompression: 0.22, steer: true, brake: null },
      { name: 'left', x: -0.4, y: -1.27, z: 1.32, stiffness: 47000, damping: 4600, maxCompression: 0.3, steer: false, brake: 'left' },
      { name: 'right', x: -0.4, y: 1.27, z: 1.32, stiffness: 47000, damping: 4600, maxCompression: 0.3, steer: false, brake: 'right' },
      { name: 'tail', x: -5, y: 0, z: 0.3, stiffness: 26000, damping: 5000, maxCompression: 0.25, steer: false, brake: null },
    ],
    steerPedals: 10 * DEG, steerWithBrakes: 30 * DEG,
    /** Titik badan pesawat yang tidak boleh menyentuh tanah. */
    strikePoints: [
      { name: 'ujung sayap kiri', x: 0.2, y: -5.4, z: -0.95 },
      { name: 'ujung sayap kanan', x: 0.2, y: 5.4, z: -0.95 },
      { name: 'propeller', x: 2.1, y: 0, z: 0.95 },
      { name: 'atap', x: 0, y: 0, z: -1.15 },
    ],
  },

  /** Batas dan kecepatan kerja, KIAS. */
  speeds: { vs0: 40, vs1: 48, vr: 55, vx: 62, vglide: 68, vy: 74, va: 105, vfe: 85, vfe10: 110, vno: 129, vne: 163 },
  /** `crosswindKt`: angin samping terbesar yang sudah diuji pabrik. */
  limits: { gPositive: 3.8, gNegative: -1.52, structuralMargin: 1.5, hardLandingFpm: 600, crashFpm: 1000, crosswindKt: 15 },
  /** Koreksi posisi pitot: [KCAS, KIAS]. */
  airspeedCalibration: [[0, 0], [30, 15], [48, 40], [53, 48], [88, 90], [102, 105], [126, 129], [160, 163], [220, 224]],
};

export type AircraftConfig = typeof WALET_180;

/** Kecepatan terbesar (KIAS) untuk flap pada sudut tertentu (derajat). */
export const flapLimitKt = ({ speeds }: AircraftConfig, degrees: number) => (degrees > 10.5 ? speeds.vfe : speeds.vfe10);
