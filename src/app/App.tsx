/** Akar antarmuka React. Kontrol sentuh menyusul pindah ke sini. */
import { Dialog } from './Dialog.tsx';
import { Hud } from './Hud.tsx';
import { Menu } from './Menu.tsx';

export function App() {
  return <><Menu /><Hud /><Dialog /></>;
}
