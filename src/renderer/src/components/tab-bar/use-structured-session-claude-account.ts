import { useMemo, useSyncExternalStore } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { getRuntimeEnvironmentIdForWorktree } from '@/lib/worktree-runtime-owner'
import { getActiveRuntimeTarget } from '@/runtime/runtime-rpc-client'
import { getStructuredAgentSessionStatusFeed } from '@/runtime/structured-agent-session-status-feed'
import { useAppStore } from '../../store'
import { findTabAndWorktree } from '../../store/slices/tab-group-state'
import type { ClaudeLaunchedAccount } from '../terminal-pane/claude-launched-account'

/** The managed account a native chat tab is frozen to (its record's own config dir), else null. */
export function useStructuredSessionClaudeAccount(
  unifiedTabId: string
): ClaudeLaunchedAccount | null {
  const { sessionId, environmentId } = useAppStore(
    useShallow((state) => {
      const tab = findTabAndWorktree(state.unifiedTabsByWorktree, unifiedTabId)?.tab
      return {
        sessionId: tab?.contentType === 'agent-session' ? tab.entityId : null,
        environmentId: tab ? getRuntimeEnvironmentIdForWorktree(state, tab.worktreeId) : null
      }
    })
  )
  const feed = useMemo(
    () =>
      getStructuredAgentSessionStatusFeed(
        getActiveRuntimeTarget({ activeRuntimeEnvironmentId: environmentId })
      ),
    [environmentId]
  )
  const accountId = useSyncExternalStore(
    feed.subscribe,
    () => (sessionId ? (feed.getSnapshot().get(sessionId)?.claudeAccountId ?? null) : null),
    () => null
  )
  // Pinned: the chat can no longer follow the default, which is what the solid badge says.
  return useMemo(() => (accountId ? { accountId, pinned: true } : null), [accountId])
}
