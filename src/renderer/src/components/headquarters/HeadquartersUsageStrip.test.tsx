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
    expect(markup).toContain('64% used')
    expect(markup).not.toContain('Usage information unavailable')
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
