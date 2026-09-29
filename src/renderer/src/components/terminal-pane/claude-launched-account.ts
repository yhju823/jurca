export type ClaudeLaunchedAccount = { accountId: string; pinned: boolean }

// Why: freezes the account a live claude PTY actually launched with, so the tab badge does not
// relabel when the global default changes mid-session. Cleared implicitly: a dead PTY id leaves
// ptyIdsByTabId, and readers only look up ids the tab still owns.
const launchedAccountByPtyId = new Map<string, ClaudeLaunchedAccount>()

export function recordClaudeLaunchedAccount(ptyId: string, launched: ClaudeLaunchedAccount): void {
  launchedAccountByPtyId.set(ptyId, launched)
}

export function findClaudeLaunchedAccount(
  ptyIds: readonly string[] | undefined
): ClaudeLaunchedAccount | null {
  for (let i = (ptyIds?.length ?? 0) - 1; i >= 0; i--) {
    const launched = launchedAccountByPtyId.get(ptyIds![i])
    if (launched) {
      return launched
    }
  }
  return null
}
