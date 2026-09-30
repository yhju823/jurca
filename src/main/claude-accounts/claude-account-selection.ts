import type {
  ClaudeManagedAccount,
  ClaudeManagedAccountSummary,
  ClaudeRateLimitAccountsState
} from '../../shared/managed-account-types'
import type { Store } from '../persistence'
import type { RateLimitService } from '../rate-limits/service'
import { activeStructuredAgentSessionTurnId } from '../../shared/structured-agent-session-projection'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/structured-agent-session-registry'
import { findClaudeManagedAccountIdByHome } from '../native-chat/claude-structured-managed-account-support'
import {
  beginClaudeAuthSwitch,
  endClaudeAuthSwitch,
  isClaudeAccountHeldByPinnedPty,
  noteClaudeAccountLeavingDefault
} from './live-pty-gate'
import type { ClaudeRuntimeAuthService } from './runtime-auth-service'
import {
  getClaudeSelectionTargetForAccount,
  getSelectedClaudeAccountIdForTarget,
  normalizeClaudeAccountSelectionTarget,
  normalizeClaudeRuntimeSelection,
  pruneInvalidClaudeRuntimeSelection,
  removeClaudeAccountIdFromSelection,
  setSelectedClaudeAccountIdForTarget,
  type ClaudeAccountSelectionTarget
} from './runtime-selection'

export class ClaudeAccountSelection {
  constructor(
    private readonly store: Store,
    private readonly rateLimits: RateLimitService,
    private readonly runtimeAuth: ClaudeRuntimeAuthService,
    private readonly removeManagedAuth: (accountId: string, path: string) => Promise<void>
  ) {}

  list(): ClaudeRateLimitAccountsState {
    this.normalizeActiveSelection()
    return this.snapshot()
  }

  async remove(accountId: string): Promise<ClaudeRateLimitAccountsState> {
    const account = this.requireAccount(accountId)
    const settings = this.store.getSettings()
    const nextAccounts = settings.claudeManagedAccounts.filter((entry) => entry.id !== accountId)
    const nextSelection = removeClaudeAccountIdFromSelection(
      normalizeClaudeRuntimeSelection(settings),
      accountId
    )
    const nextActiveId =
      settings.activeClaudeManagedAccountId === accountId ? null : nextSelection.host
    const target = getClaudeSelectionTargetForAccount(account)
    const wasSelected = getSelectedClaudeAccountIdForTarget(settings, target) === accountId
    try {
      if (wasSelected) {
        this.store.updateSettings({
          activeClaudeManagedAccountId: nextActiveId,
          activeClaudeManagedAccountIdsByRuntime: nextSelection
        })
        await this.syncRuntimeAuth(target)
        this.store.updateSettings({ claudeManagedAccounts: nextAccounts })
      } else {
        this.store.updateSettings({
          claudeManagedAccounts: nextAccounts,
          activeClaudeManagedAccountId: nextActiveId,
          activeClaudeManagedAccountIdsByRuntime: nextSelection
        })
        await this.syncRuntimeAuth(target)
      }
      await this.removeManagedAuth(accountId, account.managedAuthPath)
      this.rateLimits.evictInactiveClaudeCache(accountId)
      await this.rateLimits.refreshForClaudeAccountChange(
        wasSelected ? accountId : undefined,
        target
      )
      return this.snapshot()
    } catch (error) {
      this.restoreSettings(settings)
      await this.runtimeAuth.forceMaterializeCurrentSelectionForRollback()
      throw error
    }
  }

  async select(
    accountId: string | null,
    target?: ClaudeAccountSelectionTarget
  ): Promise<ClaudeRateLimitAccountsState> {
    let effectiveTarget = target
    if (accountId !== null) {
      const account = this.requireAccount(accountId)
      const accountTarget = getClaudeSelectionTargetForAccount(account)
      const requestedTarget = normalizeClaudeAccountSelectionTarget(target ?? accountTarget)
      const normalizedAccountTarget = normalizeClaudeAccountSelectionTarget(accountTarget)
      if (
        requestedTarget.runtime !== normalizedAccountTarget.runtime ||
        (requestedTarget.wslDistro !== null &&
          requestedTarget.wslDistro !== normalizedAccountTarget.wslDistro)
      ) {
        throw new Error('That Claude account belongs to a different runtime.')
      }
      effectiveTarget = accountTarget
    }
    const previousSettings = this.store.getSettings()
    const outgoingAccountId = getSelectedClaudeAccountIdForTarget(previousSettings, effectiveTarget)
    const nextSelection = setSelectedClaudeAccountIdForTarget(
      normalizeClaudeRuntimeSelection(previousSettings),
      accountId,
      effectiveTarget
    )
    let settingsUpdated = false
    try {
      // One switch window: a chat released here re-acquires only after the new default is synced.
      await this.syncRuntimeAuth(effectiveTarget, async () => {
        await this.releaseDuplicateTokenHolders(outgoingAccountId, accountId, effectiveTarget)
        if (outgoingAccountId && outgoingAccountId !== accountId) {
          noteClaudeAccountLeavingDefault(outgoingAccountId)
        }
        this.store.updateSettings({
          activeClaudeManagedAccountId:
            effectiveTarget?.runtime === 'wsl' ? nextSelection.host : accountId,
          activeClaudeManagedAccountIdsByRuntime: nextSelection
        })
        settingsUpdated = true
        await this.runtimeAuth.syncForCurrentSelection(effectiveTarget)
      })
      await this.rateLimits.refreshForClaudeAccountChange(outgoingAccountId, effectiveTarget)
      return this.snapshot()
    } catch (error) {
      if (settingsUpdated) {
        this.restoreSettings(previousSettings)
        await this.runtimeAuth.forceMaterializeCurrentSelectionForRollback()
      }
      throw error
    }
  }

