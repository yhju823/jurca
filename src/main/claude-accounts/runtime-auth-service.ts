import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { getAppEnvironment } from '../../shared/app-environment'
import { toWindowsWslPath } from '../../shared/wsl-paths'
import { resolveLocalAccountRuntimeTarget } from '../../shared/local-account-runtime'
import type { Store } from '../persistence'
import { isWslDistroRunning } from '../wsl-background-distro-gate'
import { getDefaultWslDistro, getWslHome } from '../wsl'
import { ClaudeProfileRouter } from './claude-profile-router'
import { ClaudeWslProfileRouter } from './claude-profile-wsl-router'
import {
  installClaudeObservedConfigDirs,
  installClaudeProfileRouter,
  installClaudeWslProfileRouter
} from './claude-profile-installed-router'
import { ClaudeObservedConfigDirs } from './claude-observed-config-dirs'
import { mirrorUserClaudeSettingsIntoConfigDir } from './claude-account-user-settings-mirror'
import { claudeStateFile, readClaudeFolderLogin } from './claude-account-folder'
import { claudeProfileMarkerPath, describeClaudeProfile } from './claude-profile-paths'
import type { ClaudeAccountSelectionTarget } from './runtime-selection'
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

/** `readPath` exposes a guest configDir to the host through UNC on WSL. */
export type ClaudeAccountFolder = { configDir: string; readPath: string }

