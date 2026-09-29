import { isClaudeLaunchIntent, resolveClaudeAccountPinForSpawn } from './claude-account-pin-spawn'
import { recordClaudeLaunchedAccount } from './claude-launched-account'
import type { IpcPtyTransportOptions, PtyConnectResult, PtyTransport } from './pty-transport-types'

type PtyConnectOptions = Parameters<PtyTransport['connect']>[0]

/** `incarnationId` names which lifetime of the returned id this spawn owns; absent when the
 *  execution host predates the field. It is deliberately NOT on `PtyConnectResult` — only the
 *  connect handshake needs it, to fence buffered state left by an earlier owner of the same id. */
export type IpcPtySpawnResponse = PtyConnectResult & {
  isReattach?: boolean
  incarnationId?: string
}

export async function spawnIpcPty(
  transportOptions: IpcPtyTransportOptions,
  connectOptions: PtyConnectOptions,
  admittedSessionId?: string
): Promise<IpcPtySpawnResponse> {
  const {
    cwd,
    cwdFallback,
    env,
    envToDelete,
    command,
    commandDelivery,
    launchConfig,
    resumeProviderSession,
    launchToken,
    launchAgent,
    startupCommandDelivery,
    connectionId,
    worktreeId,
    tabId,
    leafId,
    shellOverride,
    projectRuntime,
    terminalColorQueryReplies,
    telemetry
  } = transportOptions
  const spawnLaunchAgent = connectOptions.launchAgent ?? launchAgent
  const spawnCommand = connectOptions.command ?? command
  const claudeAccountId =
    !connectionId && isClaudeLaunchIntent({ launchAgent: spawnLaunchAgent, command: spawnCommand })
      ? await resolveClaudeAccountPinForSpawn({ worktreeId, tabId, shellOverride, projectRuntime })
      : undefined
  const shouldSendLocalCwdFallback =
    cwdFallback === 'worktree' && !connectionId && !admittedSessionId
  // Why: main falls back to the active account when there is no pin; capture it at launch time.
  const launchedAccountId =
    claudeAccountId ??
    (!connectionId && isClaudeLaunchIntent({ launchAgent: spawnLaunchAgent, command: spawnCommand })
      ? await readActiveClaudeAccountId()
      : undefined)
  const result = (await window.api.pty.spawn({
    cols: connectOptions.cols ?? 80,
    rows: connectOptions.rows ?? 24,
    cwd,
    ...(shouldSendLocalCwdFallback ? { cwdFallback } : {}),
    env: connectOptions.env ?? env,
    ...((connectOptions.envToDelete ?? envToDelete)
      ? { envToDelete: connectOptions.envToDelete ?? envToDelete }
      : {}),
    command: connectOptions.command ?? command,
    ...((connectOptions.commandDelivery ?? commandDelivery)
      ? { commandDelivery: connectOptions.commandDelivery ?? commandDelivery }
      : {}),
    ...((connectOptions.launchConfig ?? launchConfig)
      ? { launchConfig: connectOptions.launchConfig ?? launchConfig }
      : {}),
    ...((connectOptions.resumeProviderSession ?? resumeProviderSession)
      ? { resumeProviderSession: connectOptions.resumeProviderSession ?? resumeProviderSession }
      : {}),
    ...((connectOptions.launchToken ?? launchToken)
      ? { launchToken: connectOptions.launchToken ?? launchToken }
      : {}),
    ...((connectOptions.launchAgent ?? launchAgent)
      ? { launchAgent: connectOptions.launchAgent ?? launchAgent }
      : {}),
    ...((connectOptions.startupCommandDelivery ?? startupCommandDelivery)
      ? {
          startupCommandDelivery: connectOptions.startupCommandDelivery ?? startupCommandDelivery
        }
      : {}),
    ...(connectionId ? { connectionId } : {}),
    ...(admittedSessionId ? { sessionId: admittedSessionId } : {}),
    ...(connectOptions.initiallyHidden ? { initiallyHidden: true } : {}),
    worktreeId,
    ...(tabId ? { tabId } : {}),
    ...(leafId ? { leafId } : {}),
    ...(shellOverride ? { shellOverride } : {}),
    ...(projectRuntime ? { projectRuntime } : {}),
    ...(claudeAccountId ? { claudeAccountId } : {}),
    ...(terminalColorQueryReplies ? { terminalColorQueryReplies } : {}),
    ...(telemetry ? { telemetry } : {})
  })) as IpcPtySpawnResponse
  // Why: a reattach/cold restore did not launch under the account we can see now.
  if (launchedAccountId && !result.isReattach && !result.coldRestore) {
    recordClaudeLaunchedAccount(result.id, {
      accountId: launchedAccountId,
      pinned: Boolean(claudeAccountId)
    })
  }
  return result
}

async function readActiveClaudeAccountId(): Promise<string | undefined> {
  // Why: lazy — a static store import here closes a cycle through the terminal slice's pty transport.
  const settings = (await import('@/store')).useAppStore.getState().settings
  return (
    settings?.activeClaudeManagedAccountIdsByRuntime?.host ??
    settings?.activeClaudeManagedAccountId ??
    undefined
  )
}
