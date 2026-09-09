import React, { useMemo } from 'react'
import { Gauge, ListFilter } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { useResetCountdownClock } from '@/hooks/useResetCountdownClock'
import { useAppStore } from '@/store'
import { translate } from '@/i18n/i18n'
import type {
  ProviderRateLimits,
  RateLimitState,
  RateLimitWindow
} from '../../../../shared/rate-limit-types'
import {
  clampUsedPercent,
  getDisplayedUsagePercentage
} from '../../../../shared/usage-percentage-display'
import { formatWindowLabel } from '@/lib/window-label-formatter'
import { barColor, getWindowSections, ProviderIcon } from '../status-bar/tooltip'
import {
  getVisibleUsageProvider,
  isProviderConfigured
} from '../status-bar/status-bar-provider-visibility'
import { isStatusBarItemAvailable } from '../status-bar/status-bar-agent-gating'
import { getProviderDisplayName } from '../status-bar/usage-error-copy'
import { formatPlanLabel, usageTextColorClass } from '../status-bar/usage-roster-formatting'
import { ClaudeSwitcherMenu } from '../status-bar/ClaudeSwitcherMenu'
import { CodexSwitcherMenu } from '../status-bar/CodexSwitcherMenu'
import { ProviderDetailsMenu } from '../status-bar/ProviderDetailsMenu'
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
const EMPTY_HEADQUARTERS_USAGE_PROVIDERS: readonly string[] = []

type UsageSection = { label: string; window: RateLimitWindow }
type UsageProvider = ProviderRateLimits

const usageSections = (provider: ProviderRateLimits): UsageSection[] =>
  getWindowSections(provider).flatMap((section) =>
    section.window ? [{ label: section.label, window: section.window }] : []
  )

const localizedWindowLabel = (section: UsageSection): string => {
  const fixedLabel = formatWindowLabel(section.window.windowMinutes)
  if (fixedLabel === '5h') {
    return officeVocabulary.window('5h')
  }
  if (fixedLabel === 'wk') {
    return officeVocabulary.window('wk')
  }
  if (fixedLabel === 'mo') {
    return officeVocabulary.window('mo')
  }
  return section.label
}

