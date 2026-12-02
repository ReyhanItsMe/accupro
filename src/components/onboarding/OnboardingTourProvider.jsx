import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router'
import { motion } from 'motion/react'
import { ONBOARDING_COMPLETED_KEY, ONBOARDING_STEPS } from '../../config/onboardingTour.js'
import { OnboardingTourContext, useOnboardingTour } from '../../context/onboardingTourContext.js'
import { useBackAction } from '../../context/backActionStack.js'

function saveCompletion() {
  try { localStorage.setItem(ONBOARDING_COMPLETED_KEY, 'done') } catch { /* Penyimpanan lokal mungkin dibatasi browser. */ }
}

function readCompletion() {
  try { return localStorage.getItem(ONBOARDING_COMPLETED_KEY) === 'done' } catch { return false }
}

export default function OnboardingTourProvider({ children }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [active, setActive] = useState(() => !readCompletion())
  const [stepIndex, setStepIndex] = useState(0)
  const step = ONBOARDING_STEPS[stepIndex]

  const goToStep = useCallback((index) => {
    const next = ONBOARDING_STEPS[index]
    if (!next) return
    setStepIndex(index)
    if (location.pathname !== next.path) navigate(next.path)
  }, [location.pathname, navigate])

  const startTour = useCallback(() => {
    setActive(true)
    goToStep(0)
  }, [goToStep])

  const finishTour = useCallback(() => {
    setActive(false)
    setStepIndex(0)
    saveCompletion()
    if (location.pathname !== '/') navigate('/')
  }, [location.pathname, navigate])

  const nextStep = useCallback(() => {
    if (stepIndex >= ONBOARDING_STEPS.length - 1) finishTour()
    else goToStep(stepIndex + 1)
  }, [finishTour, goToStep, stepIndex])

  const previousStep = useCallback(() => {
    if (stepIndex > 0) goToStep(stepIndex - 1)
  }, [goToStep, stepIndex])

  useEffect(() => {
    if (active && step && location.pathname !== step.path) navigate(step.path)
  }, [active, location.pathname, navigate, step])

  const context = useMemo(() => ({
    startTour,
    active,
    step,
    stepIndex,
    stepCount: ONBOARDING_STEPS.length,
    nextStep,
    previousStep,
    skipStep: nextStep,
    skipAll: finishTour,
  }), [active, finishTour, nextStep, previousStep, startTour, step, stepIndex])

  return <OnboardingTourContext.Provider value={context}>
    <div inert={active || undefined} aria-hidden={active || undefined}>{children}</div>
    {active && typeof document !== 'undefined' && createPortal(<OnboardingTourOverlay />, document.body)}
  </OnboardingTourContext.Provider>
}

