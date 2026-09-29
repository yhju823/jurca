export type ClaudeAccountCardAction = 'set-default' | 'already-current'

/** Routes a click on a Claude account card. ids are null for the system default. */
export function decideClaudeAccountCardAction(args: {
  clickedAccountId: string | null
  activeAccountId: string | null
}): ClaudeAccountCardAction {
  return args.clickedAccountId === args.activeAccountId ? 'already-current' : 'set-default'
}
