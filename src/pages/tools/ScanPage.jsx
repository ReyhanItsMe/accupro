/** Unggah & tinjau foto struk lokal; input manual ke jurnal, tanpa klaim OCR. */
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import PageHeader from '../../components/molecules/PageHeader.jsx'
import Input from '../../components/atoms/Input.jsx'
import FilePicker from '../../components/atoms/FilePicker.jsx'
import Button from '../../components/atoms/Button.jsx'
import FormHelp from '../../components/molecules/FormHelp.jsx'
import Workspace from '../../components/layout/Workspace.jsx'

export default function ScanPage() {
  const [file,setFile] = useState(null)
  const [url,setUrl] = useState('')
  const [note,setNote] = useState('')
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  function chooseFile(next) { setFile(next); setUrl(next ? URL.createObjectURL(next) : '') }
  return <div className="space-y-4"><PageHeader dataTour="scan-page" art eyebrow="Dokumen transaksi" title="Scan Struk" subtitle="Tinjau foto struk sebelum mencatat transaksi." />
    <Workspace aside={
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <Input id="receipt-note" label="Catatan (opsional)" value={note} onChange={e => setNote(e.target.value)} placeholder="Nominal, toko, tanggal…" />
        <p className="text-xs text-slate-500">Pratinjau hanya di perangkat ini, tidak diunggah atau disimpan. OCR otomatis dan lampiran jurnal belum tersedia; salin datanya secara manual.</p>
        <Button as={Link} to="/journal/new">Catat sebagai Jurnal</Button>
      </section>
    }>
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <FormHelp id="scan" /><FilePicker label="Pilih foto struk" accept="image/*" capture="environment" onChange={chooseFile} />
        {file && url && <div className="space-y-2"><p className="truncate text-sm text-slate-500">{file.name}</p><img src={url} alt="Pratinjau struk yang dipilih" className="max-h-96 w-full rounded-lg object-contain" /></div>}
      </section>
    </Workspace>
  </div>
}
