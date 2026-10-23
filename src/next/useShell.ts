import {useEffect, useState} from 'react'

/** Which interface is shown: the new one by default, or the original kept behind the toggle. */
export type Shell = 'next' | 'classic'
const storageKey = 'agentverse.shell'

export function useShell() {
  const [shell, setShell] = useState<Shell>(() => {
    try {if (localStorage.getItem(storageKey) === 'classic') return 'classic'} catch { /* Use the new interface. */ }
    return 'next'
  })
  useEffect(() => {
    document.documentElement.dataset.shell = shell
    try {localStorage.setItem(storageKey, shell)} catch { /* Keep the choice for this visit. */ }
  }, [shell])
  return [shell, () => setShell(value => value === 'next' ? 'classic' : 'next')] as const
}
