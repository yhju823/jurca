import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach } from 'vitest'
import { setAppEnvironment, type AppEnvironment } from '../../src/shared/app-environment'
import { setSecretStore } from '../../src/shared/secret-store'

/**
 * Why: both host ports throw until an entrypoint installs them, which is the right
 * production behaviour but would fail ~70 suites that only ever needed *some* host.
 * Install benign defaults before every test so those suites stay unchanged; a suite
 * that asserts on host behaviour installs its own and wins, because this runs first.
 */

// One directory per test environment, not per test: suites that write a file in one
// step and read it back in the next would otherwise lose it between them. Removed on
// teardown — vitest builds one environment per test file, so without this a full run
// leaves thousands of directories behind.
const userData = mkdtempSync(join(tmpdir(), 'orca-vitest-userdata-'))

/** Agent config/credential locations production code reads from env before falling back to the home dir. */
export const SCRUBBED_AGENT_ENV_KEYS = [
  'CLAUDE_CONFIG_DIR',
  'CLAUDE_SECURESTORAGE_CONFIG_DIR',
  'CLAUDE_CODE_OAUTH_TOKEN',
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_AUTH_TOKEN',
  'OPENAI_API_KEY',
  'CODEX_HOME',
  'COPILOT_HOME',
  'DEVIN_HOME',
  'GROK_HOME',
  'HERMES_HOME',
  'KIMI_CODE_HOME',
  'MIMOCODE_HOME',
  'CLINE_SESSION_DATA_DIR',
  'OPENCLAW_STATE_DIR',
  'OPENCODE_CONFIG_DIR',
  'OPENCODE_DB',
  'PI_CODING_AGENT_DIR',
  'OMP_CODING_AGENT_DIR',
  'PRIME_AGENT_CODING_AGENT_DIR',
  'ORCA_USER_DATA_PATH',
  'ORCA_DEV_USER_DATA_PATH',
  'ORCA_RUNTIME_USER_DATA_PATH',
  'ORCA_CODEX_HOME',
  'ORCA_EXPECTED_CODEX_HOME',
  'ORCA_GROK_HOME',
  'ORCA_MIMOCODE_HOME',
  'ORCA_MIMOCODE_SOURCE_HOME',
  'ORCA_OPENCODE_CONFIG_DIR',
  'ORCA_OPENCODE_SOURCE_CONFIG_DIR',
  'ORCA_PI_CODING_AGENT_DIR',
  'ORCA_PI_SOURCE_AGENT_DIR',
  'ORCA_OMP_CODING_AGENT_DIR',
  'ORCA_OMP_SOURCE_AGENT_DIR',
  'ORCA_PRIME_AGENT_SOURCE_AGENT_DIR',
  'ORCA_AGENT_HOOK_ENDPOINT',
  'ORCA_AGENT_HOOK_PORT',
  'ORCA_AGENT_HOOK_TOKEN',
  'GIT_CONFIG_GLOBAL',
  'HOMEDRIVE',
  'HOMEPATH'
] as const

/** Home-rooted dirs pointed at the fake home so os.homedir() and every XDG/AppData fallback miss real state. */
export const REDIRECTED_HOME_ENV_KEYS = [
  'HOME',
  'USERPROFILE',
  'APPDATA',
  'LOCALAPPDATA',
  'XDG_CONFIG_HOME',
  'XDG_DATA_HOME',
  'XDG_STATE_HOME',
  'XDG_CACHE_HOME'
] as const

// Why: vitest launched from an Orca-managed agent inherits real account/runtime paths; auth tests once overwrote real credentials.
// ORCA_TEST_REAL_HOME=1 opts out for real-CLI proofs that need the developer's logged-in home.
const fakeHome =
  process.env.ORCA_TEST_REAL_HOME === '1' ? null : mkdtempSync(join(tmpdir(), 'orca-vitest-home-'))
if (fakeHome) {
  for (const key of SCRUBBED_AGENT_ENV_KEYS) {
    delete process.env[key]
  }
  for (const key of REDIRECTED_HOME_ENV_KEYS) {
    const dir =
      key === 'HOME' || key === 'USERPROFILE' ? fakeHome : join(fakeHome, key.toLowerCase())
    mkdirSync(dir, { recursive: true })
    process.env[key] = dir
  }
  // Why: real-git fixtures commit, and the developer's global identity is no longer visible.
  writeFileSync(
    join(fakeHome, '.gitconfig'),
    '[user]\n\tname = Orca Test\n\temail = orca-test@example.com\n[commit]\n\tgpgsign = false\n'
  )
}

afterAll(() => {
  rmSync(userData, { recursive: true, force: true })
  if (fakeHome) {
    rmSync(fakeHome, { recursive: true, force: true })
  }
})

// Deliberately not a plaintext passthrough: encryptString must return something a
// test can tell apart from its input, or a test that forgot to seal would pass.
const SEAL_PREFIX = 'vitest-sealed:'

/**
 * Build a fake environment from just the members a suite cares about. Exported so
 * suites that need a specific path or metrics fixture state only that, instead of
 * restating all seven members — which is boilerplate, and pushed one suite past
 * the max-lines budget.
 */
export function fakeAppEnvironment(overrides: Partial<AppEnvironment> = {}): AppEnvironment {
  return {
    getPath: (name) => (name === 'home' ? homedir() : name === 'temp' ? tmpdir() : userData),
    getAppPath: () => process.cwd(),
    getVersion: () => '0.0.0-test',
    isPackaged: () => false,
    onWillQuit: () => {},
    exit: () => {},
    getAppMetrics: () => [],
    ...overrides
  }
}

/** Install a fake in one call — the common shape in suites that need one specific member. */
export function installFakeAppEnvironment(overrides: Partial<AppEnvironment> = {}): void {
  setAppEnvironment(fakeAppEnvironment(overrides))
}

beforeEach(() => {
  setAppEnvironment(fakeAppEnvironment())
  setSecretStore({
    isEncryptionAvailable: () => true,
    encryptString: (plainText) => Buffer.from(`${SEAL_PREFIX}${plainText}`),
    decryptString: (cipher) => {
      const text = cipher.toString()
      if (!text.startsWith(SEAL_PREFIX)) {
        throw new Error('vitest secret store: ciphertext was not produced by this store')
      }
      return text.slice(SEAL_PREFIX.length)
    },
    describeProtectionGap: () => null
  })
})
