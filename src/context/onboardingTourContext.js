import { createContext, useContext } from 'react'

export const OnboardingTourContext = createContext(null)

export function useOnboardingTour() {
  const context = useContext(OnboardingTourContext)
  if (!context) throw new Error('useOnboardingTour must be used inside OnboardingTourProvider')
  return context
}
