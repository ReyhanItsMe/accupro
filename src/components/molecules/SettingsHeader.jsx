import BackLink from './BackLink.jsx'
import PageHeader from './PageHeader.jsx'

/** Kembali berada di baris sendiri di ATAS kartu judul. */
export default function SettingsHeader({ title, subtitle, back = '/settings', dataTour }) {
  return <div className="space-y-2.5">
    <BackLink to={back} label="Kembali ke Setelan" />
    <PageHeader title={title} subtitle={subtitle} dataTour={dataTour} />
  </div>
}
