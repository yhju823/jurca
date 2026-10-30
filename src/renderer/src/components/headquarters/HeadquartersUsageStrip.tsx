import React, { useEffect, useMemo, useState } from 'react'
import { Gauge, ListFilter, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { useResetCountdownClock } from '@/hooks/useResetCountdownClock'
import { useAppStore } from '@/store'
import { translate } from '@/i18n/i18n'
import type {
  InactiveAccountUsage,
  ProviderRateLimits,
  RateLimitState
} from '../../../../shared/rate-limit-types'
import { getWindowSections, ProviderIcon } from '../status-bar/tooltip'
import {
  getVisibleUsageProvider,
  isProviderConfigured
} from '../status-bar/status-bar-provider-visibility'
import { isStatusBarItemAvailable } from '../status-bar/status-bar-agent-gating'
import { getProviderDisplayName } from '../status-bar/usage-error-copy'
import {
  ClaudeAccountMenuButton,
  ProviderCardMenu,
  ProviderUsageCard,
  usageSections,
  type UsageProvider
} from './HeadquartersUsageCards'
import { handleClaudeAccountCardClick } from './claude-account-card-click'
import { usageStripCopy } from './usage-strip-copy'
import { cn } from '@/lib/utils'

/** Manual refresh: the periodic poll is minutes apart, so a just-spent limit can look stale. */
function UsageRefreshButton(): React.JSX.Element {
  const [refreshing, setRefreshing] = useState(false)
  const refresh = async (): Promise<void> => {
    if (refreshing) {
      return
    }
    setRefreshing(true)
    try {
      const { refreshRateLimits, fetchInactiveClaudeAccountUsage } = useAppStore.getState()
      await Promise.all([refreshRateLimits(), fetchInactiveClaudeAccountUsage()])
    } finally {
      setRefreshing(false)
    }
  }
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="size-5 text-muted-foreground hover:text-foreground"
      onClick={() => void refresh()}
      disabled={refreshing}
      title={usageStripCopy.refresh()}
      aria-label={usageStripCopy.refresh()}
      data-testid="headquarters-usage-refresh"
    >
      <RefreshCw className={cn('size-3', refreshing && 'animate-spin')} aria-hidden="true" />
    </Button>
  )
}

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
const EMPTY_INACTIVE_ACCOUNTS: readonly InactiveAccountUsage[] = []
// Main debounces and de-duplicates inactive-account fetches, so this only sets how often we ask.
const INACTIVE_CLAUDE_USAGE_REFRESH_MS = 5 * 60 * 1000