export class ClaudeRuntimeAuthService {
  readonly router: ClaudeProfileRouter
  private readonly wslRouter?: ClaudeWslProfileRouter
  private readonly dataRoot = getAppEnvironment().getPath('userData')
  private mutationQueue: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly store: Pick<Store, 'getSettings'>,
    private readonly isDistroRunning: (distro: string) => Promise<boolean> = isWslDistroRunning
  ) {
    const args = { getSettings: () => store.getSettings(), dataRoot: this.dataRoot }
    this.router = new ClaudeProfileRouter(args)
    installClaudeProfileRouter(this.router)
    installClaudeObservedConfigDirs(
      new ClaudeObservedConfigDirs(join(this.dataRoot, 'claude-observed-config-dirs.json'), () =>
        store.getSettings()
      )
    )
    this.wslRouter = process.platform === 'win32' ? new ClaudeWslProfileRouter(args) : undefined
    installClaudeWslProfileRouter(this.wslRouter)
    void this.publishAll().catch((error: unknown) => {
      console.warn('[claude-runtime-auth] Failed to publish the Claude account selection:', error)
    })
  }

  async prepareForClaudeLaunch(
    target?: ClaudeAccountSelectionTarget,
    options: ClaudeLaunchOptions = {}
  ): Promise<ClaudeRuntimeAuthPreparation> {
    const wsl = this.wslRouteFor(target)
    const launch = (): Promise<ClaudeRuntimeAuthPreparation> =>
      wsl ? wsl.router.prepareLaunch(wsl.distro) : this.router.prepareLaunch()
    if (!options.pinnedAccountId) {
      return launch()
    }
    const pinned = wsl
      ? { fallback: 'unsupported-runtime' as const }
      : await this.preparePinnedLaunch(options.pinnedAccountId)
    if ('configDir' in pinned) {
      return pinned
    }
    return { ...(await launch()), pinnedFallback: pinned.fallback }
  }

  /** The account's own dir when a pinned host launch can use it; null on any fallback. */
  async resolvePinnedConfigDir(accountId: string): Promise<string | null> {
    const pinned = await this.preparePinnedLaunch(accountId)
    return 'configDir' in pinned ? pinned.configDir : null
  }

  // Why: a pinned launch reads the account's own dir, leaving the routed pointer and selection alone.
  private async preparePinnedLaunch(
    accountId: string
  ): Promise<ClaudeRuntimeAuthPreparation | { fallback: ClaudePinnedLaunchFallback }> {
    // ponytail: macOS keychain scoping needs its own path; WSL accounts are not pinned yet.
    if (process.platform === 'darwin') {
      return { fallback: 'unsupported-runtime' }
    }
    const account = this.store
      .getSettings()
      .claudeManagedAccounts.find(({ id }) => id === accountId)
    if (!account) {
      return { fallback: 'account-missing' }
    }
    if (account.managedAuthRuntime === 'wsl') {
      return { fallback: 'unsupported-runtime' }
    }
    // Why: a login shared with ~/.claude has no own folder; run it on System default instead of the active account.
    if (this.router.coveredBySystemDefault(accountId)) {
      return {
        configDir: this.router.systemDefaultHome(),
        runtime: 'host',
        wslDistro: null,
        wslLinuxConfigDir: null,
        envPatch: {},
        provenance: `system:${accountId}:pinned`,
        launchedAccountId: accountId,
        pinnedAccountId: accountId,
        systemDefault: true
      }
    }
    const home = this.router.accountHome(accountId)
    if (!readClaudeFolderLogin(claudeStateFile(home))) {
      return { fallback: 'auth-unavailable' }
    }
    const profile = describeClaudeProfile(this.dataRoot, accountId, {
      executionHostId: 'local',
      runtime: 'host'
    })
    // A missing marker means the folder was never set up for launches.
    if (!existsSync(claudeProfileMarkerPath(profile))) {
      await this.router.prepareAccount(accountId).catch(() => null)
      if (!existsSync(claudeProfileMarkerPath(profile))) {
        return { fallback: 'auth-unavailable' }
      }
    }
    await mirrorUserClaudeSettingsIntoConfigDir(home)
    return {
      configDir: home,
      runtime: 'host',
      wslDistro: null,
      wslLinuxConfigDir: null,
      envPatch: { CLAUDE_CONFIG_DIR: home },
      provenance: `managed:${accountId}:pinned`,
      launchedAccountId: accountId,
      pinnedAccountId: accountId
    }
  }

  async prepareForRateLimitFetch(
    target?: ClaudeAccountSelectionTarget
  ): Promise<ClaudeRuntimeAuthPreparation> {
    const wsl = this.wslRouteFor(target)
    // Background quota polls must not boot stopped distros.
    if (wsl && !(await this.isDistroRunning(wsl.distro))) {
      return {
        configDir: '',
        envPatch: {},
        provenance: 'profile:unavailable',
        usageError: `WSL distro ${wsl.distro} is not running.`
      }
    }
    try {
      return await (wsl ? wsl.router.preparation(wsl.distro) : this.router.preparation())
    } catch (error) {
      // An unavailable account must not interrupt polling other providers.
      return {
        configDir: '',
        envPatch: {},
        provenance: 'profile:unavailable',
        usageError: error instanceof Error ? error.message : String(error)
      }
    }
  }

  async syncForCurrentSelection(target?: ClaudeAccountSelectionTarget): Promise<void> {
    await this.serializeMutation(async () => {
      const wsl = this.wslRouteFor(target)
      if (wsl) {
        await this.publishWsl(wsl.router, wsl.distro)
      } else {
        this.router.publish()
      }
    })
  }

  /** Startup and rollback must not boot stopped distros. */
  async publishAll(): Promise<void> {
    await this.serializeMutation(async () => {
      this.router.publish()
      const router = this.wslRouter
      if (router) {
        const distros = await router.runningDistros()
        await Promise.all(distros.map((distro) => this.publishWsl(router, distro)))
      }
    })
  }

  async prepareAccountFolder(
    accountId: string,
    target: ClaudeAccountSelectionTarget
  ): Promise<ClaudeAccountFolder> {
    const wsl = this.wslRouteFor(target)
    if (!wsl) {
      const home = await this.router.prepareAccount(accountId)
      return { configDir: home, readPath: home }
    }
    const home = await wsl.router.prepareAccount(wsl.distro, accountId)
    return { configDir: home, readPath: toWindowsWslPath(home, wsl.distro) }
  }

  async removeAccountFolder(
    accountId: string,
    target: ClaudeAccountSelectionTarget
  ): Promise<void> {
    const wsl = this.wslRouteFor(target)
    if (!wsl) {
      await this.router.removeAccount(accountId)
      return
    }
    // Deleted distros must not block account removal.
    await wsl.router.removeAccount(wsl.distro, accountId).catch((error: unknown) => {
      console.warn(
        `[claude-profile] Could not delete the Claude account folder in WSL ${wsl.distro}:`,
        error
      )
    })
  }

  /** Install skills and plugins in System default so accounts can share them. */
  getRuntimeConfigDir(target?: ClaudeAccountSelectionTarget): string {
    const effective = this.resolveTarget(target)
    const home =
      effective.runtime === 'wsl' && effective.wslDistro ? getWslHome(effective.wslDistro) : null
    return home ? join(home, '.claude') : this.router.systemDefaultHome()
  }

  // Guest failures must not block account removal; a later selection or startup retries publication.
  private async publishWsl(router: ClaudeWslProfileRouter, distro: string): Promise<void> {
    await router.publish(distro).catch((error: unknown) => {
      console.warn(`[claude-profile] Could not update the Claude account in WSL ${distro}:`, error)
    })
  }

  private wslRouteFor(
    target?: ClaudeAccountSelectionTarget
  ): { router: ClaudeWslProfileRouter; distro: string } | null {
    const effective = this.resolveTarget(target)
    const distro = effective.runtime === 'wsl' ? effective.wslDistro?.trim() : null
    return this.wslRouter && distro ? { router: this.wslRouter, distro } : null
  }

  /** An unspecified WSL distro uses the default, matching Claude launches. */
  private resolveTarget(target?: ClaudeAccountSelectionTarget): ClaudeAccountSelectionTarget {
    const effective =
      target ??
      // Ignore stale cross-platform WSL pins outside Windows.
      (process.platform === 'win32'
        ? resolveLocalAccountRuntimeTarget(this.store.getSettings())
        : { runtime: 'host' as const })
    if (effective.runtime !== 'wsl' || effective.wslDistro?.trim()) {
      return effective
    }
    const defaultDistro = getDefaultWslDistro()
    return defaultDistro ? { runtime: 'wsl', wslDistro: defaultDistro } : effective
  }

  private serializeMutation<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.mutationQueue.then(fn, fn)
    this.mutationQueue = next.catch(() => {})
    return next
  }
}
