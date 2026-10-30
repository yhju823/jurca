import { describe, expect, it } from 'vitest'
import type { AppState } from '../types'
import { createTestStore, makeTab } from './store-test-helpers'

describe('captureAllSleepingAgentSessions Claude account pin', () => {
  it('records the Claude account a terminal tab is pinned to at quit capture', () => {
    const store = createTestStore()
    store.setState({
      tabsByWorktree: { 'wt-1': [makeTab({ id: 'tab-1', worktreeId: 'wt-1' })] },
      unifiedTabsByWorktree: {
        'wt-1': [
          {
            id: 'tab-1',
            entityId: 'tab-1',
            groupId: 'group-1',
            worktreeId: 'wt-1',
            contentType: 'terminal',
            label: 'Terminal 1',
            customLabel: null,
            color: null,
            sortOrder: 0,
            createdAt: 1,
            claudeAccountId: 'account-b'
          }
        ]
      }
    } as unknown as Partial<AppState>)
    store
      .getState()
      .setAgentStatus(
        'tab-1:leaf-1',
        { state: 'waiting', prompt: 'finish', agentType: 'claude' },
        'Claude',
        { updatedAt: 10, stateStartedAt: 10 },
        { tabId: 'tab-1', worktreeId: 'wt-1' },
        { providerSession: { key: 'session_id', id: 'claude-session-1' } }
      )

    store.getState().captureAllSleepingAgentSessions('quit')

    expect(store.getState().sleepingAgentSessionsByPaneKey['tab-1:leaf-1']).toMatchObject({
      origin: 'quit',
      claudeAccountId: 'account-b'
    })
  })

  it('replaces a quit record when only the Claude account pin changes', () => {
    const store = createTestStore()
    const tabWithPin = (claudeAccountId?: string) =>
      ({
        tabsByWorktree: { 'wt-1': [makeTab({ id: 'tab-1', worktreeId: 'wt-1' })] },
        unifiedTabsByWorktree: {
          'wt-1': [
            {
              id: 'tab-1',
              entityId: 'tab-1',
              groupId: 'group-1',
              worktreeId: 'wt-1',
              contentType: 'terminal',
              label: 'Terminal 1',
              customLabel: null,
              color: null,
              sortOrder: 0,
              createdAt: 1,
              ...(claudeAccountId ? { claudeAccountId } : {})
            }
          ]
        }
      }) as unknown as Partial<AppState>
    const setClaudeStatus = () =>
      store
        .getState()
        .setAgentStatus(
          'tab-1:leaf-1',
          { state: 'waiting', prompt: 'finish', agentType: 'claude' },
          'Claude',
          { updatedAt: 10, stateStartedAt: 10 },
          { tabId: 'tab-1', worktreeId: 'wt-1' },
          { providerSession: { key: 'session_id', id: 'claude-session-1' } }
        )
    store.setState(tabWithPin('account-a'))
    setClaudeStatus()
    store.getState().captureAllSleepingAgentSessions('quit')
    const firstRecord = store.getState().sleepingAgentSessionsByPaneKey['tab-1:leaf-1']

    store.setState(tabWithPin('account-b'))
    store.getState().captureAllSleepingAgentSessions('quit')

    const repinned = store.getState().sleepingAgentSessionsByPaneKey['tab-1:leaf-1']
    expect(repinned).not.toBe(firstRecord)
    expect(repinned?.claudeAccountId).toBe('account-b')
  })
})