type UsageCardEntry = {
  key: string
  provider: UsageProvider | null
  accountLabel?: string
  /** Set on per-account Claude cards; null is the system default. */
  claudeAccountId?: string | null
  active?: boolean
  inactive?: boolean
  fetching?: boolean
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
              aria-label={usageStripCopy.chooseProviders()}
              data-testid="headquarters-usage-provider-picker"
            >
              <ListFilter />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {usageStripCopy.chooseProviders()}
        </TooltipContent>
      </Tooltip>
      <PopoverContent align="end" className="w-64 p-3">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-foreground">
            {usageStripCopy.chooseProviders()}
          </p>
          <p className="text-[11px] text-muted-foreground">{usageStripCopy.providerLimit()}</p>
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

export const HeadquartersUsageStrip = ({
  reserveCollapsedSidebarHeaderSpace = false
}: {
  reserveCollapsedSidebarHeaderSpace?: boolean
}): React.JSX.Element => {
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
  const inactiveClaudeAccounts =
    useAppStore((state) => state.rateLimits.inactiveClaudeAccounts) ?? EMPTY_INACTIVE_ACCOUNTS
  const fetchInactiveClaudeAccountUsage = useAppStore(
    (state) => state.fetchInactiveClaudeAccountUsage
  )
  // Why: per-account cards only make sense for local host accounts; a remote server or WSL target
  // owns a different roster, so those keep the single active-account card.
  const claudeAccountRows = useMemo(() => {
    if (
      !settings ||
      settings.activeRuntimeEnvironmentId?.trim() ||
      rateLimits.claudeTarget?.runtime === 'wsl'
    ) {
      return null
    }
    const managed = (settings.claudeManagedAccounts ?? []).filter(
      (account) => (account.managedAuthRuntime ?? 'host') !== 'wsl'
    )
    const activeId =
      settings.activeClaudeManagedAccountIdsByRuntime?.host ??
      settings.activeClaudeManagedAccountId ??
      null
    const inactive = managed.filter((account) => account.id !== activeId)
    if (inactive.length === 0) {
      return null
    }
    return {
      activeId,
      activeLabel:
        managed.find((account) => account.id === activeId)?.email ??
        translate('auto.components.status.bar.StatusBar.c676918adc', 'System default'),
      inactive: inactive.map((account) => ({ id: account.id, email: account.email }))
    }
  }, [rateLimits.claudeTarget, settings])
  // Why: the multi-account row must not depend on `selected`/`providers` surviving the generic
  // provider gate (isProviderConfigured, usage sections present) -- a mid-switch refetch can make
  // rateLimits.claude briefly null/unconfigured, and that used to make the whole card group vanish.
  useEffect(() => {
    if (!claudeAccountRows || !fetchInactiveClaudeAccountUsage) {
      return
    }
    const refresh = (): void => {
      if (!document.hidden) {
        void fetchInactiveClaudeAccountUsage()
      }
    }
    refresh()
    const timer = window.setInterval(refresh, INACTIVE_CLAUDE_USAGE_REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [claudeAccountRows, fetchInactiveClaudeAccountUsage])
  const otherSelected = useMemo(
    () => selected.filter((provider) => provider.provider !== 'claude'),
    [selected]
  )
  const cards = useMemo<UsageCardEntry[]>(() => {
    const claudeCards: UsageCardEntry[] = claudeAccountRows
      ? [
          {
            key: 'claude',
            provider: rateLimits.claude ?? null,
            accountLabel: claudeAccountRows.activeLabel,
            claudeAccountId: claudeAccountRows.activeId,
            active: true,
            fetching: !rateLimits.claude
          },
          ...claudeAccountRows.inactive.map((account): UsageCardEntry => {
            const usage = inactiveClaudeAccounts.find((entry) => entry.accountId === account.id)
            return {
              key: `claude:${account.id}`,
              provider: usage?.rateLimits ?? null,
              accountLabel: account.email,
              claudeAccountId: account.id,
              inactive: true,
              fetching: usage?.isFetching ?? false
            }
          })
        ]
      : selected
          .filter((provider) => provider.provider === 'claude')
          .map((provider) => ({ key: provider.provider, provider }))
    const others = otherSelected.map((provider) => ({ key: provider.provider, provider }))
    return [...claudeCards, ...others]
  }, [claudeAccountRows, inactiveClaudeAccounts, otherSelected, rateLimits.claude, selected])
  const now = useResetCountdownClock(
    cards.flatMap((card) =>
      card.provider
        ? getWindowSections(card.provider).map((section) => section.window?.resetsAt)
        : []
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
      <div
        className="flex items-center justify-between gap-2 px-1"
        // Why: the collapsed sidebar's floating header sits over this row's left edge; shift past it so the refresh button stays visible.
        style={
          reserveCollapsedSidebarHeaderSpace
            ? { paddingLeft: 'var(--collapsed-sidebar-header-width, 0px)' }
            : undefined
        }
      >
        <div className="flex items-center gap-2">
          <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-primary/10">
            <Gauge className="size-3 text-primary" aria-hidden="true" />
          </span>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {usageStripCopy.usage()}
          </h2>
          <UsageRefreshButton />
        </div>
        {providers.length > 0 ? (
          <ProviderPicker providers={providers} selected={selectedIds} onToggle={toggleProvider} />
        ) : null}
      </div>
      {cards.length > 0 ? (
        <div
          className={cn(
            'grid min-w-0 gap-2',
            cards.length === 1 ? 'grid-cols-1' : cards.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
          )}
        >
          {cards.map((card) =>
            card.claudeAccountId !== undefined ? (
              <ProviderUsageCard
                key={card.key}
                provider={card.provider}
                now={now}
                accountLabel={card.accountLabel}
                active={card.active}
                fetching={card.fetching}
                onSelect={() => void handleClaudeAccountCardClick(card.claudeAccountId ?? null)}
                headerAction={
                  card.active && card.provider ? (
                    <ClaudeAccountMenuButton provider={card.provider} />
                  ) : undefined
                }
              />
            ) : card.inactive || !card.provider ? (
              <ProviderUsageCard
                key={card.key}
                provider={card.provider}
                now={now}
                accountLabel={card.accountLabel}
                fetching={card.fetching}
              />
            ) : (
              <ProviderCardMenu
                key={card.key}
                provider={card.provider}
                card={<ProviderUsageCard provider={card.provider} now={now} />}
              />
            )
          )}
        </div>
      ) : (
        <Card className="h-[52px] w-full justify-center gap-0 rounded-lg border-dashed border-border/70 bg-card/50 px-3 py-2.5 shadow-none">
          <p className="text-xs text-muted-foreground">{usageStripCopy.noUsage()}</p>
        </Card>
      )}
    </section>
  )
}
