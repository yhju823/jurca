import { UserRound } from 'lucide-react'
import {
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import { useAppStore } from '../../store'
import { findTabAndWorktree } from '../../store/slices/tab-group-state'
import { TAB_CONTEXT_SUBMENU_CONTENT_CLASS } from './tab-context-menu-sizing'

export function ClaudeAccountPinMenuSection({
  unifiedTabId
}: {
  unifiedTabId: string
}): React.JSX.Element | null {
  const accounts = useAppStore((state) => state.settings?.claudeManagedAccounts)
  const pinnedAccountId = useAppStore(
    (state) => findTabAndWorktree(state.unifiedTabsByWorktree, unifiedTabId)?.tab.claudeAccountId
  )
  const setTabClaudeAccount = useAppStore((state) => state.setTabClaudeAccount)
  // Why: WSL-runtime accounts live in a distro's own auth dir; v1 pins host accounts only.
  const hostAccounts = (accounts ?? []).filter((account) => account.managedAuthRuntime !== 'wsl')
  if (hostAccounts.length === 0) {
    return null
  }
  const isMac = navigator.userAgent.includes('Mac')

  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuSub>
        <DropdownMenuSubTrigger className="[&>svg:last-child]:size-3.5">
          <UserRound className="size-3.5 shrink-0" />
          {translate(
            'components.tab.bar.ClaudeAccountPinMenuSection.claudeAccount',
            'Claude account'
          )}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className={cn('min-w-[12rem]', TAB_CONTEXT_SUBMENU_CONTENT_CLASS)}>
          <DropdownMenuCheckboxItem
            checked={!pinnedAccountId}
            onSelect={() => setTabClaudeAccount(unifiedTabId, null)}
          >
            {translate(
              'components.tab.bar.ClaudeAccountPinMenuSection.followActiveAccount',
              'Follow active account (default)'
            )}
          </DropdownMenuCheckboxItem>
          {hostAccounts.map((account) => (
            <DropdownMenuCheckboxItem
              key={account.id}
              checked={pinnedAccountId === account.id}
              onSelect={() => setTabClaudeAccount(unifiedTabId, account.id)}
            >
              {account.email}
            </DropdownMenuCheckboxItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="max-w-64 whitespace-normal text-xs font-normal text-muted-foreground">
            {translate(
              'components.tab.bar.ClaudeAccountPinMenuSection.appliesToNextLaunch',
              'Applies to the next Claude launch in this tab. Running sessions are not restarted.'
            )}
          </DropdownMenuLabel>
          {isMac ? (
            <DropdownMenuLabel className="max-w-64 whitespace-normal text-xs font-normal text-muted-foreground">
              {translate(
                'components.tab.bar.ClaudeAccountPinMenuSection.unsupportedOnMac',
                'Not supported on macOS yet — the active account is used.'
              )}
            </DropdownMenuLabel>
          ) : null}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    </>
  )
}
