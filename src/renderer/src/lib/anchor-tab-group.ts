import { useAppStore } from '@/store'

/** Group holding the caller's terminal tab, so agent-spawned tabs open beside their caller. */
export function resolveAnchorTabGroupId(
  worktreeId: string,
  anchorTabId: string | undefined
): string | undefined {
  if (!anchorTabId) {
    return undefined
  }
  const state = useAppStore.getState()
  const groupId = state.unifiedTabsByWorktree[worktreeId]?.find(
    (tab) => tab.contentType === 'terminal' && tab.entityId === anchorTabId
  )?.groupId
  return groupId && state.groupsByWorktree[worktreeId]?.some((group) => group.id === groupId)
    ? groupId
    : undefined
}
