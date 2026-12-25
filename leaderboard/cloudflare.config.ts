import { bindings, defineConfig, triggers } from 'cf/config';
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' };

/** ID dari `cf d1 create`. Bukan rahasia: basis data hanya bisa diubah lewat akun pemiliknya. */
const DATABASE_ID = '7b5e097c-2145-4106-b8c7-2fadcc2e1312';
/** ID tetap untuk basis data di komputer lokal; dipakai juga oleh skrip `dev`. */
const LOCAL_DATABASE_ID = '00000000-0000-4000-8000-000000000001';

export default defineConfig(({ mode }) => ({
  worker: {
    name: 'mengudara-leaderboard',
    compatibilityDate: '2026-12-17',
    entrypoint,
    workersDev: true,
    previewUrls: false,
    observability: {
      enabled: true,
      logs: { enabled: true, invocationLogs: false },
      traces: { enabled: true, headSamplingRate: 0.05 },
    },
    env: {
      DB: bindings.d1({ name: 'mengudara-leaderboard', id: mode === 'development' ? LOCAL_DATABASE_ID : DATABASE_ID || undefined }),
      READS: bindings.rateLimit({ namespace: '2601', simple: { limit: 60, period: 60 } }),
      WRITES: bindings.rateLimit({ namespace: '2602', simple: { limit: 6, period: 60 } }),
    },
    triggers: [triggers.scheduled({ schedule: '15 18 * * *' })],
  },
}));
