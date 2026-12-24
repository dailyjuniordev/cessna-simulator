/** Tiga tingkat realisme. `propEffects` adalah pengali torsi, P-factor, slipstream, dan giroskop. */
export const REALISM = {
  santai: { label: 'Santai', note: 'Paling mudah, cocok untuk pemula. Lepas kemudi dan pesawat tetap stabil', attitudeHold: true, autoTrim: false, autoRudder: 1, autoMixture: true, autoPrime: true, propEffects: 0.25, damage: false, easySteering: true },
  standar: { label: 'Standar', note: 'Kemudi langsung seperti pesawat sungguhan, rudder dibantu otomatis', attitudeHold: false, autoTrim: true, autoRudder: 0.6, autoMixture: true, autoPrime: true, propEffects: 0.3, damage: true, easySteering: true },
  realistis: { label: 'Realistis', note: 'Semua manual: rudder, campuran bahan bakar, priming mesin dingin, dan efek baling-baling penuh', attitudeHold: false, autoTrim: false, autoRudder: 0, autoMixture: false, autoPrime: false, propEffects: 1, damage: true, easySteering: false },
};

export type Assists = (typeof REALISM)[keyof typeof REALISM];
export type RealismLevel = keyof typeof REALISM;
