import type { Store } from '../persistence'
import {
  getSelectedClaudeAccountIdForTarget,
  normalizeClaudeAccountSelectionTarget,
  type ClaudeAccountSelectionTarget
} from './runtime-selection'
import { ClaudeRuntimeAuthSync } from './runtime-auth/runtime-auth-sync'
import type {
  ClaudeLaunchOptions,
  ClaudePinnedLaunchFallback,
  ClaudeRuntimeAuthPreparation
} from './runtime-auth/runtime-auth-types'

export type {
  ClaudeLaunchOptions,
  ClaudePinnedLaunchFallback,
  ClaudeRuntimeAuthPreparation
} from './runtime-auth/runtime-auth-types'

export class ClaudeRuntimeAuthService extends ClaudeRuntimeAuthSync {
  constructor(store: Store) {
    super(store)
    this.initializeLastSyncedState()
    void this.safeSyncForCurrentSelection()
  }

  async prepareForClaudeLaunch(
    target?: ClaudeAccountSelectionTarget,
    options: ClaudeLaunchOptions = {}
  ): Promise<ClaudeRuntimeAuthPreparation> {
    const effectiveTarget = target ?? this.getDefaultAccountSelectionTarget()
    if (
      options.pinnedAccountId &&
      this.isHostDefaultAccount(effectiveTarget, options.pinnedAccountId)
    ) {
      // Why: the default account's token lives in the shared runtime dir; a tab on its managed dir too would hold a second copy.
      await this.syncForCurrentSelection(effectiveTarget)
      if (this.lastSyncedAccountId === options.pinnedAccountId) {
        return { ...this.getPreparation(effectiveTarget), pinnedAccountId: options.pinnedAccountId }
      }
    }
    const pinned = options.pinnedAccountId
      ? await this.preparePinnedLaunch(effectiveTarget, options.pinnedAccountId)
      : null
    if (pinned && 'configDir' in pinned) {
      return pinned
    }
    await this.syncForCurrentSelection(effectiveTarget)
    const preparation = this.getPreparation(effectiveTarget)
    return pinned ? { ...preparation, pinnedFallback: pinned.fallback } : preparation
  }

  private isHostDefaultAccount(target: ClaudeAccountSelectionTarget, accountId: string): boolean {
    const normalized = normalizeClaudeAccountSelectionTarget(this.resolveWslDefaultTarget(target))
    return (
      process.platform !== 'darwin' &&
      normalized.runtime === 'host' &&
      getSelectedClaudeAccountIdForTarget(this.store.getSettings(), normalized) === accountId
    )
  }

  /** The account's own managed dir when a pinned host launch can use it; null on any pinned-launch fallback. */
  async resolvePinnedConfigDir(accountId: string): Promise<string | null> {
    const pinned = await this.preparePinnedLaunch({ runtime: 'host' }, accountId)
    return 'configDir' in pinned ? pinned.configDir : null
  }

  // Why: a pinned launch reads the account's own managed dir directly, so it must not touch the
  // shared runtime dir, lastSyncedAccountId, or the active selection that syncForCurrentSelection owns.
  private async preparePinnedLaunch(
    target: ClaudeAccountSelectionTarget,
    accountId: string
  ): Promise<ClaudeRuntimeAuthPreparation | { fallback: ClaudePinnedLaunchFallback }> {
    const runtime = normalizeClaudeAccountSelectionTarget(
      this.resolveWslDefaultTarget(target)
    ).runtime
    // ponytail: v1 is file-based credentials only; macOS keychain scoping and WSL need their own path.
    if (process.platform === 'darwin' || runtime === 'wsl') {
      return { fallback: 'unsupported-runtime' }
    }
    const account = this.getActiveAccount(this.store.getSettings().claudeManagedAccounts, accountId)
    if (!account) {
      return { fallback: 'account-missing' }
    }
    if (account.managedAuthRuntime === 'wsl') {
      return { fallback: 'unsupported-runtime' }
    }
    const managedAuthPath = await this.getOwnedManagedAuthPath(account)
    const credentialsJson = managedAuthPath ? await this.readManagedCredentials(account) : null
    if (
      !managedAuthPath ||
      !credentialsJson ||
      !this.isValidCredentialsJsonObject(credentialsJson)
    ) {
      return { fallback: 'auth-unavailable' }
    }
    return {
      configDir: managedAuthPath,
      runtime: 'host',
      wslDistro: null,
      wslLinuxConfigDir: null,
      envPatch: { CLAUDE_CONFIG_DIR: managedAuthPath },
      stripAuthEnv: true,
      provenance: `managed:${account.id}:pinned`,
      pinnedAccountId: account.id
    }
  }

  async prepareForRateLimitFetch(
    target?: ClaudeAccountSelectionTarget
  ): Promise<ClaudeRuntimeAuthPreparation> {
    const effectiveTarget = target ?? this.getDefaultAccountSelectionTarget()
    await this.syncForCurrentSelection(effectiveTarget)
    return this.getPreparation(effectiveTarget)
  }

  async syncForCurrentSelection(target?: ClaudeAccountSelectionTarget): Promise<void> {
    await this.serializeMutation(() =>
      this.doSyncForCurrentSelection(target ?? this.getDefaultAccountSelectionTarget())
    )
  }

  async forceMaterializeCurrentSelectionForRollback(): Promise<void> {
    await this.serializeMutation(async () => {
      const settings = this.store.getSettings()
      if (!settings.activeClaudeManagedAccountId) {
        const previousAccount = this.getActiveAccount(
          settings.claudeManagedAccounts,
          this.lastSyncedAccountId
        )
        await this.restoreSystemDefaultSnapshot(
          previousAccount ? await this.readManagedCredentials(previousAccount) : null,
          previousAccount ? await this.readManagedOauthAccount(previousAccount) : undefined
        )
        this.lastSyncedAccountId = null
        return
      }
      await this.doSyncForCurrentSelection()
    })
  }

  getRuntimeConfigDir(target?: ClaudeAccountSelectionTarget): string {
    return this.getPreparation(target).configDir
  }

  private initializeLastSyncedState(): void {
    const settings = this.store.getSettings()
    this.lastSyncedAccountId = getSelectedClaudeAccountIdForTarget(settings, { runtime: 'host' })
  }

  private async safeSyncForCurrentSelection(): Promise<void> {
    try {
      await this.syncForCurrentSelection()
    } catch (error) {
      console.warn('[claude-runtime-auth] Failed to sync runtime auth state:', error)
    }
  }

  private serializeMutation<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.mutationQueue.then(fn, fn)
    this.mutationQueue = next.catch(() => {})
    return next
  }

  // Why: re-auth/add-account write fresh managed tokens; skip the next read-back so stale runtime tokens can't overwrite them.
  clearLastWrittenCredentialsJson(
    accountId = this.store.getSettings().activeClaudeManagedAccountId
  ): void {
    if (accountId === this.store.getSettings().activeClaudeManagedAccountId) {
      this.lastWrittenCredentialsJson = null
    }
    this.skipNextReadBackForAccountId = accountId
  }
}
