/** Penerbangan yang bisa dipilih. Semuanya berupa data: menambah misi berarti menambah satu objek di lessons.ts atau tours.ts. */
import { LESSONS } from './lessons.ts';
import type { Scenario, StartPlace } from './scenarioTypes.ts';
import { TOURS } from './tours.ts';

export type { Scenario, ScenarioStart, ScenarioStep, StartPlace, StepContext } from './scenarioTypes.ts';

const FREE_FLIGHT: Scenario = {
  id: 'bebas', name: 'Terbang bebas', summary: 'Pilih bandara, jam, cuaca, muatan, dan cara mulai sendiri.', minutes: null,
  start: { place: 'runway', airport: 'WIHH', runway: '24' }, hour: 9, weather: 'cerah', fuel: 40, passengers: 0, steps: [],
};

export const SCENARIOS: Scenario[] = [...LESSONS, ...TOURS, FREE_FLIGHT];

export const START_PLACES: Record<StartPlace, string> = { runway: 'Di ujung landasan', cold: 'Di landasan, mesin mati', apron: 'Di apron, mesin mati', final: '5 NM sebelum mendarat', air: 'Di udara, 3.000 kaki' };
