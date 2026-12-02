/** Notifikasi singkat di bawah layar (toast) - muncul/hilang dengan animasi. Sumber data: hooks/useToast.js. */
import { AnimatePresence, motion } from 'motion/react'
import { useToast } from '../../hooks/useToast.js'

export default function Toast() {
  const toast = useToast()

  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="pointer-events-none fixed inset-x-0 bottom-[calc(7rem+var(--app-safe-bottom))] z-50 flex justify-center px-4"
        >
          <div className="rounded-full bg-slate-900/90 px-4 py-2 text-sm font-medium text-white shadow-lg backdrop-blur">
            {toast.message}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
