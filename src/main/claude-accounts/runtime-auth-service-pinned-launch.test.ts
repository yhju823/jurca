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
  expectedRuntimeConfigDir,
  resetRuntimeAuthTestState,
  setPlatform,
  testState
} from './runtime-auth-service-test-harness'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isClaudeAuthSwitchInProgress } from './live-pty-gate'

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

vi.mock('../wsl', () => ({
  getDefaultWslDistro: () => 'Ubuntu',
  getWslHome: () => null,
  toWindowsWslPath: (value: string) => value
}))

const CREDS_A = createClaudeCredentialsJson('a@example.com', 'token-a')
const CREDS_B = createClaudeCredentialsJson('b@example.com', 'token-b')

async function createPinnedFixture(options: { platform?: NodeJS.Platform } = {}) {
  setPlatform(options.platform ?? 'win32')
  const authPathA = createManagedClaudeAuth(testState.userDataDir, 'account-a', CREDS_A)
  const authPathB = createManagedClaudeAuth(testState.userDataDir, 'account-b', CREDS_B)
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
  const service = new ClaudeRuntimeAuthService(store as never)
  await service.syncForCurrentSelection()
  return { service, store, authPathB }
}

describe('ClaudeRuntimeAuthService pinned launch', () => {
  beforeEach(() => {
    resetRuntimeAuthTestState()
  })

  afterEach(() => {
    cleanupRuntimeAuthTestState()
  })

  it('launches a pinned account from its own managed dir and leaves shared runtime state alone', async () => {
    const { service, store, authPathB } = await createPinnedFixture()
    const sharedCredentialsPath = join(expectedRuntimeConfigDir(), '.credentials.json')
    const sharedBefore = readFileSync(sharedCredentialsPath, 'utf-8')
    const managedBBefore = readFileSync(join(authPathB, '.credentials.json'), 'utf-8')
    const syncSpy = vi.spyOn(service, 'syncForCurrentSelection')
    store.updateSettings.mockClear()

    const preparation = await service.prepareForClaudeLaunch(undefined, {
      pinnedAccountId: 'account-b'
    })

    const ownedB = realpathSync(authPathB)
    expect(preparation.configDir).toBe(ownedB)
    expect(preparation.envPatch).toEqual({ CLAUDE_CONFIG_DIR: ownedB })
    expect(preparation.stripAuthEnv).toBe(true)
    expect(preparation.pinnedAccountId).toBe('account-b')
    expect(preparation.pinnedFallback).toBeUndefined()
    expect(preparation.provenance).toBe('managed:account-b:pinned')
    expect(syncSpy).not.toHaveBeenCalled()
    expect(store.updateSettings).not.toHaveBeenCalled()
    expect(store.getSettings().activeClaudeManagedAccountId).toBe('account-a')
    expect(readFileSync(sharedCredentialsPath, 'utf-8')).toBe(sharedBefore)
    expect(readFileSync(join(authPathB, '.credentials.json'), 'utf-8')).toBe(managedBBefore)
    expect(isClaudeAuthSwitchInProgress()).toBe(false)
  })

  // Regression: a tab pinned to the default account ran from its managed dir while unpinned
  // terminals used the runtime copy, so two live CLIs held the same single-use refresh token.
  it('launches a tab pinned to the default account from the shared runtime dir', async () => {
    const { service } = await createPinnedFixture()

    const pinned = await service.prepareForClaudeLaunch(undefined, { pinnedAccountId: 'account-a' })
    const unpinned = await service.prepareForClaudeLaunch(undefined, { pinnedAccountId: null })

    expect(pinned.configDir).toBe(unpinned.configDir)
    expect(pinned.configDir).toBe(expectedRuntimeConfigDir())
    expect(pinned.pinnedAccountId).toBe('account-a')
    expect(pinned.provenance).toBe('managed:account-a')
  })

  it('keeps an unpinned launch on the shared runtime dir', async () => {
    const { service } = await createPinnedFixture()

    const preparation = await service.prepareForClaudeLaunch(undefined, { pinnedAccountId: null })

    expect(preparation.configDir).toBe(expectedRuntimeConfigDir())
    expect(preparation.pinnedAccountId).toBeUndefined()
    expect(preparation.provenance).toBe('managed:account-a')
  })

  it('falls back to the active account when the pinned account no longer exists', async () => {
    const { service } = await createPinnedFixture()

    const preparation = await service.prepareForClaudeLaunch(undefined, {
      pinnedAccountId: 'ghost-account'
    })

    expect(preparation.pinnedFallback).toBe('account-missing')
    expect(preparation.pinnedAccountId).toBeUndefined()
    expect(preparation.configDir).toBe(expectedRuntimeConfigDir())
    expect(preparation.provenance).toBe('managed:account-a')
  })

  it('falls back when the pinned account has no valid managed credentials', async () => {
    const { service, authPathB } = await createPinnedFixture()
    writeFileSync(join(authPathB, '.credentials.json'), 'not json', 'utf-8')

    const preparation = await service.prepareForClaudeLaunch(undefined, {
      pinnedAccountId: 'account-b'
    })

    expect(preparation.pinnedFallback).toBe('auth-unavailable')
    expect(preparation.provenance).toBe('managed:account-a')
  })

  it('falls back to the active account on macOS (keychain-scoped credentials)', async () => {
    const { service } = await createPinnedFixture({ platform: 'darwin' })

    const preparation = await service.prepareForClaudeLaunch(
      { runtime: 'host' },
      { pinnedAccountId: 'account-b' }
    )

    expect(preparation.pinnedFallback).toBe('unsupported-runtime')
    expect(preparation.pinnedAccountId).toBeUndefined()
    expect(preparation.provenance).toBe('managed:account-a')
  })

  it('falls back to normal WSL preparation for a WSL runtime target', async () => {
    const { service } = await createPinnedFixture()

    const preparation = await service.prepareForClaudeLaunch(
      { runtime: 'wsl', wslDistro: 'Ubuntu' },
      { pinnedAccountId: 'account-b' }
    )

    expect(preparation.pinnedFallback).toBe('unsupported-runtime')
    expect(preparation.runtime).toBe('wsl')
    expect(preparation.pinnedAccountId).toBeUndefined()
  })

  it('hands a frozen structured session its own account dir without touching shared state', async () => {
    const { service, store, authPathB } = await createPinnedFixture()
    const syncSpy = vi.spyOn(service, 'syncForCurrentSelection')
    store.updateSettings.mockClear()

    await expect(service.resolvePinnedConfigDir('account-b')).resolves.toBe(realpathSync(authPathB))
    await expect(service.resolvePinnedConfigDir('gone')).resolves.toBeNull()

    expect(syncSpy).not.toHaveBeenCalled()
    expect(store.updateSettings).not.toHaveBeenCalled()
  })

  it('answers null for a frozen structured session on macOS, keeping the ambient dir', async () => {
    const { service } = await createPinnedFixture({ platform: 'darwin' })

    await expect(service.resolvePinnedConfigDir('account-b')).resolves.toBeNull()
  })
})
