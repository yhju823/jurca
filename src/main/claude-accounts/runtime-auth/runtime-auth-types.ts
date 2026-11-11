import type { ClaudeEnvPatch } from '../environment'

export type ClaudeRuntimeAuthPreparation = {
  configDir: string
  runtime?: 'host' | 'wsl'
  wslDistro?: string | null
  wslLinuxConfigDir?: string | null
  envPatch: ClaudeEnvPatch
  provenance: string
  /** Managed account this launch runs as, including a System default login that matches the selection. */
  launchedAccountId?: string
  /** Report unavailable usage without throwing out the entire polling cycle. */
  usageError?: string
  /** Account whose own dir this launch runs in, set only for a pinned launch that succeeded. */
  pinnedAccountId?: string
  /** Set when a requested pin could not be honored and the launch used the active account. */
  pinnedFallback?: ClaudePinnedLaunchFallback
  /** Launch on the System default login: strip Orca's routed CLAUDE_CONFIG_DIR and profile pointer from the inherited env. */
  systemDefault?: boolean
}

export type ClaudePinnedLaunchFallback =
  | 'account-missing'
  | 'unsupported-runtime'
  | 'auth-unavailable'

export type ClaudeLaunchOptions = {
  /** Tab-pinned managed account; overrides the globally active account for this launch only. */
  pinnedAccountId?: string | null
}
