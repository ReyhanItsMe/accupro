import { FAMILY_LABELS } from '../../utils/units.js'

/**
 * Pilihan satuan untuk atom Select, dikelompokkan per keluarga (Berat, Volume, Hitungan).
 * Mengembalikan elemen option/optgroup langsung agar Select bisa membacanya.
 */
export function unitOptionGroups(units) {
  return Object.keys(FAMILY_LABELS).map(family => {
    const items = units.filter(unit => unit.family === family)
    if (!items.length) return null
    return <optgroup key={family} label={FAMILY_LABELS[family]}>
      {items.map(unit => <option key={unit.code} value={unit.code}>{unit.short === unit.name ? unit.name : `${unit.name} (${unit.short})`}</option>)}
    </optgroup>
  })
}
