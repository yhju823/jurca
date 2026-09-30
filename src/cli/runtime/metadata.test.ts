import { basename, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getDefaultUserDataPath } from './metadata'

// Why: outside a Jurca terminal the CLI must find Jurca's runtime, never an installed Orca's.
describe('getDefaultUserDataPath', () => {
  let previous: string | undefined
  let previousAppData: string | undefined
  beforeEach(() => {
    previous = process.env.ORCA_USER_DATA_PATH
    previousAppData = process.env.APPDATA
    delete process.env.ORCA_USER_DATA_PATH
  })
  afterEach(() => {
    for (const [key, value] of [
      ['ORCA_USER_DATA_PATH', previous],
      ['APPDATA', previousAppData]
    ] as const) {
      if (value === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = value
      }
    }
  })

  it('falls back to the jurca userData dir on every platform', () => {
    const home = join('home', 'u')
    expect(basename(getDefaultUserDataPath('darwin', home))).toBe('jurca')
    expect(basename(getDefaultUserDataPath('linux', home))).toBe('jurca')
    process.env.APPDATA = join('C', 'AppData', 'Roaming')
    expect(getDefaultUserDataPath('win32', home)).toBe(join('C', 'AppData', 'Roaming', 'jurca'))
  })
})