function OnboardingTourOverlay() {
  const { active, step, stepIndex, stepCount, nextStep, previousStep, skipStep, skipAll } = useOnboardingTour()
  useBackAction(() => { if (stepIndex > 0) previousStep(); else skipAll() }, active)
  const location = useLocation()
  const targetId = step?.target
  const [spotlight, setSpotlight] = useState(null)
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }))
  const dialogRef = useRef(null)

  useEffect(() => {
    if (!active || !targetId) return undefined
    let mounted = true
    let target = null
    let retries = 0
    let retryTimer
    let measureTimer

    const measure = () => {
      if (!mounted || !target?.isConnected) return
      const rect = target.getBoundingClientRect()
      const left = Math.max(4, rect.left - 8)
      const top = Math.max(4, rect.top - 8)
      setSpotlight({
        target: targetId,
        left,
        top,
        width: Math.min(window.innerWidth - left - 4, rect.width + 16),
        height: Math.min(window.innerHeight - top - 4, rect.height + 16),
        centerX: rect.left + rect.width / 2,
        bottom: rect.bottom + 8,
      })
    }

    const locateTarget = () => {
      if (!mounted) return
      target = document.querySelector(`[data-tour="${targetId}"]`)
      if (!target) {
        if (retries++ < 20) retryTimer = window.setTimeout(locateTarget, 100)
        return
      }
      target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
      measure()
      measureTimer = window.setTimeout(measure, 300)
    }

    locateTarget()
    const updateViewport = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight })
      measure()
    }
    window.addEventListener('resize', updateViewport)
    window.addEventListener('scroll', measure, true)
    return () => {
      mounted = false
      window.clearTimeout(retryTimer)
      window.clearTimeout(measureTimer)
      window.removeEventListener('resize', updateViewport)
      window.removeEventListener('scroll', measure, true)
    }
  }, [active, location.pathname, targetId])

  useEffect(() => {
    if (!active) return undefined
    const previousFocus = document.activeElement
    const focusFirst = () => dialogRef.current?.querySelector('button:not(:disabled)')?.focus()
    focusFirst()
    const trapTab = (event) => {
      if (event.key !== 'Tab') return
      const buttons = [...(dialogRef.current?.querySelectorAll('button:not(:disabled)') ?? [])]
      if (!buttons.length) { event.preventDefault(); return }
      const first = buttons[0]
      const last = buttons.at(-1)
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus()
      }
    }
    document.addEventListener('keydown', trapTab, true)
    return () => {
      document.removeEventListener('keydown', trapTab, true)
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus()
    }
  }, [active, stepIndex])

  if (!active || !step) return null

  const currentSpotlight = spotlight?.target === targetId ? spotlight : null
  const width = Math.min(360, viewport.width - 32)
  const cardEstimate = Math.min(330, viewport.height - 32)
  const belowTop = currentSpotlight ? currentSpotlight.bottom + 16 : Math.max(16, (viewport.height - cardEstimate) / 2)
  const aboveTop = currentSpotlight ? currentSpotlight.top - cardEstimate - 16 : belowTop
  const top = belowTop + cardEstimate <= viewport.height - 16
    ? belowTop
    : aboveTop >= 16 ? aboveTop : Math.max(16, (viewport.height - cardEstimate) / 2)
  const centerX = currentSpotlight?.centerX ?? viewport.width / 2
  const left = Math.max(16, Math.min(viewport.width - width - 16, centerX - width / 2))

  return <div className="fixed inset-0 z-[10000]" data-onboarding-tour>
    <div
      aria-hidden="true"
      className="absolute inset-0"
      style={{ backgroundColor: currentSpotlight ? 'transparent' : 'rgba(15, 23, 42, 0.72)' }}
      onPointerDown={(event) => event.preventDefault()}
      onClick={(event) => { event.preventDefault(); event.stopPropagation() }}
    />
    {currentSpotlight && <motion.div
      aria-hidden="true"
      className="pointer-events-none fixed rounded-2xl border-2 border-white/90"
      initial={false}
      animate={{ left: currentSpotlight.left, top: currentSpotlight.top, width: currentSpotlight.width, height: currentSpotlight.height }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      style={{ boxShadow: '0 0 0 100vmax rgba(15, 23, 42, 0.72)' }}
    />}
    <motion.section
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
      aria-describedby="onboarding-tour-description"
      className="fixed z-[10002] max-h-[min(78dvh,440px)] overflow-y-auto rounded-2xl border border-blue-100 bg-white p-5 shadow-2xl shadow-slate-950/30"
      initial={false}
      animate={{ left, top }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      style={{ width }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-blue-700">Panduan fitur · ({stepIndex + 1}/{stepCount})</p>
          <motion.h2 key={stepIndex} id="onboarding-tour-title" initial={{ opacity: 0.55, y: 3 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16, ease: 'easeOut' }} className="mt-1 text-lg font-bold text-slate-900">{step.title}</motion.h2>
        </div>
        <button type="button" onClick={skipAll} className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-900">Lewati semua</button>
      </div>
      <motion.p key={`description-${stepIndex}`} id="onboarding-tour-description" initial={{ opacity: 0.65 }} animate={{ opacity: 1 }} transition={{ duration: 0.16, ease: 'easeOut' }} className="mt-3 text-sm leading-relaxed text-slate-600">{step.description}</motion.p>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <button type="button" disabled={stepIndex === 0} onClick={previousStep} className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 disabled:cursor-not-allowed disabled:opacity-40">Kembali</button>
        <div className="flex items-center gap-2">
          <button type="button" onClick={skipStep} className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-500 hover:bg-slate-100">Lewati</button>
          <button type="button" onClick={nextStep} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">{stepIndex === stepCount - 1 ? 'Selesai' : 'Lanjut'}</button>
        </div>
      </div>
    </motion.section>
  </div>
}
