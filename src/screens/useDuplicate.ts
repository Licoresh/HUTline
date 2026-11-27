import { COMMUNITY_REPORTS } from '../data/sample'
import { findDuplicate, type Duplicate } from '../lib/dedupe'
import { useApp } from '../state/store'
import type { ReportDraft } from '../types'

/** Is the draft (or a draft with a newly chosen location) already covered by a notice or an open report? */
export function useDuplicateCheck() {
  const { s, now, visibleReports } = useApp()
  return (draft: ReportDraft = s.draft): Duplicate | null =>
    draft.category && draft.location
      ? findDuplicate({ category: draft.category, location: draft.location, sitio: draft.sitio }, { mine: visibleReports, community: COMMUNITY_REPORTS, now })
      : null
}
