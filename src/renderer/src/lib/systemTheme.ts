import { useSyncExternalStore } from 'react'

const query = () => window.matchMedia?.('(prefers-color-scheme: dark)')

function subscribe(changed: () => void): () => void {
  const media = query()
  media?.addEventListener('change', changed)
  return () => media?.removeEventListener('change', changed)
}

/** True while Windows uses the dark look for apps. Follows changes without a restart. */
export function useSystemDark(): boolean {
  return useSyncExternalStore(subscribe, () => query()?.matches ?? false)
}
