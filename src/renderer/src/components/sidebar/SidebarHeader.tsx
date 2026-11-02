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
import { AgentQuestionIcon } from '@/components/AgentQuestionIcon'
import { useAgentBucketCounts } from '@/components/dashboard/useAgentBucketCounts'
import { agentStateLabel } from '@/components/AgentStateDot'
import { activateAndRevealWorktree } from '@/lib/worktree-activation'
import { formatUiRelativeTime } from '@/i18n/relative-time-format'
import { useNow } from '@/hooks/use-now'
import { branchName } from '@/lib/git-utils'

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
  const getKnownWorktreeById = useAppStore((s) => s.getKnownWorktreeById)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const agentsViewActive = sidebarBody === 'agents'
  const counts = useAgentBucketCounts()
  const pendingCount = counts.attention
  const activityBadgeId = useId()
  const activityCount = counts.attention || counts.working
  const activityStatusLabel = counts.attention
    ? translate('dashboardPopout.bucket.attention', 'Needs You')
    : counts.working
      ? translate('dashboardPopout.bucket.working', 'Working')
      : translate('dashboardPopout.bucket.idle', 'Idle')
  const agentsSidebarIntroShown = useAppStore((s) => s.settings?.agentsSidebarIntroShown === true)
  const migratedFromExperimental = useAppStore(
    (s) => s.settings?.agentsSidebarMigratedFromExperimental === true
  )
  const introTitleId = useId()
  const introDescriptionId = useId()
  const [pendingOpen, setPendingOpen] = React.useState(false)
  // Existing users who opted into the former Experimental Agents view get one explanation.
  const introOpen = migratedFromExperimental && !agentsSidebarIntroShown
  const acknowledgeIntro = React.useCallback(() => {
    void updateSettings?.({ agentsSidebarIntroShown: true })
  }, [updateSettings])
  const agentStatusByPaneKey = useAppStore((s) => s.agentStatusByPaneKey)
  const now = useNow(30_000, pendingOpen)
  const pendingWorktrees = React.useMemo(() => {
    const latestByWorktree = new Map<
      string,
      { worktreeId: string; state: 'blocked' | 'waiting'; updatedAt: number }
    >()
    for (const entry of Object.values(agentStatusByPaneKey ?? {})) {
      if ((entry?.state !== 'blocked' && entry?.state !== 'waiting') || !entry.worktreeId) {
        continue
      }
      const previous = latestByWorktree.get(entry.worktreeId)
      if (!previous || entry.updatedAt > previous.updatedAt) {
        latestByWorktree.set(entry.worktreeId, {
          worktreeId: entry.worktreeId,
          state: entry.state,
          updatedAt: entry.updatedAt
        })
      }
    }
    return [...latestByWorktree.values()]
      .map((pending) => ({ ...pending, worktree: getKnownWorktreeById?.(pending.worktreeId) }))
      .filter((pending) => pending.worktree)
      .sort((a, b) => a.updatedAt - b.updatedAt)
  }, [agentStatusByPaneKey, getKnownWorktreeById])
  const sidebarTitle =
    groupBy === 'repo'
      ? translate('dashboard.sidebar.projects', 'Projects')
      : translate('dashboard.sidebar.workspaces', 'Workspaces')
  const activityLabel = translate(
    agentsViewActive ? 'dashboard.sidebar.closeActivity' : 'dashboard.sidebar.openActivity',
    agentsViewActive ? 'Turn off activity view' : 'View activity'
  )

  return (
    <div className="mt-2 flex h-8 min-w-0 shrink-0 items-center justify-between gap-1.5 px-2">
      <div className="flex min-w-0 items-center gap-1">
        <span
          // Truncate localized titles because fixed-width actions cannot shrink inside the short header row.
          className="min-w-0 truncate select-none pl-2 pr-0.5 text-xs font-semibold text-muted-foreground/80"
          data-sidebar-section-title={groupBy === 'repo' ? 'projects' : 'workspaces'}
        >
          {sidebarTitle}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Popover
          open={pendingOpen || introOpen}
          onOpenChange={(open) => {
            if (!open) {
              setPendingOpen(false)
              acknowledgeIntro()
            } else if (pendingCount > 0) {
              setPendingOpen(true)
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
                      'w-8 text-muted-foreground',
                      agentsViewActive &&
                        'bg-foreground/10 text-foreground hover:bg-foreground/15 dark:hover:bg-foreground/15'
                    )}
                    aria-label={activityLabel}
                    aria-pressed={agentsViewActive}
                    aria-describedby={activityBadgeId}
                    onClick={() => {
                      if (pendingCount > 0) {
                        setPendingOpen((open) => !open)
                        return
                      }
                      setSidebarBody?.(agentsViewActive ? 'workspaces' : 'agents')
                    }}
                  >
                    <span className="relative h-5 w-6 shrink-0">
                      <Bell className="absolute left-0 top-1 size-3" />
                      <span
                        className="pointer-events-none absolute inset-0"
                        id={activityBadgeId}
                        aria-label={`${activityStatusLabel}: ${activityCount}`}
                      >
                        <span className="absolute right-0 top-0 flex h-2 w-3 items-center justify-center">
                          {counts.attention > 0 ? (
                            <AgentQuestionIcon className="size-2" />
                          ) : (
                            <span
                              className={cn(
                                'size-1 rounded-full',
                                counts.working > 0 ? 'bg-(--status-warning)' : 'bg-muted-foreground'
                              )}
                            />
                          )}
                        </span>
                        <span className="absolute right-0 top-2.5 flex h-2.5 w-3 items-center justify-center">
                          <span
                            className={cn(
                              'icon-superscript-count',
                              activityCount > 99 && 'origin-center scale-x-65'
                            )}
                            data-multiple-digits={activityCount > 9}
                          >
                            {activityCount > 99 ? '99+' : activityCount}
                          </span>
                        </span>
                      </span>
                    </span>
                  </Button>
                </PopoverAnchor>
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {pendingCount > 0
                ? translate('dashboard.sidebar.pendingApprovals', 'Pending approvals: {{value0}}', {
                    value0: pendingCount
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
            {pendingOpen && pendingWorktrees.length > 0 ? (
              <div className="space-y-2.5">
                <h3 id={introTitleId} className="text-sm font-semibold text-foreground">
                  {translate('dashboard.sidebar.pendingWorkspaces', 'Workspaces awaiting you')}
                </h3>
                <div className="space-y-1">
                  {pendingWorktrees.map((pending) => (
                    <Button
                      key={pending.worktreeId}
                      type="button"
                      variant="ghost"
                      className="h-auto w-full justify-start px-2 py-1.5 text-left"
                      onClick={() => {
                        activateAndRevealWorktree(pending.worktreeId, { revealInSidebar: true })
                        setPendingOpen(false)
                      }}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium text-foreground">
                          {pending.worktree?.displayName}
                        </span>
                        <span className="block truncate text-[10px] text-muted-foreground">
                          {pending.worktree?.branch ? branchName(pending.worktree.branch) : null}
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-[10px] text-muted-foreground">
                        <span className="inline-flex rounded-full bg-primary/10 px-1.5 py-0.5 text-primary">
                          {agentStateLabel(pending.state)}
                        </span>
                        <span className="block">
                          {formatUiRelativeTime(pending.updatedAt - now)}
                        </span>
                      </span>
                    </Button>
                  ))}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setPendingOpen(false)
                    setSidebarBody?.('agents')
                  }}
                >
                  {translate('dashboard.sidebar.viewAllActivity', 'View all activity')}
                </Button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <h3 id={introTitleId} className="text-sm font-semibold text-foreground">
                    {translate('agentsSidebarIntro.migrated.title', 'Agents are easier to find')}
                  </h3>
                </div>
                <p
                  id={introDescriptionId}
                  className="text-xs leading-relaxed text-muted-foreground"
                >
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
            )}
          </PopoverContent>
        </Popover>
        <SidebarHeaderActions
          onWorkspaceBoardMenuOpenChange={onWorkspaceBoardMenuOpenChange}
          agentsViewActive={agentsViewActive}
          activityOptionsTarget={activityOptionsTarget}
        />
      </div>
    </div>
  )
})

export default SidebarHeader
