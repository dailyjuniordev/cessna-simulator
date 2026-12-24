/** Memilih checklist yang sedang berlaku. Hanya maju sepanjang penerbangan, kecuali pemain memilih sendiri. */
import { CHECKLISTS } from '../config/checklists.ts';
import type { Checklist } from '../config/checklists.ts';
import type { Simulation } from '../sim/Simulation.ts';

export interface ChecklistView { name: string; index: number; count: number; items: Array<{ label: string; want: string; ok: boolean }> }

const isComplete = (list: Checklist, sim: Simulation) => list.items.every((item) => item.ok(sim));

export class ChecklistTracker {
  /** Checklist pilihan otomatis. */
  auto = 0;
  /** Pilihan pemain; berlaku sampai pilihan otomatis berpindah. */
  chosen: number | null = null;
  lists: Checklist[];

  constructor(lists = CHECKLISTS) { this.lists = lists; }

  get index() { return this.chosen ?? this.auto; }

  /** Mulai dari checklist bernama `first`, atau dari awal. */
  reset(first?: string) { this.auto = Math.max(this.lists.findIndex((list) => list.name === first), 0); this.chosen = null; }

  /**
   * Maju ke checklist berikutnya bila yang sekarang sudah beres dan berikutnya sudah berlaku,
   * atau lompat ke checklist berlaku terdekat bila fase yang sekarang sudah lewat.
   */
  update(sim: Simulation) {
    const before = this.auto, current = this.lists[before], next = this.lists[before + 1];
    if (next && next.phase(sim) && isComplete(current, sim)) this.auto++;
    else if (!current.phase(sim)) {
      const later = this.lists.findIndex((list, i) => i > before && list.phase(sim));
      if (later >= 0) this.auto = later;
    }
    if (this.auto !== before) this.chosen = null;
  }

  /** Pindah manual satu checklist ke depan atau ke belakang. */
  step(delta: number) {
    const index = Math.min(Math.max(this.index + delta, 0), this.lists.length - 1);
    this.chosen = index === this.auto ? null : index;
  }

  view(sim: Simulation): ChecklistView {
    const list = this.lists[this.index];
    return { name: list.name, index: this.index, count: this.lists.length, items: list.items.map((item) => ({ label: item.label, want: item.want, ok: item.ok(sim) })) };
  }
}
