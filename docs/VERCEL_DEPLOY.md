# Deploy situs publik ke Vercel

Repo ini punya dua mode build:

| Perintah | Isi | Dipakai untuk |
| --- | --- | --- |
| `npm run dev` | Aplikasi penuh di `/` (dengan backend Go) | Pengembangan lokal |
| `npm run build` | Aplikasi penuh | APK Android dan desktop |
| `npm run build:landing` | Beranda `/`, `/privacy`, `/terms`. Rute lain dialihkan ke `/` | Vercel |

`vercel.json` di root sudah mengatur build landing, output `dist`, dan rewrite ke `index.html`. Pengaturan proyek di Vercel tidak perlu diubah.

## Langkah

1. Di Vercel, pilih **Add New → Project**, lalu impor repo `ReyhanItsMe/accupro`. Biarkan Framework Preset kosong (`Other`), lalu deploy.
2. Di **Settings → Domains**, tambahkan `accupro.prixmastudio.web.id`. Ikuti instruksi DNS yang ditampilkan Vercel di pengelola domain `prixmastudio.web.id`.
3. Di Google Search Console, verifikasi properti domain `prixmastudio.web.id` (lewat DNS TXT). Satu verifikasi ini berlaku untuk semua subdomain.
4. Di Google Cloud, isi Branding:
   - Beranda: `https://accupro.prixmastudio.web.id`
   - Kebijakan privasi: `https://accupro.prixmastudio.web.id/privacy`
   - Ketentuan layanan: `https://accupro.prixmastudio.web.id/terms`
   - Authorized domains: `prixmastudio.web.id`
5. Setelah halaman publik bisa dibuka tanpa login, jalankan Verify Branding, lalu Publish app.

## Catatan

- Setiap deployment Vercel (termasuk preview) memakai build landing. Aplikasi penuh tidak dipublikasikan di Vercel.
- Isi kebijakan privasi dan ketentuan layanan perlu ditinjau sebelum dipublikasikan.
- Email dukungan wajib diisi di Branding Google. Halaman ini memakai GitHub Issues sebagai kontak sampai email tersedia.
