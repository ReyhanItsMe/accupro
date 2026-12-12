import { Link } from 'react-router'
import { FiChevronRight } from 'react-icons/fi'

const toneClass = {
  blue: 'bg-blue-50 text-blue-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  violet: 'bg-violet-50 text-violet-700',
}

/**
 * Daftar tautan: satu permukaan per kelompok, dipisah garis tipis.
 * Menggantikan grid kartu seragam (ikon di atas judul) yang terasa seperti template.
 * `groups`: [{ label?, links: [{ to, icon, title, caption?, tone?, pending? }] }]
 */
export default function LinkList({ groups, pendingLabel }) {
  return <div className="space-y-5">
    {groups.map((group, index) => <section key={group.label ?? index} aria-label={group.label || undefined}>
      {group.label && <h2 className="mb-2 px-1 text-xs font-bold tracking-wider text-slate-500 uppercase">{group.label}</h2>}
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200/80">
        {group.links.map(({ to, icon: Icon, title, caption, tone = 'blue', pending }) => <li key={to}>
          <Link to={to} className="group flex min-w-0 items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 focus-visible:outline-none active:bg-slate-100">
            {Icon && <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${toneClass[tone] ?? toneClass.blue}`}><Icon className="h-4 w-4" aria-hidden /></span>}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-slate-900">{title}</span>
              {caption && <span className="block truncate text-xs text-slate-500">{caption}</span>}
            </span>
            {pending && pendingLabel && <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">{pendingLabel(pending === true ? { to } : pending)}</span>}
            <FiChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        </li>)}
      </ul>
    </section>)}
  </div>
}
