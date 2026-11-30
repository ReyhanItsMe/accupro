/** Elemen UI dasar (tanpa logika bisnis) — placeholder shimmer saat data sedang dimuat. */
export default function Skeleton({ className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-shimmer rounded-md bg-linear-to-r from-slate-200 via-slate-100 to-slate-200 bg-[length:200%_100%] ${className}`}
    />
  )
}
