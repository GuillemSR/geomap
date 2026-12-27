import { createContext } from 'react'

// One recovery request per map, including the two independent comparison
// views. Leave the focus untouched if the user moved on during the load.
export function createRecovery() {
  let requested = false
  return {
    request() {
      requested = true
    },
    restore(target: HTMLElement | null) {
      if (!requested || !target) return
      requested = false
      if (document.activeElement === document.body) target.focus({ preventScroll: true })
    },
  }
}

export const Recovery = createContext<ReturnType<typeof createRecovery> | null>(null)
