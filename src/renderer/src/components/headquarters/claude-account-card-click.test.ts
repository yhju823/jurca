import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  state: {} as Record<string, unknown>,
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
  select: vi.fn()
}))

vi.mock('sonner', () => ({ toast: mocks.toast }))
vi.mock('@/i18n/i18n', () => ({
  translate: (_key: string, fallback: string, values?: Record<string, string>) =>
    fallback.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => values?.[name] ?? '')
}))
vi.mock('@/store', () => ({ useAppStore: { getState: () => mocks.state } }))
vi.mock('@/runtime/runtime-provider-accounts-client', () => ({
  selectClaudeProviderAccount: mocks.select
}))

import { handleClaudeAccountCardClick } from './claude-account-card-click'

function buildState(): Record<string, unknown> {
  return {
    settings: {
      activeClaudeManagedAccountId: 'a',
      claudeManagedAccounts: [
        { id: 'a', email: 'main@corp.test' },
        { id: 'b', email: 'second@corp.test' }
      ]
    },
    recordFeatureInteraction: vi.fn(),
    fetchSettings: vi.fn().mockResolvedValue(undefined)
  }
}

describe('handleClaudeAccountCardClick', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.select.mockResolvedValue({})
    mocks.state = buildState()
  })

  it('sets the account as the new default and reports it', async () => {
    await handleClaudeAccountCardClick('b')
    expect(mocks.select).toHaveBeenCalledWith(expect.anything(), {
      accountId: 'b',
      runtime: 'host'
    })
    expect((mocks.state.fetchSettings as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1)
    expect(mocks.toast.success).toHaveBeenCalledWith('New sessions will use second@corp.test')
  })

  it('does nothing but toast when the clicked account is already the default', async () => {
    await handleClaudeAccountCardClick('a')
    expect(mocks.select).not.toHaveBeenCalled()
    expect(mocks.toast.info).toHaveBeenCalledWith('Already using main@corp.test.')
  })

  it('reports a failed default switch and changes nothing else', async () => {
    mocks.select.mockRejectedValue(new Error('boom'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await handleClaudeAccountCardClick('b')
    expect(mocks.toast.error).toHaveBeenCalledTimes(1)
    expect(mocks.toast.success).not.toHaveBeenCalled()
    expect((mocks.state.fetchSettings as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(0)
  })

  it('refuses a deleted account without touching anything', async () => {
    await handleClaudeAccountCardClick('gone')
    expect(mocks.toast.error).toHaveBeenCalledTimes(1)
    expect(mocks.select).not.toHaveBeenCalled()
  })
})
