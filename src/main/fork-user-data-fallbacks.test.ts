import { basename, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getOrcaUserDataPath } from './codex/codex-home-paths'
import { buildCommandCodeManagedScript } from './command-code/command-code-managed-script'
import { getLogsDirectory } from './observability/logs-directory'

// Why: vitest setup installs an AppEnvironment; the logs fallback only runs without one (orcad/CLI).
vi.mock('../shared/app-environment', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  hasAppEnvironment: () => false
}))

// Why: with ORCA_USER_DATA_PATH unset, every out-of-Electron fallback must reach Jurca's
// userData — the upstream `orca` dir belongs to an installed Orca on the same machine.
describe('fork userData fallbacks', () => {
  let previous: string | undefined
  beforeEach(() => {
    previous = process.env.ORCA_USER_DATA_PATH
    delete process.env.ORCA_USER_DATA_PATH
  })
  afterEach(() => {
    if (previous === undefined) {
      delete process.env.ORCA_USER_DATA_PATH
    } else {
      process.env.ORCA_USER_DATA_PATH = previous
    }
  })

  it('codex hook userData and logs fallbacks resolve to jurca', () => {
    expect(basename(getOrcaUserDataPath())).toBe('jurca')
    expect(basename(join(getLogsDirectory(), '..'))).toBe('jurca')
  })

  it('Command Code hook recovers Jurca endpoints alongside shared Orca ones', () => {
    const script = buildCommandCodeManagedScript('posix')
    expect(script).toContain('/jurca/agent-hooks/endpoint.env')
    expect(script).toContain('/orca/agent-hooks/endpoint.env')
    if (process.platform === 'win32') {
      expect(buildCommandCodeManagedScript()).toContain('%APPDATA%\\jurca\\agent-hooks')
    }
  })
})
