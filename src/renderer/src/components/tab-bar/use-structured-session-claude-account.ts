import { useMemo, useSyncExternalStore } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { getRuntimeTargetForWorktreeOwner } from '@/lib/file-owner-runtime-target'
import {
  runtimeTargetEnvironmentId,
  runtimeTargetForOwnerEnvironment
} from '@/runtime/runtime-client-target'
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
      const owner = tab ? getRuntimeTargetForWorktreeOwner(state, tab.worktreeId) : null
      return {
        sessionId: tab?.contentType === 'agent-session' ? tab.entityId : null,
        environmentId: tab ? runtimeTargetEnvironmentId(owner ?? { kind: 'local' }) : null
      }
    })
  )
  const feed = useMemo(
    () => getStructuredAgentSessionStatusFeed(runtimeTargetForOwnerEnvironment(environmentId)),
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
