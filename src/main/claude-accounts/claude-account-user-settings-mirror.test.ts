import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mirrorUserClaudeSettingsIntoConfigDir } from './claude-account-user-settings-mirror'

const HOOKS = {
  hooks: {
    SessionStart: [{ hooks: [{ type: 'command', command: 'orca-hook session-start' }] }]
  },
  statusLine: { type: 'command', command: 'orca-statusline' }
}

describe('mirrorUserClaudeSettingsIntoConfigDir', () => {
  let root: string
  let userDir: string
  let accountDir: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'orca-settings-mirror-'))
    userDir = join(root, 'user-claude')
    accountDir = join(root, 'account-auth')
    await mkdir(userDir, { recursive: true })
    await mkdir(accountDir, { recursive: true })
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await rm(root, { recursive: true, force: true })
  })

  it('copies the user hooks and statusLine into an empty account dir', async () => {
    await writeFile(join(userDir, 'settings.json'), JSON.stringify(HOOKS))
    await writeFile(join(accountDir, 'settings.json'), '{}')

    await mirrorUserClaudeSettingsIntoConfigDir(accountDir, userDir)

    const mirrored = JSON.parse(await readFile(join(accountDir, 'settings.json'), 'utf8'))
    expect(mirrored).toEqual(HOOKS)
  })

  it('keeps account-only keys while user keys win on conflict', async () => {
    await writeFile(
      join(userDir, 'settings.json'),
      JSON.stringify({ statusLine: { command: 'user' } })
    )
    await writeFile(
      join(accountDir, 'settings.json'),
      JSON.stringify({ model: 'opus', statusLine: { command: 'account' } })
    )

    await mirrorUserClaudeSettingsIntoConfigDir(accountDir, userDir)

    const mirrored = JSON.parse(await readFile(join(accountDir, 'settings.json'), 'utf8'))
    expect(mirrored).toEqual({ model: 'opus', statusLine: { command: 'user' } })
  })

  it('does not rewrite the account file when the merge is unchanged', async () => {
    await writeFile(join(userDir, 'settings.json'), JSON.stringify(HOOKS))
    await mirrorUserClaudeSettingsIntoConfigDir(accountDir, userDir)
    const before = (await stat(join(accountDir, 'settings.json'))).mtimeMs

    await new Promise((resolve) => setTimeout(resolve, 20))
    await mirrorUserClaudeSettingsIntoConfigDir(accountDir, userDir)

    expect((await stat(join(accountDir, 'settings.json'))).mtimeMs).toBe(before)
  })

  it('does nothing when the user settings file is missing', async () => {
    await writeFile(join(accountDir, 'settings.json'), '{}')

    await mirrorUserClaudeSettingsIntoConfigDir(accountDir, userDir)

    expect(await readFile(join(accountDir, 'settings.json'), 'utf8')).toBe('{}')
  })

  it('does nothing when the config dir is the user config dir', async () => {
    await writeFile(join(userDir, 'settings.json'), JSON.stringify(HOOKS))
    const original = await readFile(join(userDir, 'settings.json'), 'utf8')

    await mirrorUserClaudeSettingsIntoConfigDir(userDir, userDir)

    expect(await readFile(join(userDir, 'settings.json'), 'utf8')).toBe(original)
  })

  it('replaces a malformed account settings file with the merge', async () => {
    await writeFile(join(userDir, 'settings.json'), JSON.stringify(HOOKS))
    await writeFile(join(accountDir, 'settings.json'), '{ not json')

    await mirrorUserClaudeSettingsIntoConfigDir(accountDir, userDir)

    const mirrored = JSON.parse(await readFile(join(accountDir, 'settings.json'), 'utf8'))
    expect(mirrored).toEqual(HOOKS)
  })
})
