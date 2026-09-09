import React from 'react'
import { useAppStore } from '@/store'
import { AgentStateDot } from '@/components/AgentStateDot'
import { formatAgentTypeLabel } from '@/lib/agent-status'
import { officeVocabulary } from '@/components/headquarters/office-vocabulary'
import { ProviderIcon } from '@/components/status-bar/tooltip'
import { useWorktreeAgentRows } from './useWorktreeAgentRows'

const SidebarAgentIdentityCard = (): React.JSX.Element | null => {
  const activeWorktreeId = useAppStore((s) => s.activeWorktreeId)
  const selectedRoom = useAppStore((s) => {
    if (!activeWorktreeId) {
      return null
    }
    return (
      s.getKnownWorktreeById(activeWorktreeId) ??
      Object.values(s.worktreesByRepo)
        .flat()
        .find((worktree) => worktree.id === activeWorktreeId) ??
      s.folderWorkspaces.find(
        (folder) => folder.id === activeWorktreeId || `folder:${folder.id}` === activeWorktreeId
      ) ??
      null
    )
  })
  const rows = useWorktreeAgentRows(activeWorktreeId ?? '', selectedRoom !== null)
  if (!selectedRoom || rows.length === 0) {
    return null
  }

  const lead = rows.find((row) => row.lineage?.depth !== 1) ?? rows[0]
  const teamMemberCount = rows.filter((row) => row.lineage?.depth === 1).length
  const providerName = formatAgentTypeLabel(lead.agentType)
  const roomName = 'displayName' in selectedRoom ? selectedRoom.displayName : selectedRoom.name

  return (
    <div className="mx-2 mb-1 rounded-lg border border-border/70 bg-card/70 px-2.5 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-secondary-foreground">
          <ProviderIcon provider={lead.agentType} />
        </span>
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold text-foreground">
            {officeVocabulary.agent(providerName)}
          </div>
          <div className="truncate text-[11px] text-muted-foreground">{roomName}</div>
        </div>
      </div>
      <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <AgentStateDot state={lead.state} size="sm" title={null} />
        <span>{officeVocabulary.state(lead.state)}</span>
        {teamMemberCount > 0 ? (
          <span>· {officeVocabulary.workerCount(teamMemberCount)}</span>
        ) : null}
      </div>
    </div>
  )
}

export default SidebarAgentIdentityCard
