import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { on: vi.fn() } }))

import { consoleLogRecord } from './console-log'

describe('consoleLogRecord', () => {
  it('redacts secrets and bounds message size', () => {
    const record = consoleLogRecord(
      'renderer',
      'error',
      `key sk-ant-api03-SECRETSECRET${'A'.repeat(40)} ${'x'.repeat(20_000)}`,
      {
        line: 3
      }
    )
    expect(record).toMatchObject({ src: 'renderer', level: 'error', line: 3 })
    expect(record.msg).not.toContain('SECRETSECRET')
    expect((record.msg as string).length).toBeLessThanOrEqual(8_000)
  })
})
