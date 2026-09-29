import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import { useAppStore } from '../../store'
import { findTabAndWorktree } from '../../store/slices/tab-group-state'

type ManagedAccount = { id: string; email: string }

// Why: fixed theme-palette classes; a hash of the account id picks one so a color never moves.
const ACCOUNT_BADGE_COLORS = [
  { solid: 'bg-sky-500 text-white', ring: 'border-sky-500 text-sky-500' },
  { solid: 'bg-emerald-500 text-white', ring: 'border-emerald-500 text-emerald-500' },
  { solid: 'bg-violet-500 text-white', ring: 'border-violet-500 text-violet-500' },
  { solid: 'bg-rose-500 text-white', ring: 'border-rose-500 text-rose-500' },
  { solid: 'bg-orange-500 text-white', ring: 'border-orange-500 text-orange-500' },
  { solid: 'bg-teal-500 text-white', ring: 'border-teal-500 text-teal-500' }
] as const

export function claudeAccountColorIndex(accountId: string): number {
  let hash = 0
  for (const char of accountId) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  }
  return hash % ACCOUNT_BADGE_COLORS.length
}

export type ClaudeAccountBadgeModel = {
  accountId: string | null
  letter: string
  email: string | null
  pinned: boolean
}

/** The account this tab's NEXT Claude launch uses; null when the badge should be hidden. */
export function resolveClaudeAccountBadge(input: {
  accounts: readonly ManagedAccount[] | undefined
  pinnedAccountId: string | null | undefined
  activeAccountId: string | null | undefined
}): ClaudeAccountBadgeModel | null {
  const { accounts, pinnedAccountId, activeAccountId } = input
  if (!accounts || accounts.length < 2) {
    return null
  }
  const accountId = pinnedAccountId || activeAccountId || null
  if (!accountId) {
    return null
  }
  const email = accounts.find((account) => account.id === accountId)?.email ?? null
  return {
    accountId,
    email,
    letter: (email?.trim()[0] ?? '?').toUpperCase(),
    pinned: Boolean(pinnedAccountId)
  }
}

export function ClaudeAccountTabBadge({
  unifiedTabId
}: {
  unifiedTabId: string
}): React.JSX.Element | null {
  const accounts = useAppStore((s) => s.settings?.claudeManagedAccounts)
  const pinnedAccountId = useAppStore(
    (s) => findTabAndWorktree(s.unifiedTabsByWorktree, unifiedTabId)?.tab.claudeAccountId
  )
  const activeAccountId = useAppStore(
    (s) =>
      s.settings?.activeClaudeManagedAccountIdsByRuntime?.host ??
      s.settings?.activeClaudeManagedAccountId
  )
  const badge = resolveClaudeAccountBadge({ accounts, pinnedAccountId, activeAccountId })
  if (!badge) {
    return null
  }
  const unknown = badge.email === null
  const color = ACCOUNT_BADGE_COLORS[claudeAccountColorIndex(badge.accountId ?? '')]
  const email =
    badge.email ??
    translate('components.tab.bar.ClaudeAccountTabBadge.unknownAccount', 'Unknown account')
  const source = badge.pinned
    ? translate('components.tab.bar.ClaudeAccountTabBadge.pinned', 'Pinned to this tab')
    : translate('components.tab.bar.ClaudeAccountTabBadge.followsDefault', 'Following default')

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          data-testid="claude-account-tab-badge"
          data-claude-account-id={badge.accountId}
          data-claude-account-pinned={badge.pinned ? 'true' : 'false'}
          className={cn(
            'mr-1 inline-flex size-3.5 shrink-0 items-center justify-center rounded-full border text-[9px] font-semibold leading-none',
            unknown
              ? 'border-dashed border-muted-foreground text-muted-foreground'
              : badge.pinned
                ? cn(color.solid, 'border-transparent')
                : color.ring
          )}
        >
          {badge.letter}
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {email} · {source}
      </TooltipContent>
    </Tooltip>
  )
}
