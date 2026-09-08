import React, { useMemo } from 'react'
import { Clock3, Gauge } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { useResetCountdownClock } from '@/hooks/useResetCountdownClock'
import { useAppStore } from '@/store'
import type {
  ProviderRateLimits,
  RateLimitState,
  RateLimitWindow
} from '../../../../shared/rate-limit-types'
import {
  clampUsedPercent,
  getDisplayedUsagePercentage
} from '../../../../shared/usage-percentage-display'
import { barColor, getWindowSections, ProviderIcon } from '../status-bar/tooltip'
import { getProviderDisplayName } from '../status-bar/usage-error-copy'
import { formatPlanLabel, usageTextColorClass } from '../status-bar/usage-roster-formatting'
import { officeVocabulary } from './office-vocabulary'
import { formatOfficeResetCountdown } from './reset-countdown'
import { cn } from '@/lib/utils'

const PROVIDER_KEYS = [
  'claude',
  'codex',
  'gemini',
  'opencodeGo',
  'kimi',
  'antigravity',
  'minimax',
  'grok'
] as const satisfies readonly (keyof Pick<
  RateLimitState,
  'claude' | 'codex' | 'gemini' | 'opencodeGo' | 'kimi' | 'antigravity' | 'minimax' | 'grok'
>)[]

type UsageSection = { label: string; window: RateLimitWindow }

function usageSections(provider: ProviderRateLimits): UsageSection[] {
  return getWindowSections(provider).filter(
    (section): section is UsageSection => section.window !== null
  )
}

function progressIndicatorClass(used: number): string {
  const color = barColor(used)
  return color === 'bg-red-500'
    ? '[&_[data-slot=progress-indicator]]:bg-red-500'
    : color === 'bg-yellow-500'
      ? '[&_[data-slot=progress-indicator]]:bg-yellow-500'
      : '[&_[data-slot=progress-indicator]]:bg-muted-foreground/40'
}

function ProviderUsageCard({
  provider,
  now
}: {
  provider: ProviderRateLimits
  now: number
}): React.JSX.Element {
  const sections = usageSections(provider)
  const tightest = sections.reduce<UsageSection | null>(
    (current, section) =>
      current === null || section.window.usedPercent > current.window.usedPercent
        ? section
        : current,
    null
  )
  const used = tightest ? clampUsedPercent(tightest.window.usedPercent) : null
  const plan = formatPlanLabel(provider.planType)
  const unavailable = provider.status === 'error' || provider.status === 'unavailable'
  const resetText = sections
    .map((section) => {
      const resetAt = section.window.resetsAt
      return resetAt === null
        ? officeVocabulary.noData()
        : formatOfficeResetCountdown(resetAt - now)
    })
    .join(' · ')
  const usageText = used === null ? officeVocabulary.noData() : `${used}%`

  return (
    <Card
      data-provider={provider.provider}
      className="w-full min-w-[240px] max-w-[320px] flex-1 gap-1.5 rounded-lg border-border/70 bg-card/80 px-3 py-2 shadow-none"
    >
      <div className="flex items-start gap-2">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-muted-foreground">
          <ProviderIcon provider={provider.provider} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="truncate text-[13px] font-semibold text-foreground">
              {getProviderDisplayName(provider.provider)}
            </div>
            <span
              className={cn(
                'shrink-0 tabular-nums text-[22px] font-bold leading-none',
                used === null || unavailable ? 'text-muted-foreground' : usageTextColorClass(used)
              )}
            >
              {unavailable ? officeVocabulary.unmeasurable() : usageText}
            </span>
          </div>
          {!unavailable && tightest !== null ? (
            <Progress
              value={getDisplayedUsagePercentage(tightest.window.usedPercent, 'used')}
              aria-label={`${getProviderDisplayName(provider.provider)} ${usageText}`}
              className={cn('mt-1 h-1.5 bg-muted', progressIndicatorClass(used ?? 0))}
            />
          ) : null}
          <div className="mt-1 flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground">
            <Clock3 className="size-3 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {[plan, unavailable ? null : resetText].filter(Boolean).join(' · ') ||
                officeVocabulary.noData()}
            </span>
          </div>
        </div>
      </div>
    </Card>
  )
}

export function HeadquartersUsageStrip(): React.JSX.Element {
  const rateLimits = useAppStore((state) => state.rateLimits)
  const providers = useMemo(
    () =>
      PROVIDER_KEYS.flatMap((key) => {
        const provider = rateLimits[key]
        return provider ? [provider] : []
      }),
    [rateLimits]
  )
  const now = useResetCountdownClock(
    providers.flatMap((provider) =>
      getWindowSections(provider).map((section) => section.window?.resetsAt)
    )
  )

  return (
    <section data-testid="headquarters-usage-strip" className="w-full space-y-2">
      <div className="flex items-center gap-2 px-1">
        <Gauge className="size-3.5 text-primary" aria-hidden="true" />
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {officeVocabulary.usage()}
        </h2>
      </div>
      {providers.length > 0 ? (
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-sleek">
          {providers.map((provider) => (
            <ProviderUsageCard key={provider.provider} provider={provider} now={now} />
          ))}
        </div>
      ) : (
        <Card className="h-[52px] w-[320px] min-w-[320px] flex-none justify-center gap-0 rounded-lg border-dashed border-border/70 bg-card/50 px-3 py-2.5 shadow-none">
          <p className="text-xs text-muted-foreground">{officeVocabulary.noUsage()}</p>
        </Card>
      )}
    </section>
  )
}
