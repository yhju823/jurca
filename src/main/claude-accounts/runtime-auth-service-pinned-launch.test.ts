import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getDefaultSettings } from '../../shared/constants'
import type { GlobalSettings } from '../../shared/global-settings-types'

const fakes = vi.hoisted(() => ({
  host: {
    prepareLaunch: async () => ({ runtime: 'host', provenance: 'managed:system' }),
    publish: () => {},
    systemDefaultHome: () => '/host/.claude',
    coveredBySystemDefault: (id: string) => fakes.systemCovered.has(id),
    accountHome: (id: string) => `/accounts/${id}`,
    prepareAccount: async (id: string) => `/accounts/${id}`,
    removeAccount: async () => {}
  },
  loggedIn: new Set<string>(),
  systemCovered: new Set<string>()
}))

vi.mock('../../shared/app-environment', () => ({
  getAppEnvironment: () => ({ getPath: () => '/data/orca' })
}))
vi.mock('../wsl', () => ({
  getDefaultWslDistro: () => 'Ubuntu',
  getWslHome: (distro: string) => `/wsl/${distro}/home`
}))
vi.mock('./claude-profile-router', () => ({
  ClaudeProfileRouter: function ClaudeProfileRouter() {
    return fakes.host
  }
}))
vi.mock('./claude-profile-wsl-router', () => ({
  ClaudeWslProfileRouter: function ClaudeWslProfileRouter() {
    return {}
  }
}))
vi.mock('./claude-profile-installed-router', () => ({
  installClaudeObservedConfigDirs: () => {},
  installClaudeProfileRouter: () => {},
  installClaudeWslProfileRouter: () => {}
}))
vi.mock('./claude-account-folder', () => ({
  claudeStateFile: (home: string) => `${home}/.claude.json`,
  readClaudeFolderLogin: (stateFile: string) =>
    fakes.loggedIn.has(stateFile.replace(/\/\.claude\.json$/, '')) ? { email: 'x' } : null
}))
vi.mock('./claude-profile-paths', () => ({
  describeClaudeProfile: (_dataRoot: string, accountId: string) => ({ accountId }),
  claudeProfileMarkerPath: (profile: { accountId: string }) =>
    `/accounts/${profile.accountId}/profile.json`
}))
vi.mock('node:fs', async () => {
  const actual = await vi.importActual<typeof import('node:fs')>('node:fs') // eslint-disable-line @typescript-eslint/consistent-type-imports -- vi.importActual requires inline import()
  return { ...actual, existsSync: () => true }
})
const mirrorMock = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('./claude-account-user-settings-mirror', () => ({
  mirrorUserClaudeSettingsIntoConfigDir: mirrorMock
}))

import { ClaudeRuntimeAuthService } from './runtime-auth-service'

const platform = Object.getOwnPropertyDescriptor(process, 'platform')!

function service(settingsOverrides: Partial<GlobalSettings> = {}) {
  Object.defineProperty(process, 'platform', { configurable: true, value: 'win32' })
  const settings = { ...getDefaultSettings('/home/user'), ...settingsOverrides }
  return new ClaudeRuntimeAuthService({ getSettings: () => settings })
}

const pinnedAccount = (id: string) =>
  ({
    id,
    managedAuthRuntime: 'host'
  }) as unknown as GlobalSettings['claudeManagedAccounts'][number]

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  mirrorMock.mockClear()
  fakes.loggedIn = new Set(['/accounts/account-b'])
  fakes.systemCovered = new Set()
})
afterEach(() => {
  Object.defineProperty(process, 'platform', platform)
  vi.restoreAllMocks()
})

describe('ClaudeRuntimeAuthService pinned launch', () => {
  it('launches a pinned account from its own profile home', async () => {
    const auth = service({ claudeManagedAccounts: [pinnedAccount('account-b')] })

    const preparation = await auth.prepareForClaudeLaunch(undefined, {
      pinnedAccountId: 'account-b'
    })

    expect(preparation.configDir).toBe('/accounts/account-b')
    expect(preparation.envPatch).toEqual({ CLAUDE_CONFIG_DIR: '/accounts/account-b' })
    expect(preparation.pinnedAccountId).toBe('account-b')
    expect(preparation.provenance).toBe('managed:account-b:pinned')
    expect(preparation.launchedAccountId).toBe('account-b')
    expect(preparation.pinnedFallback).toBeUndefined()
    expect(mirrorMock).toHaveBeenCalledWith('/accounts/account-b')
  })

  it('falls back to the routed launch when the pinned account is unknown', async () => {
    const auth = service({ claudeManagedAccounts: [pinnedAccount('account-b')] })

    const preparation = await auth.prepareForClaudeLaunch(undefined, {
      pinnedAccountId: 'ghost-account'
    })

    expect(preparation.pinnedFallback).toBe('account-missing')
    expect(preparation.pinnedAccountId).toBeUndefined()
    expect(preparation.provenance).toBe('managed:system')
    expect(mirrorMock).not.toHaveBeenCalled()
  })

  it('falls back to the routed launch when the pinned account is not signed in', async () => {
    fakes.loggedIn = new Set()
    const auth = service({ claudeManagedAccounts: [pinnedAccount('account-b')] })

    const preparation = await auth.prepareForClaudeLaunch(undefined, {
      pinnedAccountId: 'account-b'
    })

    expect(preparation.pinnedFallback).toBe('auth-unavailable')
    expect(preparation.pinnedAccountId).toBeUndefined()
    expect(mirrorMock).not.toHaveBeenCalled()
  })

  it('launches a pinned account covered by System default on the System default home', async () => {
    fakes.systemCovered = new Set(['account-b'])
    const auth = service({ claudeManagedAccounts: [pinnedAccount('account-b')] })

    const preparation = await auth.prepareForClaudeLaunch(undefined, {
      pinnedAccountId: 'account-b'
    })

    expect(preparation.systemDefault).toBe(true)
    expect(preparation.configDir).toBe('/host/.claude')
    expect(preparation.launchedAccountId).toBe('account-b')
    expect(preparation.pinnedFallback).toBeUndefined()
  })

  it('answers null from resolvePinnedConfigDir for an unknown account', async () => {
    const auth = service({ claudeManagedAccounts: [pinnedAccount('account-b')] })

    await expect(auth.resolvePinnedConfigDir('account-b')).resolves.toBe('/accounts/account-b')
    await expect(auth.resolvePinnedConfigDir('gone')).resolves.toBeNull()
  })
})
