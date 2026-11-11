import React from 'react'
import { ChevronDown } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { translate } from '@/i18n/i18n'
import type { ProviderRateLimits, RateLimitWindow } from '../../../../shared/rate-limit-types'
import {
  clampUsedPercent,
  getDisplayedUsagePercentage
} from '../../../../shared/usage-percentage-display'
import { formatWindowLabel } from '@/lib/window-label-formatter'
import { barColor, getWindowSections, ProviderIcon } from '../status-bar/tooltip'
import { getProviderDisplayName } from '../status-bar/usage-error-copy'
import { formatPlanLabel, usageTextColorClass } from '../status-bar/usage-roster-formatting'
import { ClaudeSwitcherMenu } from '../status-bar/ClaudeSwitcherMenu'
import { CodexSwitcherMenu } from '../status-bar/CodexSwitcherMenu'
import { ProviderDetailsMenu } from '../status-bar/ProviderDetailsMenu'
import { usageStripCopy } from './usage-strip-copy'
import { formatUsageResetCountdown } from './reset-countdown'
import { cn } from '@/lib/utils'

type UsageSection = { label: string; window: RateLimitWindow; isFable: boolean }
export type UsageProvider = ProviderRateLimits

export const usageSections = (provider: ProviderRateLimits): UsageSection[] =>
  getWindowSections(provider).flatMap((section) =>
    section.window
      ? [
          {
            label: section.label,
            window: section.window,
            isFable: section.window === provider.fableWeekly
          }
        ]
      : []
  )

const localizedWindowLabel = (section: UsageSection): string => {
  // Why: Fable's weekly window shares the 7-day duration; label it by name so the card doesn't show two weekly rows.
  if (section.isFable) {
    return section.label
  }
  const fixedLabel = formatWindowLabel(section.window.windowMinutes)
  if (fixedLabel === '5h') {
    return usageStripCopy.window('5h')
  }
  if (fixedLabel === 'wk') {
    return usageStripCopy.window('wk')
  }
  if (fixedLabel === 'mo') {
    return usageStripCopy.window('mo')
  }
  return section.label
}

// Why: the fill is a plain div, not a shadcn Progress, so the color must sit on the fill itself.
// The normal range uses the accent because the shared muted tone is nearly invisible on this track.
const usageFillClass = (used: number): string => {
  const color = barColor(used)
  return color === 'bg-red-500' || color === 'bg-yellow-500' ? color : 'bg-primary/70'
}

const UsageWindowRow = ({
  section,
  now,
  unavailable
}: {
  section: UsageSection
  now: number
  unavailable: boolean
}): React.JSX.Element => {
  const used = clampUsedPercent(section.window.usedPercent)
  const resetText =
    section.window.resetsAt === null
      ? usageStripCopy.noData()
      : formatUsageResetCountdown(section.window.resetsAt - now)
  return (
    <div className="grid min-w-0 grid-cols-[auto_auto_minmax(44px,1fr)_auto] items-center gap-2">
      <span className="truncate text-xs font-medium text-muted-foreground">
        {localizedWindowLabel(section)}
      </span>
      <span className={cn('tabular-nums text-xs font-semibold', usageTextColorClass(used))}>
        {unavailable ? usageStripCopy.unmeasurable() : `${used}%`}
      </span>
      {!unavailable ? (
        <div className="h-1 min-w-0 overflow-hidden rounded-full bg-muted">
          <div
            className={cn('h-full rounded-full', usageFillClass(used))}
            style={{ width: `${getDisplayedUsagePercentage(used, 'used')}%` }}
          />
        </div>
      ) : (
        <span />
      )}
      <span className="truncate text-right text-[11px] text-muted-foreground">{resetText}</span>
    </div>
  )
}

export const ProviderUsageCard = ({
  provider,
  now,
  accountLabel,
  active,
  fetching,
  onSelect,
  headerAction
}: {
  provider: UsageProvider | null
  now: number
  accountLabel?: string
  active?: boolean
  fetching?: boolean
  /** Makes the whole card a button (stretched-overlay pattern, so header actions can nest safely). */
  onSelect?: () => void
  headerAction?: React.ReactNode
}): React.JSX.Element => {
  const providerId = provider?.provider ?? 'claude'
  const sections = provider ? usageSections(provider) : []
  const plan = provider ? formatPlanLabel(provider.planType) : null
  const unavailable = provider?.status === 'error' || provider?.status === 'unavailable'
  return (
    <Card
      data-provider={providerId}
      className={cn(
        'relative min-w-0 flex-1 gap-2 rounded-lg border-border/70 bg-card/80 px-3 py-2 shadow-xs transition-shadow hover:shadow-sm',
        onSelect && 'hover:border-primary/40'
      )}
    >
      {onSelect ? (
        <button
          type="button"
          onClick={onSelect}
          title={accountLabel}
          aria-label={translate(
            'components.headquarters.claudeAccountCard.select',
            'Use Claude account {{email}}',
            { email: accountLabel ?? '' }
          )}
          data-testid="headquarters-usage-account-card-button"
          className="absolute inset-0 z-0 cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
        />
      ) : null}
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-muted-foreground">
          <ProviderIcon provider={providerId} />
        </span>
        <span className="shrink-0 text-[13px] font-semibold text-foreground">
          {getProviderDisplayName(providerId)}
        </span>
        {accountLabel ? (
          <span className="min-w-0 truncate text-[11px] text-muted-foreground" title={accountLabel}>
            {accountLabel}
          </span>
        ) : null}
        {active ? (
          <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
            {usageStripCopy.accountActive()}
          </span>
        ) : null}
        {plan ? (
          <span className="shrink-0 rounded-full bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
            {plan}
          </span>
        ) : null}
        {headerAction ? (
          <span className="relative z-10 ml-auto shrink-0">{headerAction}</span>
        ) : null}
      </div>
      {sections.length > 0 ? (
        <div className="space-y-1.5">
          {sections.map((section) => (
            <UsageWindowRow
              key={`${section.label}-${section.window.windowMinutes}`}
              section={section}
              now={now}
              unavailable={unavailable}
            />
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          {fetching ? usageStripCopy.accountFetching() : usageStripCopy.accountNoUsage()}
        </p>
      )}
    </Card>
  )
}

// Why: the card body now switches accounts, so the full switcher (system default, add/re-auth) hides behind this.
export const ClaudeAccountMenuButton = ({
  provider
}: {
  provider: UsageProvider
}): React.JSX.Element => (
  <ClaudeSwitcherMenu
    claude={provider}
    compact={false}
    iconOnly={false}
    triggerClassName="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    triggerContent={<ChevronDown className="size-3.5" aria-hidden="true" />}
  />
)

export const ProviderCardMenu = ({
  provider,
  card
}: {
  provider: UsageProvider
  card: React.ReactNode
}): React.JSX.Element => {
  if (provider.provider === 'claude') {
    return (
      <ClaudeSwitcherMenu
        claude={provider}
        compact={false}
        iconOnly={false}
        triggerContent={card}
      />
    )
  }
  if (provider.provider === 'codex') {
    return (
      <CodexSwitcherMenu codex={provider} compact={false} iconOnly={false} triggerContent={card} />
    )
  }
  return (
    <ProviderDetailsMenu
      provider={provider}
      compact={false}
      iconOnly={false}
      triggerContent={card}
      ariaLabel={translate(
        'auto.components.status.bar.UsageRosterPanel.openDetails',
        'Open usage details'
      )}
    />
  )
}
