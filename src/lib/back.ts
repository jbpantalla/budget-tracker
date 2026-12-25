import { useEffect, useEffectEvent } from 'react'

const steps: (() => void)[] = []

/** While `open`, Android's back button does this instead. The latest one opened goes first. */
export function useBack(open: boolean, onBack: () => void) {
  const latest = useEffectEvent(onBack)
  useEffect(() => {
    if (!open) return
    const step = () => latest()
    steps.push(step)
    return () => void steps.splice(steps.indexOf(step), 1)
  }, [open])
}

/** False means there is nothing to close or go back to, so the app should be left. */
export function goBack(): boolean {
  const step = steps.at(-1)
  step?.()
  return step !== undefined
}
