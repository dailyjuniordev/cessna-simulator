/** Autopilot dua sumbu. Tidak mengatur gas: laju naik yang terlalu besar tetap bisa membuat stall. */
import { clamp, wrap180 } from '../core/math.js';
import { DEG } from '../core/units.js';

export const createAutopilotState = () => ({
  engaged: false, lateral: 'HDG', vertical: 'ALT', headingBug: 0, targetAltitudeFt: 2000, targetFpm: 500, elevator: 0, integral: 0,
});

/** Nyalakan autopilot pada keadaan terbang saat ini. */
export function engageAutopilot(ap, inst, elevator) {
  ap.engaged = true;
  ap.integral = elevator;
}

/**
 * @param {ReturnType<typeof createAutopilotState>} ap
 * @param {object} inst keadaan instrumen
 * @param {{x:number,y:number}} rates laju roll dan pitch (rad/s)
 * @param {number|null} desiredTrackDeg arah menuju titik navigasi, sudah dikoreksi angin
 * @returns {{roll:number, pitch:number}} perintah kemudi −1…1
 */
export function stepAutopilot(ap, inst, rates, desiredTrackDeg, dt) {
  const headingGoal = ap.lateral === 'NAV' && desiredTrackDeg !== null ? desiredTrackDeg : ap.headingBug;
  const bankGoal = ap.lateral === 'ROL' ? 0 : clamp(wrap180(headingGoal - inst.headingDeg) * 1.2, -22, 22);
  const roll = clamp((bankGoal - inst.rollDeg) * 0.028 - (rates.x / DEG) * 0.022, -0.6, 0.6);

  const altitudeError = ap.targetAltitudeFt - inst.altitudeFt;
  let climbGoal = clamp(altitudeError * 5, -600, 600);
  if (ap.vertical === 'VS') {
    climbGoal = ap.targetFpm;
    if (Math.abs(altitudeError) < 150 && Math.sign(altitudeError) === Math.sign(ap.targetFpm)) ap.vertical = 'ALT';
  }
  const pitchGoal = clamp((climbGoal - inst.verticalSpeedFpm) * 0.006, -7, 7);
  const error = pitchGoal - (rates.y / DEG) * 1.6;
  ap.integral = clamp(ap.integral + error * 0.016 * dt, -0.8, 0.8);
  return { roll, pitch: clamp(ap.integral + error * 0.02, -0.8, 0.8) };
}
