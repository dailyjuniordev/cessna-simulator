/** Warna tema kertas untuk gambar di luar CSS (corak pesawat dan peta); sama dengan token di styles/base.css. */
export const THEME = {
  paper: '#fdfcf8', grid: '#e3ecf2', line: '#c9d5e0', ink: '#1f2a44', soft: '#5d6880',
  marker: '#ffd43b', sky: '#8ed1fc', leaf: '#9be39b', pink: '#ff9ec7', signal: '#ff5a3c',
} as const;

/** Siluet pesawat 24×24, hidung ke atas: logo, ikon menu, stiker di badan, dan penanda di peta. */
export const PLANE_PATH = 'M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z';
