import { describe, expect, it, vi } from 'vitest'
import { spawnMock } from './pty-ipc-mock-registry'
import { makeDisposable } from './pty-ipc-test-constants'
import { setupPtyIpcSuite } from './pty-ipc-test-harness'
import { isClaudeAccountHeldByPinnedPty } from '../claude-accounts/live-pty-gate'
import { registerPtyHandlers } from './pty'

vi.mock('electron', () => import('./pty-ipc-mock-registry').then((m) => m.electronModuleMock()))
vi.mock('fs', () => import('./pty-ipc-mock-registry').then((m) => m.fsModuleMock()))
vi.mock('node-pty', () => import('./pty-ipc-mock-registry').then((m) => m.nodePtyModuleMock()))
vi.mock('node:child_process', async (importOriginal) =>
  (await import('./pty-ipc-mock-registry')).childProcessModuleMock(await importOriginal())
)
vi.mock('../opencode/hook-service', () =>
  import('./pty-ipc-mock-registry').then((m) => m.openCodeHookServiceModuleMock())
)
vi.mock('../mimo/hook-service', () =>
  import('./pty-ipc-mock-registry').then((m) => m.mimoHookServiceModuleMock())
)
vi.mock('../agent-hooks/server', () =>
  import('./pty-ipc-mock-registry').then((m) => m.agentHookServerModuleMock())
)
vi.mock('../pi/titlebar-extension-service', () =>
  import('./pty-ipc-mock-registry').then((m) => m.piTitlebarExtensionModuleMock())
)
vi.mock('../pwsh', () => import('./pty-ipc-mock-registry').then((m) => m.pwshModuleMock()))
vi.mock('../wsl', async (importOriginal) =>
  (await import('./pty-ipc-mock-registry')).wslModuleMock(await importOriginal())
)
vi.mock('../telemetry/client', () =>
  import('./pty-ipc-mock-registry').then((m) => m.telemetryClientModuleMock())
)
vi.mock('../telemetry/classify-error', () =>
  import('./pty-ipc-mock-registry').then((m) => m.classifyErrorModuleMock())
)
vi.mock('../cli/linux-terminal-orca-cli-shim', () =>
  import('./pty-ipc-mock-registry').then((m) => m.linuxCliShimModuleMock())
)
vi.mock('../memory/pty-registry', () =>
  import('./pty-ipc-mock-registry').then((m) => m.ptyRegistryModuleMock())
)
vi.mock('../agent-hooks/migration-unsupported-pty-state', () =>
  import('./pty-ipc-mock-registry').then((m) => m.migrationUnsupportedPtyModuleMock())
)
vi.mock('../codex/codex-pane-account-registry', () =>
  import('./pty-ipc-mock-registry').then((m) => m.codexPaneAccountRegistryModuleMock())
)
vi.mock('../codex/codex-state-db-backfill-recovery', () =>
  import('./pty-ipc-mock-registry').then((m) => m.codexBackfillRecoveryModuleMock())
)

describe('runtime PTY controller Claude account pin', () => {
  const { mainWindow } = setupPtyIpcSuite()

  it('registers a runtime-spawned Claude PTY as its pinned account holder until exit', async () => {
    let exitCb: ((info: { exitCode: number }) => void) | undefined
    spawnMock.mockReturnValue({
      onData: vi.fn(() => makeDisposable()),
      onExit: vi.fn((cb: (info: { exitCode: number }) => void) => {
        exitCb = cb
        return makeDisposable()
      }),
      write: vi.fn(),
      resize: vi.fn(),
      kill: vi.fn(),
      process: 'zsh',
      pid: 12345
    })
    const prepareClaudeAuth = vi.fn(
      async (_target?: unknown, options?: { pinnedAccountId?: string | null }) => ({
        configDir: '/tmp/managed',
        envPatch: {},
        stripAuthEnv: false,
        provenance: 'managed:account-1:pinned',
        ...(options?.pinnedAccountId ? { pinnedAccountId: options.pinnedAccountId } : {})
      })
    )
    let controller: { spawn: (args: Record<string, unknown>) => Promise<{ id: string }> }
    const stubs = new Map<PropertyKey, unknown>()
    // Why: the controller calls many runtime hooks; only setPtyController matters here.
    const runtime = new Proxy(
      {
        setPtyController: (next: typeof controller) => {
          controller = next
        }
      } as Record<PropertyKey, unknown>,
      {
        get: (target, key) =>
          key in target || key === 'then'
            ? target[key]
            : (stubs.get(key) ?? stubs.set(key, vi.fn()).get(key))
      }
    )
    registerPtyHandlers(
      mainWindow as never,
      runtime as never,
      undefined,
      undefined,
      prepareClaudeAuth as never
    )

    await controller!.spawn({ cols: 80, rows: 24, command: 'claude', claudeAccountId: 'account-1' })

    expect(prepareClaudeAuth).toHaveBeenCalledWith(expect.anything(), {
      pinnedAccountId: 'account-1'
    })
    expect(isClaudeAccountHeldByPinnedPty('account-1')).toBe(true)
    exitCb?.({ exitCode: 0 })
    expect(isClaudeAccountHeldByPinnedPty('account-1')).toBe(false)
  })
})
