import * as fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { migrateLegacyClaudeAccountHistory } from './claude-legacy-account-history-migration'

const roots: string[] = []

function fixture() {
  const root = fs.realpathSync(fs.mkdtempSync(join(tmpdir(), 'claude-legacy-history-')))
  roots.push(root)
  const dataRoot = join(root, 'userData')
  const userHome = join(root, 'home')
  const legacyAuth = join(dataRoot, 'claude-accounts', 'acct-1', 'auth')
  fs.mkdirSync(join(legacyAuth, 'projects', 'a'), { recursive: true })
  fs.writeFileSync(join(legacyAuth, 'projects', 'a', '1.jsonl'), '{"n":1}\n')
  fs.writeFileSync(join(legacyAuth, '.credentials.json'), '{"token":"keep"}')
  fs.mkdirSync(join(userHome, '.claude'), { recursive: true })
  const migrate = () => migrateLegacyClaudeAccountHistory({ dataRoot, userHome })
  return { dataRoot, userHome, legacyAuth, migrate }
}

afterEach(() => {
  vi.restoreAllMocks()
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

describe('migrateLegacyClaudeAccountHistory', () => {
  it('moves legacy history into the default home and leaves a link behind', async () => {
    const { userHome, legacyAuth, migrate } = fixture()

    await migrate()

    const moved = join(userHome, '.claude', 'projects', 'a', '1.jsonl')
    expect(fs.readFileSync(moved, 'utf8')).toBe('{"n":1}\n')
    expect(fs.lstatSync(join(legacyAuth, 'projects')).isSymbolicLink()).toBe(true)
    expect(fs.readFileSync(join(legacyAuth, 'projects', 'a', '1.jsonl'), 'utf8')).toBe('{"n":1}\n')
    expect(fs.readFileSync(join(legacyAuth, '.credentials.json'), 'utf8')).toBe('{"token":"keep"}')
  })

  it('is a no-op on the second run', async () => {
    const { userHome, legacyAuth, migrate } = fixture()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    await migrate()
    await migrate()

    expect(fs.readFileSync(join(userHome, '.claude', 'projects', 'a', '1.jsonl'), 'utf8')).toBe(
      '{"n":1}\n'
    )
    expect(fs.lstatSync(join(legacyAuth, 'projects')).isSymbolicLink()).toBe(true)
    expect(warn).not.toHaveBeenCalled()
  })

  it('does nothing when no claude-accounts directory exists', async () => {
    const root = fs.realpathSync(fs.mkdtempSync(join(tmpdir(), 'claude-legacy-history-')))
    roots.push(root)
    const userHome = join(root, 'home')

    await expect(
      migrateLegacyClaudeAccountHistory({ dataRoot: join(root, 'userData'), userHome })
    ).resolves.toBeUndefined()
    expect(fs.existsSync(join(userHome, '.claude'))).toBe(false)
  })
})
