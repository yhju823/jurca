import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import type { ProjectExecutionRuntimeResolution } from '../../../../shared/project-execution-runtime'
import { isWslShellOverride } from './terminal-paste-runtime'
import { getCachedUnifiedTerminalTabForWorktree } from './terminal-unified-tab-lookup'

const CLAUDE_COMMAND_PATTERN = /(^|[\s;&|('"`\\/])claude(\.cmd|\.exe)?($|[\s;&|)'"`])/i

export function isClaudeLaunchIntent(args: { launchAgent?: string; command?: string }): boolean {
  return args.launchAgent === 'claude' || CLAUDE_COMMAND_PATTERN.test(args.command ?? '')
}

/** Main only honors a pin on a Windows/Linux host; macOS and WSL fall back to the active account. */
export function isClaudePinUnsupportedRuntime(args: {
  shellOverride?: string
  projectRuntime?: ProjectExecutionRuntimeResolution
}): boolean {
  const runsInWsl =
    isWslShellOverride(args.shellOverride) ||
    (args.projectRuntime?.status === 'resolved' && args.projectRuntime.runtime.kind === 'wsl')
  return navigator.userAgent.includes('Mac') || runsInWsl
}

/**
 * The managed Claude account this tab pinned, read at spawn time so a pin change applies to the
 * next launch. Returns undefined (follow the active account) when there is no pin or it is unusable;
 * a deleted account also clears the pin. Main re-validates and is authoritative.
 */
export async function resolveClaudeAccountPinForSpawn(args: {
  worktreeId?: string
  tabId?: string
  shellOverride?: string
  projectRuntime?: ProjectExecutionRuntimeResolution
}): Promise<string | undefined> {
  if (!args.worktreeId || !args.tabId) {
    return undefined
  }
  // Why: lazy — a static store import here closes a cycle through the terminal slice's pty transport.
  const state = (await import('@/store')).useAppStore.getState()
  const tab = getCachedUnifiedTerminalTabForWorktree(
    state.unifiedTabsByWorktree,
    args.worktreeId,
    args.tabId
  )
  const pinnedAccountId = tab?.claudeAccountId
  if (!tab || !pinnedAccountId) {
    return undefined
  }
  const accounts = state.settings?.claudeManagedAccounts
  if (accounts && !accounts.some((account) => account.id === pinnedAccountId)) {
    state.setTabClaudeAccount(tab.id, null)
    toast.info(
      translate(
        'components.tab.bar.ClaudeAccountPinMenuSection.toastAccountMissing',
        'The pinned Claude account was removed. This tab now follows the active account.'
      ),
      { id: 'claude-account-pin-missing' }
    )
    return undefined
  }
  if (isClaudePinUnsupportedRuntime(args)) {
    toast.info(
      translate(
        'components.tab.bar.ClaudeAccountPinMenuSection.toastUnsupportedRuntime',
        'Per-tab Claude accounts are not supported on macOS or WSL yet. Using the active account.'
      ),
      { id: 'claude-account-pin-unsupported' }
    )
    return undefined
  }
  return pinnedAccountId
}

/** Freezes an unpinned tab to the account it launched under, so a later default switch or restart cannot move it. */
export async function persistLaunchedClaudeAccountOnTab(args: {
  worktreeId?: string
  tabId?: string
  accountId: string
  shellOverride?: string
  projectRuntime?: ProjectExecutionRuntimeResolution
}): Promise<void> {
  if (!args.worktreeId || !args.tabId || isClaudePinUnsupportedRuntime(args)) {
    return
  }
  // Why: lazy — a static store import here closes a cycle through the terminal slice's pty transport.
  const state = (await import('@/store')).useAppStore.getState()
  const tab = getCachedUnifiedTerminalTabForWorktree(
    state.unifiedTabsByWorktree,
    args.worktreeId,
    args.tabId
  )
  if (tab && !tab.claudeAccountId) {
    state.setTabClaudeAccount(tab.id, args.accountId)
  }
}
