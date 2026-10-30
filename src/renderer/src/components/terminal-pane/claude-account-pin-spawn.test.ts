import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Tab } from '../../../../shared/tab-types'

const { toastInfo, storeState } = vi.hoisted(() => ({
  toastInfo: vi.fn(),
  storeState: {
    unifiedTabsByWorktree: {} as Record<string, Tab[]>,
    settings: null as { claudeManagedAccounts: { id: string }[] } | null,
    setTabClaudeAccount: vi.fn()
  }
}))

vi.mock('sonner', () => ({ toast: { info: toastInfo } }))
vi.mock('@/store', () => ({ useAppStore: { getState: () => storeState } }))

import { isClaudeLaunchIntent, resolveClaudeAccountPinForSpawn } from './claude-account-pin-spawn'
import { findClaudeLaunchedAccount } from './claude-launched-account'
import { spawnIpcPty } from './ipc-pty-spawn-request'

const WT = 'repo::/tmp/wt'

function seedTab(claudeAccountId?: string): void {
  storeState.unifiedTabsByWorktree = {
    [WT]: [
      {
        id: 'unified-1',
        entityId: 'terminal-1',
        groupId: 'g',
        worktreeId: WT,
        contentType: 'terminal',
        label: 'Claude',
        customLabel: null,
        color: null,
        sortOrder: 0,
        createdAt: 1,
        ...(claudeAccountId ? { claudeAccountId } : {})
      }
    ]
  }
}

const spawnArgs = { worktreeId: WT, tabId: 'terminal-1' }

describe('resolveClaudeAccountPinForSpawn', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' })
    storeState.settings = { claudeManagedAccounts: [{ id: 'account-b' }] }
    seedTab('account-b')
  })

  it('returns the tab pin at spawn time', async () => {
    await expect(resolveClaudeAccountPinForSpawn(spawnArgs)).resolves.toBe('account-b')
  })

  it('follows the active account when the tab has no pin', async () => {
    seedTab()
    await expect(resolveClaudeAccountPinForSpawn(spawnArgs)).resolves.toBeUndefined()
  })

  it('clears the pin and notifies when the account was removed', async () => {
    storeState.settings = { claudeManagedAccounts: [] }

    await expect(resolveClaudeAccountPinForSpawn(spawnArgs)).resolves.toBeUndefined()

    expect(storeState.setTabClaudeAccount).toHaveBeenCalledWith('unified-1', null)
    expect(toastInfo).toHaveBeenCalledTimes(1)
  })

  it('falls back with a notice on macOS and keeps the pin', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' })

    await expect(resolveClaudeAccountPinForSpawn(spawnArgs)).resolves.toBeUndefined()

    expect(storeState.setTabClaudeAccount).not.toHaveBeenCalled()
    expect(toastInfo).toHaveBeenCalledTimes(1)
  })

  it('falls back with a notice for a WSL shell', async () => {
    await expect(
      resolveClaudeAccountPinForSpawn({ ...spawnArgs, shellOverride: 'wsl.exe' })
    ).resolves.toBeUndefined()

    expect(toastInfo).toHaveBeenCalledTimes(1)
  })
})

describe('isClaudeLaunchIntent', () => {
  it('matches claude launches only', () => {
    expect(isClaudeLaunchIntent({ launchAgent: 'claude' })).toBe(true)
    expect(isClaudeLaunchIntent({ command: 'claude --resume abc' })).toBe(true)
    expect(isClaudeLaunchIntent({ command: 'codex' })).toBe(false)
    expect(isClaudeLaunchIntent({})).toBe(false)
  })
})

it('records the account main actually used when a requested pin falls back', async () => {
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' })
  storeState.settings = { claudeManagedAccounts: [{ id: 'account-b' }] }
  seedTab('account-b')
  const spawn = vi.fn().mockResolvedValue({
    id: 'actual-account-pty',
    launchedClaudeAccountId: 'account-a',
    launchedClaudeAccountPinned: false
  })
  vi.stubGlobal('window', { api: { pty: { spawn } } })
  const options = { worktreeId: WT, tabId: 'terminal-1', launchAgent: 'claude' }

  await spawnIpcPty(
    options as Parameters<typeof spawnIpcPty>[0],
    { cols: 80, rows: 24 } as Parameters<typeof spawnIpcPty>[1]
  )

  expect(spawn).toHaveBeenCalledWith(expect.objectContaining({ claudeAccountId: 'account-b' }))
  expect(findClaudeLaunchedAccount(['actual-account-pty'])).toEqual({
    accountId: 'account-a',
    pinned: false
  })
})
