import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { HeadquartersUsageStrip } from './HeadquartersUsageStrip'

const mocks = vi.hoisted(() => ({
  state: {
    rateLimits: {
      claude: {
        provider: 'claude',
        session: {
          usedPercent: 64,
          windowMinutes: 300,
          resetsAt: Date.now() + 60_000,
          resetDescription: null
        },
        weekly: null,
        planType: 'pro',
        updatedAt: Date.now(),
        error: null,
        status: 'ok'
      },
      codex: null,
      gemini: null,
      opencodeGo: null,
      kimi: null,
      antigravity: null,
      minimax: null,
      grok: null
    }
  }
}))

vi.mock('@/store', () => ({
  useAppStore: (selector: (value: typeof mocks.state) => unknown) => selector(mocks.state)
}))

vi.mock('@/hooks/useResetCountdownClock', () => ({ useResetCountdownClock: () => Date.now() }))

describe('HeadquartersUsageStrip', () => {
  it('uses the rate-limit snapshot and renders honest missing data', () => {
    const markup = renderToStaticMarkup(<HeadquartersUsageStrip />)
    expect(markup).toContain('data-testid="headquarters-usage-strip"')
    expect(markup).toContain('Claude')
    expect(markup).toContain('64%')
    expect(markup).not.toContain('Usage information unavailable')
    // The fill must carry its own color; a descendant-only selector paints nothing.
    expect(markup).toMatch(/class="h-full rounded-full bg-yellow-500" style="width:64%"/)
  })

  it('shows one Claude card per managed account when accounts are inactive', () => {
    const window = (usedPercent: number) => ({
      usedPercent,
      windowMinutes: 300,
      resetsAt: Date.now() + 60_000,
      resetDescription: null
    })
    const claude = (usedPercent: number) => ({
      provider: 'claude',
      session: window(usedPercent),
      weekly: null,
      planType: 'pro',
      updatedAt: Date.now(),
      error: null,
      status: 'ok'
    })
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
          { accountId: 'b', rateLimits: claude(37), updatedAt: Date.now(), isFetching: false },
          { accountId: 'c', rateLimits: null, updatedAt: 0, isFetching: true }
        ]
      },
      settings: {
        activeClaudeManagedAccountId: 'a',
        claudeManagedAccounts: [
          { id: 'a', email: 'main@corp.test' },
          { id: 'b', email: 'second@corp.test' },
          { id: 'c', email: 'third@corp.test' }
        ]
      }
    } as unknown as typeof mocks.state
    const markup = renderToStaticMarkup(<HeadquartersUsageStrip />)
    expect(markup).toContain('main@corp.test')
    expect(markup).toContain('second@corp.test')
    expect(markup).toContain('third@corp.test')
    expect(markup).toContain('64%')
    expect(markup).toContain('37%')
    expect(markup).toContain('Checking usage...')
  })

  it('keeps the account cards visible while rateLimits.claude is momentarily unavailable mid-switch', () => {
    // Regression: switching the default account used to make rateLimits.claude briefly
    // fall out of the generic provider list, collapsing the whole strip to the empty state.
    mocks.state = {
      rateLimits: {
        claude: null,
        codex: null,
        gemini: null,
        opencodeGo: null,
        kimi: null,
        antigravity: null,
        minimax: null,
        grok: null,
        claudeTarget: { runtime: 'host', wslDistro: null },
        inactiveClaudeAccounts: []
      },
      settings: {
        activeClaudeManagedAccountId: 'a',
        claudeManagedAccounts: [
          { id: 'a', email: 'main@corp.test' },
          { id: 'b', email: 'second@corp.test' }
        ]
      }
    } as unknown as typeof mocks.state
    const markup = renderToStaticMarkup(<HeadquartersUsageStrip />)
    expect(markup).not.toContain('Usage information unavailable')
    expect(markup).toContain('main@corp.test')
    expect(markup).toContain('second@corp.test')
    expect(markup).toContain('Checking usage...')
  })

  it('renders an empty state without inventing provider values', () => {
    mocks.state = {
      rateLimits: Object.fromEntries(
        Object.keys(mocks.state.rateLimits).map((key) => [key, null])
      ) as unknown as typeof mocks.state.rateLimits
    }
    const markup = renderToStaticMarkup(<HeadquartersUsageStrip />)
    expect(markup).toContain('Usage information unavailable')
  })
})
