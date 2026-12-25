/** Statistik anonim: hitungan kejadian di game, tanpa cookie, nama, atau pengenal pemain. */
import { STATS_CODE, STATS_HOST } from '../config/stats.ts';
import { load, save } from './storage.ts';

const SETTING = 'stats';

/** Keadaan yang menentukan apakah statistik boleh dikirim. */
export interface StatsContext { code: string; host: string; isEnabled: boolean; isPrivacySignalOn: boolean }

export const canSend = ({ code, host, isEnabled, isPrivacySignalOn }: StatsContext) => Boolean(code) && host === STATS_HOST && isEnabled && !isPrivacySignalOn;

/** @param referrer alamat halaman asal; hanya nama situsnya yang dikirim */
export function countUrl(code: string, event: string, referrer = '') {
  const url = new URL(`https://${code}.goatcounter.com/count`);
  url.searchParams.set('p', event);
  url.searchParams.set('e', 'true');
  if (URL.canParse(referrer)) url.searchParams.set('r', new URL(referrer).origin);
  return url.href;
}

/** Pemain meminta tidak dilacak lewat pengaturan browser. */
const isPrivacySignalOn = () => navigator.doNotTrack === '1' || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

export const isStatsAvailable = Boolean(STATS_CODE);
export const isStatsEnabled = () => load(SETTING, true);
export const setStatsEnabled = (isEnabled: boolean) => save(SETTING, isEnabled);

/** Catat satu kejadian. Gagal dengan tenang bila luring atau diblokir. */
export function track(event: string, referrer?: string) {
  if (typeof location === 'undefined' || !canSend({ code: STATS_CODE, host: location.hostname, isEnabled: isStatsEnabled(), isPrivacySignalOn: isPrivacySignalOn() })) return;
  void fetch(countUrl(STATS_CODE, event, referrer), { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true }).catch(() => {});
}
