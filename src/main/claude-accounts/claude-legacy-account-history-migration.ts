import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { shareClaudeProfileHistory } from './claude-profile-history'

/** Merges pre-profile `claude-accounts/<id>/auth` history into the default Claude home. */
export async function migrateLegacyClaudeAccountHistory(args: {
  dataRoot: string
  userHome: string
  userConfigDir?: string
}): Promise<void> {
  const root = join(args.dataRoot, 'claude-accounts')
  let ids: string[]
  try {
    ids = readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
  } catch {
    return
  }
  // Sequential: each merge moves files into the same default home.
  for (const id of ids) {
    const profileHome = join(root, id, 'auth')
    if (!existsSync(profileHome)) {
      continue
    }
    try {
      const report = await shareClaudeProfileHistory({
        profileHome,
        userHome: args.userHome,
        userConfigDir: args.userConfigDir
      })
      if (report.warnings.length > 0) {
        console.warn('[claude-legacy-history] Legacy account history was incomplete:', id, report)
      }
    } catch (error) {
      console.warn('[claude-legacy-history] Failed to migrate legacy account history:', id, error)
    }
  }
}
