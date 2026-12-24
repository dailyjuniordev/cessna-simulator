/** Akar antarmuka React. Pemandangan 3D, panel instrumen, dan peta tetap digambar Game di kanvas. */
import { Dialog } from './Dialog.tsx';
import { Flight } from './Flight.tsx';
import { Menu } from './Menu.tsx';
import { ReplayBar } from './Replay.tsx';
import { RotatePrompt } from './RotatePrompt.tsx';

export function App() {
  return <><Menu /><Flight /><ReplayBar /><Dialog /><RotatePrompt /></>;
}
