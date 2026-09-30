import { homedir, tmpdir, userInfo } from 'node:os'
import { relative, isAbsolute } from 'node:path'
import { describe, expect, it } from 'vitest'
import { REDIRECTED_HOME_ENV_KEYS, SCRUBBED_AGENT_ENV_KEYS } from './vitest-host-ports-setup'

function isInside(child: string, parent: string): boolean {
  const rel = relative(parent, child)
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

describe.skipIf(process.env.ORCA_TEST_REAL_HOME === '1')('vitest real-home isolation', () => {
  it('points os.homedir() at a temp dir, not the real account home', () => {
    // Why userInfo: it reads the OS account record, not the env vars the setup rewrites.
    expect(homedir()).not.toBe(userInfo().homedir)
    expect(isInside(homedir(), tmpdir())).toBe(true)
  })

  it('redirects every home-rooted dir into the fake home', () => {
    for (const key of REDIRECTED_HOME_ENV_KEYS) {
      const value = process.env[key]
      expect(value, key).toBeDefined()
      expect(value === homedir() || isInside(value!, homedir()), key).toBe(true)
    }
  })

  it('scrubs inherited agent config and credential env vars', () => {
    for (const key of SCRUBBED_AGENT_ENV_KEYS) {
      expect(process.env[key], key).toBeUndefined()
    }
  })
})
