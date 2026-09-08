import React from 'react'
import { useActiveWorktree, useRepoById } from '@/store/selectors'
import { officeVocabulary } from './office-vocabulary'

export function WorkspaceOfficeHeader(): React.JSX.Element | null {
  const worktree = useActiveWorktree()
  const repo = useRepoById(worktree?.repoId ?? null)
  if (!worktree) {
    return null
  }

  return (
    <div className="flex min-h-8 shrink-0 items-center justify-between gap-3 border-b border-border/70 bg-background px-3 py-1.5">
      <div
        className="min-w-0 truncate font-mono text-[11px] text-muted-foreground"
        title={worktree.path}
      >
        {repo?.displayName ? `${repo.displayName} / ` : null}
        {worktree.path}
      </div>
      <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {officeVocabulary.session()}
      </span>
    </div>
  )
}
