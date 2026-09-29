import { describe, expect, it } from 'vitest'
import { parseWorkspaceSession } from './workspace-session-schema'

function sessionWithClaudeAccountId(claudeAccountId: unknown): Record<string, unknown> {
  return {
    activeRepoId: null,
    activeWorktreeId: null,
    activeTabId: null,
    tabsByWorktree: {},
    terminalLayoutsByTabId: {},
    unifiedTabs: {
      wt: [
        {
          id: 'tab-1',
          entityId: 'terminal-1',
          groupId: 'group-1',
          worktreeId: 'wt',
          contentType: 'terminal',
          label: 'Terminal',
          customLabel: null,
          color: null,
          sortOrder: 0,
          createdAt: 1,
          claudeAccountId
        }
      ]
    }
  }
}

describe('workspace session unified-tab Claude account pin', () => {
  it('persists the pinned account id with the tab', () => {
    const result = parseWorkspaceSession(sessionWithClaudeAccountId('account-b'))

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.unifiedTabs?.wt[0]?.claudeAccountId).toBe('account-b')
    }
  })

  it.each(['', 42, null])('drops an invalid pin without dropping its tab (%s)', (value) => {
    const result = parseWorkspaceSession(sessionWithClaudeAccountId(value))

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.unifiedTabs?.wt).toHaveLength(1)
      expect(result.value.unifiedTabs?.wt[0]?.claudeAccountId).toBeUndefined()
    }
  })
})
