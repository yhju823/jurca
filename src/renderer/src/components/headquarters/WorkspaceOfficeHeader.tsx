import React from 'react'
import { useActiveWorktree, useRepoById } from '@/store/selectors'
import { useWorktreeAgentRows } from '@/components/sidebar/useWorktreeAgentRows'
import { AgentStateDot } from '@/components/AgentStateDot'
import { ProviderIcon } from '@/components/status-bar/tooltip'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatAgentTypeLabel } from '@/lib/agent-status'
import { officeVocabulary } from './office-vocabulary'

export function WorkspaceOfficeHeader(): React.JSX.Element | null {
  const worktree = useActiveWorktree()
  const repo = useRepoById(worktree?.repoId ?? null)
  const agents = useWorktreeAgentRows(worktree?.id ?? '', Boolean(worktree))
  if (!worktree) {
    return null
  }
  const leadCount = agents.filter((agent) => agent.lineage?.depth !== 1).length
  const memberCount = agents.length - leadCount
  const visibleAgents = agents.slice(0, 4)

  return (
    <div className="flex min-h-8 shrink-0 items-center justify-between gap-3 border-b border-border/70 bg-background px-3 py-1.5">
      <div
        className="min-w-0 truncate font-mono text-[11px] text-muted-foreground"
        title={worktree.path}
      >
        {repo?.displayName ? `${repo.displayName} / ` : null}
        {worktree.path}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {agents.length > 0 ? (
          <>
            <div className="flex items-center -space-x-1.5">
              {visibleAgents.map((agent) => {
                const role = agent.lineage?.depth === 1 ? 'member' : 'lead'
                const provider = formatAgentTypeLabel(agent.agentType)
                return (
                  <Tooltip key={agent.paneKey}>
                    <TooltipTrigger asChild>
                      <span
                        className="relative inline-flex size-6 items-center justify-center rounded-md border-2 border-background bg-muted text-muted-foreground"
                        aria-label={`${officeVocabulary.participantRole(role)} · ${provider} · ${officeVocabulary.state(agent.state)}`}
                      >
                        <ProviderIcon provider={String(agent.agentType)} />
                        <AgentStateDot
                          state={agent.state}
                          size="sm"
                          title={null}
                          className="absolute"
                        />
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      {`${officeVocabulary.participantRole(role)} · ${provider} · ${officeVocabulary.state(agent.state)}`}
                    </TooltipContent>
                  </Tooltip>
                )
              })}
              {agents.length > visibleAgents.length ? (
                <span className="inline-flex size-6 items-center justify-center rounded-md border-2 border-background bg-muted text-[10px] font-semibold text-muted-foreground">
                  +{agents.length - visibleAgents.length}
                </span>
              ) : null}
            </div>
            <span className="text-[10px] font-medium text-muted-foreground">
              {officeVocabulary.participantSummary(leadCount, memberCount)}
            </span>
          </>
        ) : null}
        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {officeVocabulary.session()}
        </span>
      </div>
    </div>
  )
}
