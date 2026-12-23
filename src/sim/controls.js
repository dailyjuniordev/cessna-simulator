/** Keadaan kemudi dan saklar kokpit, sebagai satu objek data biasa. */

/** @param {{running:boolean}} options */
export const createControls = ({ running }) => ({
  /** Sumbu kemudi −1…1. Pitch positif = tarik, roll dan yaw positif = kanan. */
  stick: { pitch: 0, roll: 0, yaw: 0 },
  throttle: 0,
  mixture: running ? 1 : 0,
  trim: 0.0,
  flapDetent: 0,
  brakeLeft: 0,
  brakeRight: 0,
  switches: {
    master: running, alternator: running, avionics: running, magnetos: running ? 3 : 0, starter: false,
    fuelSelector: /** @type {'left'|'right'|'both'|'off'} */ ('both'), fuelPump: false, pitotHeat: false, alternateStatic: false,
    parkingBrake: true, navLights: running, landingLight: running,
  },
});
/** @typedef {ReturnType<typeof createControls>} Controls */
