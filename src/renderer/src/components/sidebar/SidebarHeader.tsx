import React, { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '@/store'
import { translate } from '@/i18n/i18n'
import { SidebarHeaderActions } from './sidebar-header-actions'
import { Button } from '@/components/ui/button'
import { Popover, PopoverAnchor, PopoverArrow, PopoverContent } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Sparkles, Bell } from 'lucide-react'
import { cn } from '@/lib/utils'
import { officeVocabulary } from '@/components/headquarters/office-vocabulary'
import { useAgentBucketCounts } from '@/components/dashboard/useAgentBucketCounts'

type SidebarHeaderProps = {
  onWorkspaceBoardMenuOpenChange: (open: boolean) => void
  activityOptionsTarget?: React.Ref<HTMLDivElement>
}

const SidebarHeader = React.memo(function SidebarHeader({
  onWorkspaceBoardMenuOpenChange,
  activityOptionsTarget
}: SidebarHeaderProps) {
  // Subscribe this memoized header to locale changes before using translate().
  useTranslation()
  const sidebarBody = useAppStore((s) => s.sidebarBody ?? 'workspaces')
  const groupBy = useAppStore((s) => s.groupBy)
  const setSidebarBody = useAppStore((s) => s.setSidebarBody)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const agentsViewActive = sidebarBody === 'agents'
  const pendingRoomCount = useAgentBucketCounts().attention
  const agentsSidebarIntroShown = useAppStore((s) => s.settings?.agentsSidebarIntroShown === true)
  const migratedFromExperimental = useAppStore(
    (s) => s.settings?.agentsSidebarMigratedFromExperimental === true
  )
  const introTitleId = useId()
  const introDescriptionId = useId()
  // Existing users who opted into the former Experimental Agents view get one explanation.
  const introOpen = migratedFromExperimental && !agentsSidebarIntroShown
  const acknowledgeIntro = React.useCallback(() => {
    void updateSettings?.({ agentsSidebarIntroShown: true })
  }, [updateSettings])
  const worktreesByRepo = useAppStore((s) => s.worktreesByRepo)
  const agentStatusByPaneKey = useAppStore((s) => s.agentStatusByPaneKey)
  const roomCount = Object.values(worktreesByRepo ?? {}).reduce(
    (count, rows) => count + rows.length,
    0
  )
  const activeRoomCount = React.useMemo(() => {
    const activeRooms = new Set<string>()
    for (const entry of Object.values(agentStatusByPaneKey ?? {})) {
      if (entry?.state === 'working' && entry.worktreeId) {
        activeRooms.add(entry.worktreeId)
      }
    }
    return activeRooms.size
  }, [agentStatusByPaneKey])
  const roomSummary =
    roomCount > 0
      ? officeVocabulary.roomSummary(
          roomCount,
          Object.keys(agentStatusByPaneKey ?? {}).length > 0 ? activeRoomCount : undefined
        )
      : null
  const activityLabel = translate(
    agentsViewActive ? 'dashboard.sidebar.closeActivity' : 'dashboard.sidebar.openActivity',
    agentsViewActive ? 'Turn off activity view' : 'View activity'
  )

  return (
    <div className="mt-2 flex h-8 min-w-0 items-center justify-between gap-1.5 px-2">
      <div className="flex min-w-0 items-center gap-1">
        <div className="min-w-0 pl-2">
          <span
            className="block truncate text-xs font-semibold text-muted-foreground/80"
            data-sidebar-section-title={groupBy === 'repo' ? 'projects' : 'workspaces'}
          >
            {officeVocabulary.app()}
          </span>
          {roomSummary ? (
            <span className="block truncate text-[11px] text-muted-foreground">{roomSummary}</span>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Popover
          open={introOpen}
          onOpenChange={(open) => {
            if (!open) {
              acknowledgeIntro()
            }
          }}
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex shrink-0">
                <PopoverAnchor asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className={cn(
                      'relative',
                      'text-muted-foreground',
                      agentsViewActive && 'bg-primary/15 text-primary hover:bg-primary/20'
                    )}
                    aria-label={activityLabel}
                    aria-pressed={agentsViewActive}
                    onClick={() => setSidebarBody?.(agentsViewActive ? 'workspaces' : 'agents')}
                  >
                    <Bell className="size-3.5" strokeWidth={2.25} />
                    {pendingRoomCount > 0 ? (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-0.5 -top-0.5 min-w-3.5 rounded-full bg-primary px-1 text-[9px] font-semibold leading-3.5 text-primary-foreground"
                      >
                        {pendingRoomCount}
                      </span>
                    ) : null}
                  </Button>
                </PopoverAnchor>
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {pendingRoomCount > 0
                ? translate('company.office.pendingApprovals', 'Pending approvals: {{value0}}', {
                    value0: pendingRoomCount
                  })
                : activityLabel}
            </TooltipContent>
          </Tooltip>
          <PopoverContent
            side="bottom"
            align="center"
            sideOffset={8}
            className="w-72 rounded-xl border border-border bg-popover p-3.5 text-popover-foreground shadow-floating"
            onOpenAutoFocus={(event) => event.preventDefault()}
            aria-labelledby={introTitleId}
            aria-describedby={introDescriptionId}
          >
            <PopoverArrow />
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5">
                <Sparkles className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <h3 id={introTitleId} className="text-sm font-semibold text-foreground">
                  {translate('agentsSidebarIntro.migrated.title', 'Agents are easier to find')}
                </h3>
              </div>
              <p id={introDescriptionId} className="text-xs leading-relaxed text-muted-foreground">
                {translate(
                  'agentsSidebarIntro.migrated.description',
                  'Your Agents view is now a dedicated sidebar tab. Your activity and filters are preserved.'
                )}
              </p>
              <div className="flex justify-end pt-0.5">
                <Button size="sm" onClick={acknowledgeIntro}>
                  {translate('agentsSidebarIntro.migrated.dismiss', 'Got it')}
                </Button>
              </div>
            </div>
          </PopoverContent>
        </Popover>
        {agentsViewActive ? (
          <div ref={activityOptionsTarget} className="flex items-center" />
        ) : null}
        <SidebarHeaderActions
          onWorkspaceBoardMenuOpenChange={onWorkspaceBoardMenuOpenChange}
          hideWorkspaceOptions={agentsViewActive}
        />
      </div>
    </div>
  )
})

export default SidebarHeader
