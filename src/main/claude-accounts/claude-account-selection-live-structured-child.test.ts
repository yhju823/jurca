import {
  cleanupRuntimeAuthTestState,
  createClaudeAccount,
  createClaudeCredentialsJson,
  createElectronMock,
  createKeychainMock,
  createManagedClaudeAuth,
  createOauthRefreshMock,
  createSettings,
  createStore,
  resetRuntimeAuthTestState,
  setPlatform,
  testState
} from './runtime-auth-service-test-harness'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => createElectronMock())

vi.mock('./oauth-refresh', () => createOauthRefreshMock())

vi.mock('node:os', async () => {
  const actual = await vi.importActual<typeof import('node:os')>('node:os') // eslint-disable-line @typescript-eslint/consistent-type-imports -- vi.importActual requires inline import()
  return {
    ...actual,
    homedir: () => testState.fakeHomeDir
  }
})

vi.mock('./keychain', () => createKeychainMock())

describe('ClaudeAccountSelection.select with a live structured Claude child', () => {
  beforeEach(() => {
    resetRuntimeAuthTestState()
    setPlatform('win32')
  })

  afterEach(() => {
    cleanupRuntimeAuthTestState()
  })

  it('persists the new default instead of rolling back', async () => {
    const authPathA = createManagedClaudeAuth(
      testState.userDataDir,
      'account-a',
      createClaudeCredentialsJson('a@example.com', 'token-a')
    )
    const authPathB = createManagedClaudeAuth(
      testState.userDataDir,
      'account-b',
      createClaudeCredentialsJson('b@example.com', 'token-b')
    )
    const store = createStore(
      createSettings({
        claudeManagedAccounts: [
          createClaudeAccount('account-a', authPathA, { email: 'a@example.com' }),
          createClaudeAccount('account-b', authPathB, { email: 'b@example.com' })
        ],
        activeClaudeManagedAccountId: 'account-a',
        activeClaudeManagedAccountIdsByRuntime: { host: 'account-a', wsl: {} }
      })
    )
    const { ClaudeRuntimeAuthService } = await import('./runtime-auth-service')
    const { ClaudeAccountSelection } = await import('./claude-account-selection')
    const { markClaudeStructuredChildExited, markClaudeStructuredChildSpawned } =
      await import('./live-pty-gate')
    const runtimeAuth = new ClaudeRuntimeAuthService(store as never)
    await runtimeAuth.syncForCurrentSelection()
    const rateLimits = { refreshForClaudeAccountChange: vi.fn(async () => ({})) }
    const selection = new ClaudeAccountSelection(
      store as never,
      rateLimits as never,
      runtimeAuth,
      async () => {}
    )

    markClaudeStructuredChildSpawned('claude_session-1')
    try {
      await selection.select('account-b')
    } finally {
      markClaudeStructuredChildExited('claude_session-1')
    }

    const settings = store.getSettings()
    expect(settings.activeClaudeManagedAccountId).toBe('account-b')
    expect(settings.activeClaudeManagedAccountIdsByRuntime?.host).toBe('account-b')
    expect(rateLimits.refreshForClaudeAccountChange).toHaveBeenCalledTimes(1)
  })

  describe('account-bound holders that would duplicate a token', () => {
    async function createSelection() {
      const authPathA = createManagedClaudeAuth(
        testState.userDataDir,
        'account-a',
        createClaudeCredentialsJson('a@example.com', 'token-a')
      )
      const authPathB = createManagedClaudeAuth(
        testState.userDataDir,
        'account-b',
        createClaudeCredentialsJson('b@example.com', 'token-b')
      )
      const store = createStore(
        createSettings({
          claudeManagedAccounts: [
            createClaudeAccount('account-a', authPathA, { email: 'a@example.com' }),
            createClaudeAccount('account-b', authPathB, { email: 'b@example.com' })
          ],
          activeClaudeManagedAccountId: 'account-a',
          activeClaudeManagedAccountIdsByRuntime: { host: 'account-a', wsl: {} }
        })
      )
      const { ClaudeRuntimeAuthService } = await import('./runtime-auth-service')
      const { ClaudeAccountSelection } = await import('./claude-account-selection')
      const runtimeAuth = new ClaudeRuntimeAuthService(store as never)
      await runtimeAuth.syncForCurrentSelection()
      const rateLimits = { refreshForClaudeAccountChange: vi.fn(async () => ({})) }
      const selection = new ClaudeAccountSelection(
        store as never,
        rateLimits as never,
        runtimeAuth,
        async () => {}
      )
      return { store, selection, runtimeAuth, authPathA }
    }

    async function installChatHost(accountHome: string, turnActive: boolean) {
      const { setStructuredAgentSessionHost } =
        await import('../native-chat/agent-session-wire/structured-agent-session-registry')
      const close = vi.fn(async () => {})
      setStructuredAgentSessionHost({
        listSessionTabs: () => [{ sessionId: 'chat-1', workspaceId: 'w', agent: 'claude' }],
        deps: { store: { getRecord: () => ({ accountHome: { path: accountHome } }) } },
        journalSnapshot: () => ({
          items: turnActive
            ? [{ body: { kind: 'status', turnLifecycle: { state: 'running', turnId: 't1' } } }]
            : []
        }),
        close
      } as never)
      return { close, clear: () => setStructuredAgentSessionHost(null) }
    }

    // Regression: a chat for the outgoing default kept running from ~/.claude after the switch
    // rewrote it, while the next launch used the account's managed dir — two live copies.
    it('releases an idle chat on the outgoing account so it re-acquires on its managed dir', async () => {
      const { store, selection, authPathA } = await createSelection()
      const host = await installChatHost(authPathA, false)
      try {
        await selection.select('account-b')
      } finally {
        host.clear()
      }

      expect(host.close).toHaveBeenCalledWith('chat-1')
      expect(store.getSettings().activeClaudeManagedAccountIdsByRuntime?.host).toBe('account-b')
    })

    it('keeps a mid-turn chat on its account while switching the default', async () => {
      const { store, selection, authPathA } = await createSelection()
      const host = await installChatHost(authPathA, true)
      const { markClaudeStructuredChildExited, markClaudeStructuredChildSpawned } =
        await import('./live-pty-gate')
      markClaudeStructuredChildSpawned('chat-1-child', 'account-a')
      try {
        await selection.select('account-b')
      } finally {
        markClaudeStructuredChildExited('chat-1-child')
        host.clear()
      }

      expect(host.close).not.toHaveBeenCalled()
      expect(store.getSettings().activeClaudeManagedAccountIdsByRuntime?.host).toBe('account-b')
    })

    it('switches to an account whose tab is live on its own managed dir', async () => {
      const { store, selection } = await createSelection()
      const { markClaudePtyExited, markClaudePtySpawned } = await import('./live-pty-gate')

      markClaudePtySpawned('pty-1', 'account-b')
      try {
        await selection.select('account-b')
      } finally {
        markClaudePtyExited('pty-1')
      }

      expect(store.getSettings().activeClaudeManagedAccountIdsByRuntime?.host).toBe('account-b')
    })

    it('keeps an outgoing terminal on its launch account after the default changes', async () => {
      const { store, selection, runtimeAuth, authPathA } = await createSelection()
      const { markClaudePtyExited, markClaudePtySpawned } = await import('./live-pty-gate')
      const launch = await runtimeAuth.prepareForClaudeLaunch()
      expect(launch.configDir).toBe(authPathA)
      markClaudePtySpawned('outgoing-pty', launch.pinnedAccountId)
      try {
        await selection.select('account-b')
        expect(store.getSettings().activeClaudeManagedAccountId).toBe('account-b')
        expect(launch.configDir).toBe(authPathA)
      } finally {
        markClaudePtyExited('outgoing-pty')
      }
    })

    it('switches while a legacy terminal uses the shared auth dir', async () => {
      const { store, selection } = await createSelection()
      const { markClaudePtyExited, markClaudePtySpawned } = await import('./live-pty-gate')
      markClaudePtySpawned('legacy-pty')
      try {
        await selection.select('account-b')
        expect(store.getSettings().activeClaudeManagedAccountId).toBe('account-b')
      } finally {
        markClaudePtyExited('legacy-pty')
      }
    })
  })
})
