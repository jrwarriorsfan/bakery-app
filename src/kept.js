import { useEffect } from 'react'

// Each page's last loaded data, so reopening it shows that right away while fresh data loads.
// In memory only; cleared on sign-out.
export const kept = {}

// call once per page with everything it should remember
export function useKeep(values) {
  useEffect(() => { Object.assign(kept, values) })
}

export const clearKept = () => { for (const key in kept) delete kept[key] }
