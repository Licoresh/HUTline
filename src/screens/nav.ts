import type { Tab } from '../types'
import { useApp } from '../state/store'

/** Returns a function that switches to a tab (keeps screens from importing the whole store API shape). */
export function goTabHelper() {
  const { goTab } = useApp()
  return (t: Tab) => goTab(t)
}
