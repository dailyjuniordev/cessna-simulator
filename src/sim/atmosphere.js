/** Atmosfer standar internasional (ISA) dengan geseran suhu dan QNH setempat. */
const T0 = 288.15, P0 = 101325, LAPSE = 0.0065, R = 287.05, EXP = 5.2559;
export const RHO0 = P0 / (R * T0);

/**
 * @param {number} altitude ketinggian di atas permukaan laut (m)
 * @param {{qnhHpa:number, tempOffsetC:number}} weather
 */
export function airAt(altitude, weather) {
  const standard = T0 - LAPSE * altitude;
  const pressure = weather.qnhHpa * 100 * Math.pow(standard / T0, EXP);
  const temperature = standard + weather.tempOffsetC;
  const density = pressure / (R * temperature);
  return { pressure, temperature, density, sigma: density / RHO0 };
}

/** Ketinggian yang ditunjukkan altimeter untuk tekanan statis dan setelan QNH tertentu (m). */
export const indicatedAltitude = (pressure, settingHpa) =>
  (T0 / LAPSE) * (1 - Math.pow(pressure / (settingHpa * 100), 1 / EXP));
