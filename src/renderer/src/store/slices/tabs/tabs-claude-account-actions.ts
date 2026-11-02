import type { TabsSlice, TabsSliceSet } from './tabs-slice-contract'
import { patchTab } from '../tab-group-state'

export function createTabsClaudeAccountActions(
  set: TabsSliceSet
): Pick<TabsSlice, 'setTabClaudeAccount'> {
  return {
    setTabClaudeAccount: (tabId, accountId) => {
      set(
        (state) =>
          patchTab(state.unifiedTabsByWorktree, tabId, {
            claudeAccountId: accountId ?? undefined
          }) ?? {}
      )
    }
  }
}
