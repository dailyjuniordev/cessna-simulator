/** Kelompok tombol pilihan tunggal. */
export function Segments<T extends string>({ options, value, onPick }: { options: Record<T, { label: string }>; value: T; onPick: (value: T) => void }) {
  return (
    <div className="segments">
      {(Object.entries(options) as [T, { label: string }][]).map(([id, { label }]) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => onPick(id)}>{label}</button>
      ))}
    </div>
  );
}
