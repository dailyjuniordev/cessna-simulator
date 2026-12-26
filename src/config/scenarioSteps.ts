/** Syarat dan langkah yang dipakai lebih dari satu misi. */
import { wrap180 } from '../core/math.ts';
import type { InstrumentState } from '../sim/instruments.ts';
import type { ScenarioStep, StepContext } from './scenarioTypes.ts';

export const airborne = ({ sim, derived }: StepContext) => !sim.state.onGround && derived.heightFt > 60;
export const heading = (inst: InstrumentState, goal: number, tolerance: number) => Math.abs(wrap180(inst.headingDeg - goal)) < tolerance;

/** Tempat dianggap dilewati dalam jarak ini (NM). */
const SIGHT_RADIUS = 1;
export const visit = (sight: string, text: string, action = 'roll'): ScenarioStep => ({ text, sight, action, done: ({ sightNm }) => sightNm < SIGHT_RADIUS });

export const BRAKE_TO_STOP: ScenarioStep = { text: 'Rem sampai berhenti', action: 'brakes', done: ({ derived }) => derived.groundSpeedKt < 2 };
