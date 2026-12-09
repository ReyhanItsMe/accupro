/**
 * Aksi cepat Dashboard (maks. 20 tile):
 *  - Ringkas : grid 2 baris yang bisa digeser horizontal - sampai MAX_VISIBLE_MAIN ikon utama,
 *              lalu 2 ikon opsi FIXED di kanan: "Semua" & "Atur" (tidak ikut diatur ulang).
 *  - Semua   : semua aksi ditampilkan (grid 4 kolom, tanpa geser).
 *  - Atur    : mode urut ulang - seret (drag) untuk memindahkan ikon utama; urutan disimpan di localStorage.
 */
import { useState } from 'react'
import { Link } from 'react-router'
import { Reorder, motion } from 'motion/react'
import { FiGrid, FiMinimize2, FiMove, FiCheck, FiMenu } from 'react-icons/fi'
import {
  QUICK_ACTIONS,
  MAX_VISIBLE_MAIN,
  QUICK_ACTIONS_STORAGE_KEY as STORAGE_KEY,
} from '../../config/quickActions.js'
import Button from '../atoms/Button.jsx'

const byId = new Map(QUICK_ACTIONS.map((action) => [action.id, action]))
const DEFAULT_ORDER = QUICK_ACTIONS.map((action) => action.id)

function loadOrder() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (Array.isArray(raw)) {
      const valid = raw.filter((id) => byId.has(id))
      const missing = DEFAULT_ORDER.filter((id) => !valid.includes(id))
      return [...valid, ...missing]
    }
  } catch {
    // localStorage tidak tersedia / rusak → pakai urutan default
  }
  return DEFAULT_ORDER
}

function saveOrder(order) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(order))
  } catch {
    // abaikan - urutan hanya tidak tersimpan permanen
  }
}

const tileClass =
  'group flex w-16 shrink-0 cursor-pointer flex-col items-center gap-1.5 transition-transform duration-200 active:scale-95'

function ActionTile({ action, onTrigger }) {
  const Icon = action.icon
  const body = (
    <>
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-blue-600 transition-colors duration-200 group-hover:bg-blue-100 group-hover:text-blue-700">
        <Icon className="h-6 w-6" aria-hidden />
      </span>
      <span className="w-full truncate text-center text-[11px] font-medium text-slate-700">
        {action.label}
      </span>
    </>
  )

  return action.to ? (
    <Link to={action.to} className={tileClass} aria-label={action.label}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={() => onTrigger(action)} className={tileClass} aria-label={action.label}>
      {body}
    </button>
  )
}

export default function QuickActions({ onUnavailable }) {
  const [order, setOrder] = useState(loadOrder)
  const [expanded, setExpanded] = useState(false)
  const [editing, setEditing] = useState(false)

  const actions = order.map((id) => byId.get(id)).filter(Boolean)
  const visible = actions.slice(0, MAX_VISIBLE_MAIN)

  // Dua ikon opsi - selalu ada, tidak ikut diatur ulang.
  const allAction = { id: 'all', label: expanded ? 'Ringkas' : 'Semua', icon: expanded ? FiMinimize2 : FiGrid }
  const customizeAction = { id: 'customize', label: 'Atur', icon: FiMove }

  function startEditing() {
    setEditing(true)
  }

  function finishEditing() {
    setEditing(false)
    saveOrder(order)
  }

  if (editing) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="mb-3 flex items-start justify-between gap-3 px-1">
          <div>
            <p className="text-sm font-semibold">Atur shortcut</p>
            <p className="text-xs text-slate-500">
              Seret untuk mengubah urutan. Menu “Semua” & “Atur” tidak dapat diubah.
            </p>
          </div>
          <Button size="sm" onClick={finishEditing}>
            <FiCheck aria-hidden />
            Selesai
          </Button>
        </div>

        <Reorder.Group axis="y" values={order} onReorder={setOrder} className="space-y-2">
          {actions.map((action) => {
            const Icon = action.icon
            return (
              <Reorder.Item
                key={action.id}
                value={action.id}
                whileDrag={{ scale: 1.02 }}
                className="flex cursor-grab items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5 active:cursor-grabbing"
              >
                <FiMenu className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="flex-1 text-sm font-medium text-slate-800">{action.label}</span>
              </Reorder.Item>
            )
          })}
        </Reorder.Group>
      </div>
    )
  }

  return (
    <section aria-label="Aksi cepat">
      <div className="mb-3 flex items-center justify-between px-1">
        <h2 className="text-sm font-semibold">Menu Cepat</h2>
        {expanded && (
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="cursor-pointer text-xs font-medium text-blue-600 hover:underline"
          >
            Tutup
          </button>
        )}
      </div>

      {expanded ? (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="grid grid-cols-4 gap-x-3 gap-y-4"
        >
          {actions.map((action) => (
            <ActionTile key={action.id} action={action} onTrigger={onUnavailable} />
          ))}
          <ActionTile action={customizeAction} onTrigger={startEditing} />
        </motion.div>
      ) : (
        // Geser horizontal; scrollbar disembunyikan
        // Di layar lebar (md ke atas) semua ikon tampil dalam grid yang membungkus, tidak perlu digeser.
        <div className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:overflow-visible md:px-0 md:pb-0">
          <div className="grid w-max auto-cols-[64px] grid-flow-col grid-rows-2 gap-x-3 gap-y-4 md:w-full md:grid-flow-row md:grid-cols-6 md:grid-rows-none xl:grid-cols-8">
            {visible.map((action) => (
              <ActionTile key={action.id} action={action} onTrigger={onUnavailable} />
            ))}
            {/* Kolom opsi (fixed) */}
            <ActionTile action={allAction} onTrigger={() => setExpanded(true)} />
            <ActionTile action={customizeAction} onTrigger={startEditing} />
          </div>
        </div>
      )}
    </section>
  )
}
