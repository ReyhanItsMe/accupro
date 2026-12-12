/** Buku Besar: mutasi & saldo berjalan satu akun (dipilih pengguna). */
import { useState } from 'react'
import { FiBook } from 'react-icons/fi'
import Select from '../../components/atoms/Select.jsx'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import Badge from '../../components/atoms/Badge.jsx'
import Sparkline from '../../components/atoms/Sparkline.jsx'
import EmptyState from '../../components/molecules/EmptyState.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Workspace from '../../components/layout/Workspace.jsx'
import BackLink from '../../components/molecules/BackLink.jsx'
import { useAsyncData } from '../../hooks/useAsyncData.js'
import { journalService } from '../../services/journalService.js'
import { formatDate, formatRupiah } from '../../utils/formatters.js'
import { ledgerForAccount } from '../../utils/reporting.js'
import FormHelp from '../../components/molecules/FormHelp.jsx'

export default function LedgerPage() {
  const journalsQuery = useAsyncData(() => journalService.listJournals())
  const accountsQuery = useAsyncData(() => journalService.listAccounts())
  const journals = journalsQuery.data ?? []
  const accounts = accountsQuery.data ?? []
  const [selectedCode, setSelectedCode] = useState(null)

  const code = selectedCode ?? accounts[0]?.code ?? null
  const account = accounts.find((item) => item.code === code)
  const rows = code ? ledgerForAccount(journals, code) : []
  const totalDebit = rows.reduce((sum, row) => sum + row.debit, 0)
  const totalCredit = rows.reduce((sum, row) => sum + row.credit, 0)
  const isLoading = journalsQuery.isLoading || accountsQuery.isLoading

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <BackLink to="/journal" label="Kembali ke Daftar Jurnal" />
        <PageHeader dataTour="ledger-page" art eyebrow="Mutasi akun" title="Buku Besar" subtitle="Mutasi dan saldo berjalan per akun." />
      </div>

      {isLoading ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      ) : (
        <>
          <Workspace aside={<>
          <FormHelp id="ledger" /><Select label="Akun" value={code ?? ''} onChange={(event) => setSelectedCode(event.target.value)}>
            {accounts.map((item) => (
              <option key={item.code} value={item.code}>
                {item.code} · {item.name}
              </option>
            ))}
          </Select>

          {account && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge tone="info">{account.type}</Badge>
              <span className="text-slate-500">Saldo akhir:</span>
              <strong className="tabular-nums">
                {formatRupiah((rows.at(-1)?.balance ?? 0))}
              </strong>
            </div>
          )}
          </>}>
          {rows.length > 1 && <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Tren saldo berjalan"><div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-semibold">Pergerakan saldo</h2><span className="text-xs text-slate-500">{rows.length} mutasi</span></div><Sparkline values={rows.map(row => row.balance)} label={`Tren saldo ${account?.name ?? 'akun'}`} /><div className="flex justify-between text-[11px] text-slate-500"><span>{rows[0]?.date}</span><span>{rows.at(-1)?.date}</span></div></section>}
          {rows.length === 0 ? (
            <EmptyState icon={FiBook} title="Belum ada mutasi" description="Akun ini belum memiliki transaksi." />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">Tanggal</th>
                    <th className="px-3 py-2.5 font-medium">Keterangan</th>
                    <th className="px-3 py-2.5 text-right font-medium">Debit</th>
                    <th className="px-3 py-2.5 text-right font-medium">Kredit</th>
                    <th className="px-3 py-2.5 text-right font-medium">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">{formatDate(row.date)}</td>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-slate-900">{row.description}</p>
                        <p className="text-xs text-slate-400">{row.ref}</p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                        {row.debit ? formatRupiah(row.debit) : '-'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                        {row.credit ? formatRupiah(row.credit) : '-'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums">
                        {formatRupiah(row.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-slate-200 bg-slate-50/60 text-sm font-semibold">
                  <tr>
                    <td colSpan={2} className="px-3 py-2.5">
                      Total ({rows.length} mutasi)
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatRupiah(totalDebit)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatRupiah(totalCredit)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          </Workspace>
        </>
      )}
    </div>
  )
}

