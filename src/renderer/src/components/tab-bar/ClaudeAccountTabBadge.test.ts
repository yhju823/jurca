import { describe, expect, it } from 'vitest'
import { claudeAccountColorIndex, resolveClaudeAccountBadge } from './ClaudeAccountTabBadge'

const accounts = [
  { id: 'a', email: 'alice@x.com' },
  { id: 'b', email: 'bob@x.com' }
]

describe('resolveClaudeAccountBadge', () => {
  it('hides with fewer than two accounts', () => {
    expect(
      resolveClaudeAccountBadge({
        accounts: accounts.slice(0, 1),
        pinnedAccountId: null,
        activeAccountId: 'a'
      })
    ).toBeNull()
  })

  it('follows the active account when unpinned', () => {
    expect(
      resolveClaudeAccountBadge({ accounts, pinnedAccountId: null, activeAccountId: 'b' })
    ).toMatchObject({ accountId: 'b', letter: 'B', pinned: false, email: 'bob@x.com' })
  })

  it('prefers the pin and tolerates a deleted account', () => {
    expect(
      resolveClaudeAccountBadge({ accounts, pinnedAccountId: 'a', activeAccountId: 'b' })
    ).toMatchObject({ accountId: 'a', pinned: true })
    expect(
      resolveClaudeAccountBadge({ accounts, pinnedAccountId: 'gone', activeAccountId: 'b' })
    ).toMatchObject({ email: null, letter: '?', pinned: true })
  })

  it('hides when no account resolves', () => {
    expect(
      resolveClaudeAccountBadge({ accounts, pinnedAccountId: null, activeAccountId: null })
    ).toBeNull()
  })

  it('color index is stable', () => {
    expect(claudeAccountColorIndex('abc')).toBe(claudeAccountColorIndex('abc'))
  })
})
