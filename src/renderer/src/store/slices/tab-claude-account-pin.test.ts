import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { AppState } from '../types'
import { createTestStore, makeUnifiedTab, makeTabGroup } from './store-test-helpers'

vi.mock('sonner', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }))

const mockApi = {
  ui: { set: vi.fn().mockResolvedValue(undefined) },
  settings: { get: vi.fn().mockResolvedValue({}), set: vi.fn().mockResolvedValue(undefined) }
}

// @ts-expect-error -- partial window stub is sufficient for these store-only tests
globalThis.window = { api: mockApi }

const WT = 'repo1::/tmp/feature'

describe('tab Claude account pin', () => {
  let store: ReturnType<typeof createTestStore>

  beforeEach(() => {
    store = createTestStore()
    store.setState({
      unifiedTabsByWorktree: {
        [WT]: [
          makeUnifiedTab({ id: 'pinned-tab', worktreeId: WT, groupId: 'g' }),
          makeUnifiedTab({ id: 'other-tab', worktreeId: WT, groupId: 'g' })
        ]
      },
      groupsByWorktree: {
        [WT]: [
          makeTabGroup({
            id: 'g',
            worktreeId: WT,
            activeTabId: 'pinned-tab',
            tabOrder: ['pinned-tab', 'other-tab']
          })
        ]
      }
    } as Partial<AppState>)
  })

  const pinOf = (tabId: string): string | undefined =>
    store.getState().unifiedTabsByWorktree[WT].find((tab) => tab.id === tabId)?.claudeAccountId

  it('pins only the chosen tab and clears the pin on follow-active', () => {
    store.getState().setTabClaudeAccount('pinned-tab', 'account-b')
    expect(pinOf('pinned-tab')).toBe('account-b')
    expect(pinOf('other-tab')).toBeUndefined()

    store.getState().setTabClaudeAccount('pinned-tab', null)
    expect(pinOf('pinned-tab')).toBeUndefined()
  })
})
