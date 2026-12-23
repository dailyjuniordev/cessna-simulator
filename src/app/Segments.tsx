/** Kelompok tombol pilihan tunggal. */
export function Segments<T extends string | number>({ options, value, onPick }: { options: ReadonlyArray<readonly [T, string]>; value: T; onPick: (value: T) => void }) {
  return (
    <div className="segments">
      {options.map(([id, label]) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => onPick(id)}>{label}</button>
      ))}
    </div>
  );
}

/** Ubah tabel seperti REALISM menjadi pilihan [id, label]. */
export const labelled = <T extends string>(table: Record<T, { label: string }>) => (Object.entries(table) as [T, { label: string }][]).map(([id, { label }]) => [id, label] as const);
