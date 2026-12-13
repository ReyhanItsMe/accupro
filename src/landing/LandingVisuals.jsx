import { useRef } from 'react'
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'

/** Bingkai ponsel tipis. Gambar hasil crop tidak punya status bar atau navigasi sistem. */
export function PhoneFrame({ src, alt, className = '' }) {
  return (
    <div className={`relative overflow-hidden rounded-2xl border-[3px] border-slate-800 bg-slate-900 shadow-2xl shadow-blue-950/40 ${className}`}>
      <img src={src} alt={alt} loading="lazy" decoding="async" draggable={false} className="block h-auto w-full select-none" />
    </div>
  )
}

/**
 * Satu gambar yang miring mengikuti kursor dan melayang pelan.
 * Di perangkat sentuh tidak ada kursor, jadi posisi tetap di tengah.
 * Animasi berhenti otomatis jika pengguna mengaktifkan pengurangan gerak.
 */
export function TiltImage({ src, alt }) {
  const ref = useRef(null)
  const px = useMotionValue(0.5)
  const py = useMotionValue(0.5)
  const sx = useSpring(px, { stiffness: 120, damping: 18 })
  const sy = useSpring(py, { stiffness: 120, damping: 18 })
  const rotateY = useTransform(sx, [0, 1], [-8, 8])
  const rotateX = useTransform(sy, [0, 1], [6, -6])

  function onMove(event) {
    const box = ref.current?.getBoundingClientRect()
    if (!box || event.pointerType === 'touch') return
    px.set((event.clientX - box.left) / box.width)
    py.set((event.clientY - box.top) / box.height)
  }
  function reset() {
    px.set(0.5)
    py.set(0.5)
  }

  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={reset}
      className="relative mx-auto w-full max-w-lg [perspective:1200px]"
    >
      <motion.div
        style={{ rotateX, rotateY }}
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: [0, -8, 0] }}
        transition={{
          opacity: { duration: 0.7 },
          y: { duration: 6, repeat: Infinity, ease: 'easeInOut' },
        }}
      >
        <img
          src={src}
          alt={alt}
          fetchPriority="high"
          decoding="async"
          draggable={false}
          className="block h-auto w-full select-none mix-blend-multiply"
        />
      </motion.div>
    </div>
  )
}

/** Galeri layar di atas latar gelap: geser horizontal di HP, dan bisa digeser dengan trackpad. */
export function ScreenGallery({ items }) {
  return (
    <div className="flex snap-x snap-mandatory scroll-px-8 gap-6 overflow-x-auto px-8 pb-4 sm:px-10 md:grid md:snap-none md:grid-cols-3 md:gap-x-8 md:gap-y-12 md:overflow-visible xl:grid-cols-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map((item, i) => (
        <motion.figure
          key={item.src}
          initial={{ opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, delay: i * 0.06, ease: 'easeOut' }}
          whileHover={{ y: -6 }}
          className="w-56 shrink-0 snap-center sm:w-64 md:w-auto"
        >
          <PhoneFrame src={item.src} alt={item.alt} />
          <figcaption className="mt-5">
            <p className="text-xs font-semibold tabular-nums tracking-wider text-sky-300">{String(i + 1).padStart(2, '0')}</p>
            <p className="mt-1.5 text-[1.0625rem] font-semibold tracking-[-0.01em] text-white">{item.title}</p>
            <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-slate-300">{item.text}</p>
          </figcaption>
        </motion.figure>
      ))}
    </div>
  )
}

/** Bagian yang muncul perlahan saat digulir. */
export function Reveal({ children, delay = 0, className = '' }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.6, delay, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  )
}
