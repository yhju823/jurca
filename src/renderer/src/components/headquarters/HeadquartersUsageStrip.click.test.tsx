// @vitest-environment happy-dom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ click: vi.fn(), state: {} as Record<string, unknown> }))

vi.mock('@/store', () => ({
  useAppStore: (selector: (value: Record<string, unknown>) => unknown) => selector(mocks.state)
}))
vi.mock('@/hooks/useResetCountdownClock', () => ({ useResetCountdownClock: () => Date.now() }))
vi.mock('./claude-account-card-click', () => ({ handleClaudeAccountCardClick: mocks.click }))
vi.mock('../status-bar/ClaudeSwitcherMenu', () => ({
  ClaudeSwitcherMenu: () => <button type="button" data-testid="switcher-stub" />
}))

import { HeadquartersUsageStrip } from './HeadquartersUsageStrip'

const claude = (usedPercent: number): Record<string, unknown> => ({
  provider: 'claude',
  session: {
    usedPercent,
    windowMinutes: 300,
    resetsAt: Date.now() + 60_000,
    resetDescription: null
  },
  weekly: null,
  planType: 'pro',
  updatedAt: Date.now(),
  error: null,
  status: 'ok'
})

describe('HeadquartersUsageStrip account card clicks', () => {
  let root: Root | null = null
  afterEach(() => {
    act(() => root?.unmount())
    root = null
    document.body.innerHTML = ''
  })

  it('routes each account card click with its own account id and keeps the switcher separate', () => {
    mocks.state = {
      rateLimits: {
        claude: claude(64),
        codex: null,
        gemini: null,
        opencodeGo: null,
        kimi: null,
        antigravity: null,
        minimax: null,
        grok: null,
        claudeTarget: { runtime: 'host', wslDistro: null },
        inactiveClaudeAccounts: [
          { accountId: 'b', rateLimits: claude(37), updatedAt: Date.now(), isFetching: false }
        ]
      },
      settings: {
        activeClaudeManagedAccountId: 'a',
        claudeManagedAccounts: [
          { id: 'a', email: 'main@corp.test' },
          { id: 'b', email: 'second@corp.test' }
        ]
      }
    }
    const container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    act(() => root?.render(<HeadquartersUsageStrip />))

    const buttons = [
      ...container.querySelectorAll<HTMLButtonElement>(
        '[data-testid="headquarters-usage-account-card-button"]'
      )
    ]
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Use Claude account main@corp.test',
      'Use Claude account second@corp.test'
    ])
    // Only the active card carries the switcher trigger.
    expect(container.querySelectorAll('[data-testid="switcher-stub"]')).toHaveLength(1)

    act(() => buttons[1].click())
    expect(mocks.click).toHaveBeenLastCalledWith('b')
    act(() => buttons[0].click())
    expect(mocks.click).toHaveBeenLastCalledWith('a')
    expect(mocks.click).toHaveBeenCalledTimes(2)
  })
})
