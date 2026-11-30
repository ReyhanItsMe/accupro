/**
 * Elemen UI dasar (tanpa logika bisnis) — input nominal.
 * Format tampilan Rp otomatis ("Rp 1.500.000"), kirim angka murni (number) ke state.
 *
 * TODO: jaga posisi kursor saat menyisipkan angka di tengah string.
 */
const fixedRupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })

export default function CurrencyInput({
  value,
  onChange,
  placeholder = 'Rp 0',
  className = '',
  ...props
}) {
  const display = Number(value) > 0 ? fixedRupiah.format(value) : ''

  function handleChange(event) {
    const digits = event.target.value.replace(/[^\d]/g, '')
    onChange?.(digits ? Number(digits) : 0)
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={display}
      onChange={handleChange}
      placeholder={placeholder}
      className={[
        'h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-right text-base tabular-nums sm:text-sm text-slate-900',
        'placeholder:text-left placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none',
        className,
      ].join(' ')}
      {...props}
    />
  )
}
