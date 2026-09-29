import { useAppStore } from '@/store'
import { getCachedUnifiedTerminalTabForWorktree } from '@/components/terminal-pane/terminal-unified-tab-lookup'

// Why: spawn reads the pin from the unified tab, so it must land before TerminalPane mounts.
export function pinNewTabClaudeAccount(
  worktreeId: string,
  terminalTabId: string,
  accountId: string | undefined
): void {
  if (!accountId) {
    return
  }
  const state = useAppStore.getState()
  const unifiedTab = getCachedUnifiedTerminalTabForWorktree(
    state.unifiedTabsByWorktree,
    worktreeId,
    terminalTabId
  )
  if (unifiedTab) {
    state.setTabClaudeAccount(unifiedTab.id, accountId)
  }
}