const progressIndicatorClass = (used: number): string => {
  const color = barColor(used)
  return color === 'bg-red-500'
    ? '[&_[data-slot=progress-indicator]]:bg-red-500'
    : color === 'bg-yellow-500'
      ? '[&_[data-slot=progress-indicator]]:bg-yellow-500'
      : '[&_[data-slot=progress-indicator]]:bg-muted-foreground/40'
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
      ? officeVocabulary.noData()
      : formatOfficeResetCountdown(section.window.resetsAt - now)
  return (
    <div className="grid min-w-0 grid-cols-[auto_auto_minmax(44px,1fr)_auto] items-center gap-2">
      <span className="truncate text-xs font-medium text-muted-foreground">
        {localizedWindowLabel(section)}
      </span>
      <span className={cn('tabular-nums text-xs font-semibold', usageTextColorClass(used))}>
        {unavailable ? officeVocabulary.unmeasurable() : `${used}%`}
      </span>
      {!unavailable ? (
        <div className="h-1 min-w-0 overflow-hidden rounded-full bg-muted">
          <div
            className={cn('h-full rounded-full', progressIndicatorClass(used))}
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

const ProviderUsageCard = ({
  provider,
  now
}: {
  provider: UsageProvider
  now: number
}): React.JSX.Element => {
  const sections = usageSections(provider)
  const plan = formatPlanLabel(provider.planType)
  const unavailable = provider.status === 'error' || provider.status === 'unavailable'
  return (
    <Card
      data-provider={provider.provider}
      className="min-w-0 flex-1 gap-2 rounded-lg border-border/70 bg-card/80 px-3 py-2 shadow-none"
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-muted-foreground">
          <ProviderIcon provider={provider.provider} />
        </span>
        <span className="min-w-0 truncate text-[13px] font-semibold text-foreground">
          {getProviderDisplayName(provider.provider)}
        </span>
        {plan ? (
          <span className="shrink-0 rounded-full bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
            {plan}
          </span>
        ) : null}
      </div>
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
    </Card>
  )
}

const ProviderCardMenu = ({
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

const ProviderPicker = ({
  providers,
  selected,
  onToggle
}: {
  providers: readonly UsageProvider[]
  selected: readonly ProviderRateLimits['provider'][]
  onToggle: (provider: ProviderRateLimits['provider']) => void
}): React.JSX.Element => (
  <TooltipProvider>
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={officeVocabulary.chooseProviders()}
              data-testid="headquarters-usage-provider-picker"
            >
              <ListFilter />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {officeVocabulary.chooseProviders()}
        </TooltipContent>
      </Tooltip>
      <PopoverContent align="end" className="w-64 p-3">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-foreground">
            {officeVocabulary.chooseProviders()}
          </p>
          <p className="text-[11px] text-muted-foreground">{officeVocabulary.providerLimit()}</p>
        </div>
        <div className="mt-3 space-y-1">
          {providers.map((provider) => {
            const checked = selected.includes(provider.provider)
            return (
              <label
                key={provider.provider}
                className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1.5 text-xs hover:bg-accent"
              >
                <Checkbox
                  checked={checked}
                  disabled={!checked && selected.length >= 3}
                  onCheckedChange={() => onToggle(provider.provider)}
                  aria-label={getProviderDisplayName(provider.provider)}
                />
                <ProviderIcon provider={provider.provider} />
                <span>{getProviderDisplayName(provider.provider)}</span>
              </label>
            )
          })}
        </div>
      </PopoverContent>
    </Popover>
  </TooltipProvider>
)

export const HeadquartersUsageStrip = (): React.JSX.Element => {
  const rateLimits = useAppStore((state) => state.rateLimits)
  const settings = useAppStore((state) => state.settings)
  const headquartersUsageProviders =
    useAppStore((state) => state.headquartersUsageProviders) ?? EMPTY_HEADQUARTERS_USAGE_PROVIDERS
  const detectedAgentIds = useAppStore((state) => state.detectedAgentIds)
  const setHeadquartersUsageProviders = useAppStore((state) => state.setHeadquartersUsageProviders)
  const providers = useMemo<UsageProvider[]>(() => {
    const usageSettings = {
      ...settings,
      antigravityUsageConfigured: isStatusBarItemAvailable('antigravity', detectedAgentIds ?? null),
      minimaxCookieConfigured: rateLimits.minimaxCookieConfigured,
      minimaxApiKeyConfigured: rateLimits.minimaxApiKeyConfigured,
      grokAuthConfigured: rateLimits.grokAuthConfigured
    }
    return PROVIDER_KEYS.flatMap((key) => {
      const provider = rateLimits[key]
      if (!provider) {
        return []
      }
      const providerId = provider.provider
      const visibleProvider = getVisibleUsageProvider(provider.provider, provider, usageSettings)
      if (
        !isProviderConfigured(visibleProvider) ||
        usageSections(visibleProvider).length === 0 ||
        (providerId !== 'minimax' &&
          providerId !== 'opencode-go' &&
          !isStatusBarItemAvailable(providerId, detectedAgentIds ?? null))
      ) {
        return []
      }
      return [visibleProvider]
    })
  }, [detectedAgentIds, rateLimits, settings])
  const selected = useMemo(() => {
    const persisted = providers.filter((provider) =>
      headquartersUsageProviders.includes(provider.provider)
    )
    return persisted.length > 0 ? persisted : providers.slice(0, 3)
  }, [headquartersUsageProviders, providers])
  const selectedIds = selected.map((provider) => provider.provider)
  const now = useResetCountdownClock(
    selected.flatMap((provider) =>
      getWindowSections(provider).map((section) => section.window?.resetsAt)
    )
  )
  const toggleProvider = (provider: ProviderRateLimits['provider']): void => {
    const nextIds = selectedIds.includes(provider)
      ? selectedIds.filter((id) => id !== provider)
      : [...selectedIds, provider].slice(-3)
    setHeadquartersUsageProviders(nextIds)
  }

  return (
    <section data-testid="headquarters-usage-strip" className="w-full space-y-2">
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <Gauge className="size-3.5 text-primary" aria-hidden="true" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {officeVocabulary.usage()}
          </h2>
        </div>
        {providers.length > 0 ? (
          <ProviderPicker providers={providers} selected={selectedIds} onToggle={toggleProvider} />
        ) : null}
      </div>
      {selected.length > 0 ? (
        <div
          className={cn(
            'grid min-w-0 gap-2',
            selected.length === 1
              ? 'grid-cols-1'
              : selected.length === 2
                ? 'grid-cols-2'
                : 'grid-cols-3'
          )}
        >
          {selected.map((provider) => (
            <ProviderCardMenu
              key={provider.provider}
              provider={provider}
              card={<ProviderUsageCard provider={provider} now={now} />}
            />
          ))}
        </div>
      ) : (
        <Card className="h-[52px] w-full justify-center gap-0 rounded-lg border-dashed border-border/70 bg-card/50 px-3 py-2.5 shadow-none">
          <p className="text-xs text-muted-foreground">{officeVocabulary.noUsage()}</p>
        </Card>
      )}
    </section>
  )
}
