import type { AgentLaunchPreferences } from '../../../../../../shared/agent-session-host-authority'
import { parsePaneKey } from '../../../../../../shared/stable-pane-id'
import type { TuiAgent } from '../../../../../../shared/tui-agent'
import type { OrcaRuntimeService } from '../../../../orca-runtime'
import type { WorkerEffect } from './worker-topology'

export type WorkerTabPlacementSource = {
  task: { id: string; spec?: string | null }
  taskTitle?: string
  /** Dispatching agent's pane key; its tab group hosts the worker tab. */
  coordinatorPane: string | null
}

function workerTabPlacement(source: WorkerTabPlacementSource): {
  title: string
  anchorTabId?: string
} {
  const firstSpecLine = source.task.spec?.split('\n').find((line) => line.trim())
  const title = (source.taskTitle ?? firstSpecLine ?? '').trim().slice(0, 40)
  const anchorTabId = source.coordinatorPane ? parsePaneKey(source.coordinatorPane)?.tabId : null
  return { title: title || `worker-${source.task.id}`, ...(anchorTabId ? { anchorTabId } : {}) }
}

export async function createExistingWorktreeWorkerTerminal(args: {
  runtime: OrcaRuntimeService
  worktreeId: string
  agent: TuiAgent
  launchPreferences?: AgentLaunchPreferences
  placement: WorkerTabPlacementSource
  effects: WorkerEffect[]
}): Promise<{ handle: string; warning?: string }> {
  const terminal = await args.runtime.createTerminal(`id:${args.worktreeId}`, {
    // Why: the agent id is not a shell command — `cursor` resolves to the Cursor
    // desktop app while its CLI is `cursor-agent`. Let the runtime build the
    // configured launcher instead of executing the raw id.
    startupAgent: args.agent,
    ...(args.launchPreferences ? { launchPreferences: args.launchPreferences } : {}),
    ...workerTabPlacement(args.placement),
    // Why: dispatching a worker is background work; it must not pull the sidebar
    // to the worker's workspace while the user is reading somewhere else.
    surfaceOwner: false
  })
  args.effects.push({
    kind: 'terminal',
    role: 'agent',
    action: 'created',
    id: terminal.handle,
    surface: terminal.surface,
    warning: terminal.warning
  })
  return { handle: terminal.handle, warning: terminal.warning }
}
