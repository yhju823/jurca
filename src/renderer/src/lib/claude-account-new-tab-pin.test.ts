import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  setTabClaudeAccount: vi.fn(),
  unifiedTabsByWorktree: {} as Record<string, unknown[]>
}))

vi.mock('@/store', () => ({
  useAppStore: {
    getState: () => ({
      unifiedTabsByWorktree: mocks.unifiedTabsByWorktree,
      setTabClaudeAccount: mocks.setTabClaudeAccount
    })
  }
}))

import { pinNewTabClaudeAccount } from './claude-account-new-tab-pin'

describe('pinNewTabClaudeAccount', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.unifiedTabsByWorktree = {
      wt: [{ id: 'unified-1', entityId: 'terminal-1', contentType: 'terminal' }]
    }
  })

  it('pins the unified tab that wraps the new terminal tab', () => {
    pinNewTabClaudeAccount('wt', 'terminal-1', 'acct-b')
    expect(mocks.setTabClaudeAccount).toHaveBeenCalledWith('unified-1', 'acct-b')
  })

  it('does nothing without an account or a matching tab', () => {
    pinNewTabClaudeAccount('wt', 'terminal-1', undefined)
    pinNewTabClaudeAccount('wt', 'missing', 'acct-b')
    expect(mocks.setTabClaudeAccount).not.toHaveBeenCalled()
  })
})
