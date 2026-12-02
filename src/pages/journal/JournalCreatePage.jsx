/** Halaman buat jurnal baru: JournalForm + simpan lewat journalService (backend Go / fallback lokal). */
import { useState } from 'react'
import { useNavigate } from 'react-router'
import Skeleton from '../../components/atoms/Skeleton.jsx'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import BackLink from '../../components/molecules/BackLink.jsx'
import JournalForm from '../../components/organisms/JournalForm.jsx'
import { useAsyncData } from '../../hooks/useAsyncData.js'
import { showToast } from '../../hooks/useToast.js'
import { journalService } from '../../services/journalService.js'

export default function JournalCreatePage() {
  const navigate = useNavigate()
  const { data, isLoading } = useAsyncData(() => journalService.listAccounts())
  const [submitting, setSubmitting] = useState(false)
  const accounts = data ?? []

  async function handleSubmit(values) {
    setSubmitting(true)
    try {
      await journalService.createJournal(values)
      showToast('Jurnal tersimpan')
      navigate('/journal')
    } catch (error) {
      showToast(error.message || 'Gagal menyimpan jurnal')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <BackLink to="/journal" label="Kembali ke Daftar Jurnal" />
        <PageHeader dataTour="journal-entry-form" art eyebrow="Pencatatan" title="Jurnal Baru" subtitle="Catat transaksi secara double-entry." />
      </div>

      {isLoading ? (
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      ) : (
        <JournalForm
          accounts={accounts}
          onSubmit={handleSubmit}
          onCancel={() => navigate('/journal')}
          submitting={submitting}
        />
      )}
    </div>
  )
}