  /**
   * An account-bound chat or tab runs from ~/.claude while its account is the default and from its
   * managed dir otherwise, so moving the default would leave the outgoing account's holders on a
   * runtime copy that is about to change and the incoming account's on a second copy of its token.
   * Idle chats are released and re-acquire on the right dir; anything still live refuses the switch.
   */
  private async releaseDuplicateTokenHolders(
    outgoingAccountId: string | null,
    incomingAccountId: string | null,
    target?: ClaudeAccountSelectionTarget
  ): Promise<void> {
    if (
      process.platform === 'darwin' ||
      outgoingAccountId === incomingAccountId ||
      normalizeClaudeAccountSelectionTarget(target ?? { runtime: 'host' }).runtime !== 'host'
    ) {
      return
    }
    const accountIds = [outgoingAccountId, incomingAccountId].filter(
      (id): id is string => id !== null
    )
    const accounts = this.store.getSettings().claudeManagedAccounts
    const host = getStructuredAgentSessionHost()
    for (const tab of host?.listSessionTabs() ?? []) {
      const record = tab.agent === 'claude' ? host!.deps.store.getRecord(tab.sessionId) : null
      const accountId = record
        ? findClaudeManagedAccountIdByHome(accounts, record.accountHome.path)
        : null
      if (
        accountId &&
        accountIds.includes(accountId) &&
        activeStructuredAgentSessionTurnId(host!.journalSnapshot(tab.sessionId).items) === null
      ) {
        await host!.close(tab.sessionId)
      }
    }
    const held = accounts.filter(
      (account) => accountIds.includes(account.id) && isClaudeAccountHeldByPinnedPty(account.id)
    )
    if (held.length > 0) {
      throw new Error(
        `Close the running Claude chats and terminal tabs using ${held.map((account) => account.email).join(', ')} before switching the default account.`
      )
    }
  }

  snapshot(): ClaudeRateLimitAccountsState {
    const settings = this.store.getSettings()
    return {
      accounts: settings.claudeManagedAccounts
        .map(toClaudeAccountSummary)
        .sort((a, b) => b.updatedAt - a.updatedAt),
      activeAccountId: normalizeClaudeRuntimeSelection(settings).host,
      activeAccountIdsByRuntime: normalizeClaudeRuntimeSelection(settings)
    }
  }

  requireAccount(accountId: string): ClaudeManagedAccount {
    const account = this.store
      .getSettings()
      .claudeManagedAccounts.find((entry) => entry.id === accountId)
    if (!account) {
      throw new Error('That Claude account no longer exists.')
    }
    return account
  }

  restoreSettings(settings: ReturnType<Store['getSettings']>): void {
    this.store.updateSettings({
      claudeManagedAccounts: settings.claudeManagedAccounts,
      activeClaudeManagedAccountId: settings.activeClaudeManagedAccountId,
      activeClaudeManagedAccountIdsByRuntime: settings.activeClaudeManagedAccountIdsByRuntime
    })
  }

  async syncRuntimeAuth(
    target?: ClaudeAccountSelectionTarget,
    operation?: () => Promise<void>
  ): Promise<void> {
    beginClaudeAuthSwitch()
    try {
      await (operation ? operation() : this.runtimeAuth.syncForCurrentSelection(target))
    } finally {
      endClaudeAuthSwitch()
    }
  }

  private normalizeActiveSelection(): void {
    const settings = this.store.getSettings()
    const currentSelection = normalizeClaudeRuntimeSelection(settings)
    const nextSelection = pruneInvalidClaudeRuntimeSelection(
      currentSelection,
      settings.claudeManagedAccounts
    )
    if (
      nextSelection.host !== settings.activeClaudeManagedAccountId ||
      JSON.stringify(nextSelection) !== JSON.stringify(currentSelection)
    ) {
      this.store.updateSettings({
        activeClaudeManagedAccountId: nextSelection.host,
        activeClaudeManagedAccountIdsByRuntime: nextSelection
      })
    }
  }
}

function toClaudeAccountSummary(account: ClaudeManagedAccount): ClaudeManagedAccountSummary {
  return {
    id: account.id,
    email: account.email,
    managedAuthRuntime: account.managedAuthRuntime ?? 'host',
    wslDistro: account.wslDistro ?? null,
    authMethod: account.authMethod ?? 'unknown',
    organizationUuid: account.organizationUuid ?? null,
    organizationName: account.organizationName ?? null,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
    lastAuthenticatedAt: account.lastAuthenticatedAt
  }
}
