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
})
