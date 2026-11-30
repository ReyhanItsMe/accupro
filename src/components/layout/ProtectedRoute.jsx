import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../../hooks/useAuth.js'

/**
 * Penjaga rute: cek sesi lokal sebelum masuk ke app.
 * Belum login → dialihkan ke /login sambil menyimpan halaman tujuan agar bisa kembali setelah login.
 */
export default function ProtectedRoute() {
  const { isAuthenticated } = useAuth()
  const location = useLocation()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return <Outlet />
}
