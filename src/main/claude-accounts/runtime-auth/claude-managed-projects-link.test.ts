import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import {
  cleanupRuntimeAuthTestState,
  createClaudeCredentialsJson,
  createElectronMock,
  createKeychainMock,
  createManagedClaudeAuth,
  resetRuntimeAuthTestState,
  setPlatform,
  testState
} from '../runtime-auth-service-test-harness'
import { linkClaudeManagedProjectsDir } from './claude-managed-projects-link'

vi.mock('electron', () => createElectronMock())
vi.mock('../keychain', () => ({
  ...createKeychainMock(),
  deleteManagedClaudeKeychainCredentials: vi.fn(async () => {})
}))

function writeTranscript(root: string, name: string, body: string): string {
  const path = join(root, 'projects', 'E--repo', name)
  mkdirSync(join(root, 'projects', 'E--repo'), { recursive: true })
  writeFileSync(path, body, 'utf-8')
  return path
}

describe('linkClaudeManagedProjectsDir', () => {
  let managedDir: string
  let runtimeDir: string

  beforeEach(() => {
    resetRuntimeAuthTestState()
    setPlatform(process.platform)
    managedDir = createManagedClaudeAuth(
      testState.userDataDir,
      'account-a',
      createClaudeCredentialsJson('a@example.com', 'token-a')
    )
    runtimeDir = join(testState.fakeHomeDir, '.claude')
  })

  afterEach(() => {
    cleanupRuntimeAuthTestState()
  })

  it('moves existing managed transcripts into the runtime projects dir and links it', () => {
    writeTranscript(managedDir, 's1.jsonl', 'managed-1')
    writeTranscript(runtimeDir, 's0.jsonl', 'runtime-0')

    expect(linkClaudeManagedProjectsDir(managedDir, runtimeDir, { canMigrate: true })).toBe(true)

    expect(lstatSync(join(managedDir, 'projects')).isSymbolicLink()).toBe(true)
    expect(realpathSync(join(managedDir, 'projects'))).toBe(
      realpathSync(join(runtimeDir, 'projects'))
    )
    expect(readFileSync(join(runtimeDir, 'projects', 'E--repo', 's1.jsonl'), 'utf-8')).toBe(
      'managed-1'
    )
    expect(readFileSync(join(managedDir, 'projects', 'E--repo', 's0.jsonl'), 'utf-8')).toBe(
      'runtime-0'
    )
    expect(linkClaudeManagedProjectsDir(managedDir, runtimeDir, { canMigrate: false })).toBe(true)
  })

  it('keeps every managed transcript in place on a conflicting destination', () => {
    const source = writeTranscript(managedDir, 's1.jsonl', 'managed-1')
    writeTranscript(managedDir, 's2.jsonl', 'managed-2')
    writeTranscript(runtimeDir, 's2.jsonl', 'different')

    expect(linkClaudeManagedProjectsDir(managedDir, runtimeDir, { canMigrate: true })).toBe(false)

    expect(readFileSync(source, 'utf-8')).toBe('managed-1')
    expect(lstatSync(join(managedDir, 'projects')).isDirectory()).toBe(true)
    expect(existsSync(join(runtimeDir, 'projects', 'E--repo', 's1.jsonl'))).toBe(false)
    expect(readFileSync(join(runtimeDir, 'projects', 'E--repo', 's2.jsonl'), 'utf-8')).toBe(
      'different'
    )
  })

  it('does not migrate while a live holder may still write the managed transcripts', () => {
    const source = writeTranscript(managedDir, 's1.jsonl', 'managed-1')

    expect(linkClaudeManagedProjectsDir(managedDir, runtimeDir, { canMigrate: false })).toBe(false)
    expect(readFileSync(source, 'utf-8')).toBe('managed-1')
  })

  it('never follows the link into ~/.claude/projects when the account is removed', async () => {
    const runtimeTranscript = writeTranscript(runtimeDir, 's0.jsonl', 'runtime-0')
    expect(linkClaudeManagedProjectsDir(managedDir, runtimeDir, { canMigrate: true })).toBe(true)
    const { ClaudeManagedAuthStorage } = await import('../claude-managed-auth-storage')

    await new ClaudeManagedAuthStorage().remove('account-a', managedDir)

    expect(existsSync(managedDir)).toBe(false)
    expect(readFileSync(runtimeTranscript, 'utf-8')).toBe('runtime-0')
  })
})
