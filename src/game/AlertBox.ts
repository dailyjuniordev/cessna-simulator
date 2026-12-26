/** Pesan singkat di tengah atas layar, yang hilang sendiri. */
export class AlertBox {
  /** `id` berganti untuk tiap pesan, supaya pesan yang sama tetap tampil ulang. */
  current: { text: string; id: number } | null = null;
  private until = 0;

  show(text: string, seconds: number) {
    this.current = { text, id: (this.current?.id ?? 0) + 1 };
    this.until = performance.now() + seconds * 1000;
  }

  clear() { this.current = null; }

  /** Hapus pesan yang waktunya habis. Mengembalikan true bila ada yang dihapus. */
  expire() {
    if (!this.current || performance.now() <= this.until) return false;
    this.clear();
    return true;
  }
}
