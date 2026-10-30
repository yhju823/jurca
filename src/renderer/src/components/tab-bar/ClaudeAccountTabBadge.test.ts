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
    ).toMatchObject({ accountId: 'b', letter: 'BO', pinned: false, email: 'bob@x.com' })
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

  it('uses two letters of the email local part', () => {
    expect(
      resolveClaudeAccountBadge({ accounts, pinnedAccountId: null, activeAccountId: 'a' })
    ).toMatchObject({ letter: 'AL' })
    expect(
      resolveClaudeAccountBadge({
        accounts: [{ id: 'z', email: 'q@x.com' }, ...accounts],
        pinnedAccountId: null,
        activeAccountId: 'z'
      })
    ).toMatchObject({ letter: 'Q' })
  })

  it('freezes an unpinned live session to its launch account despite a new default', () => {
    expect(
      resolveClaudeAccountBadge({
        accounts,
        pinnedAccountId: null,
        activeAccountId: 'b',
        launched: { accountId: 'a', pinned: false }
      })
    ).toMatchObject({ accountId: 'a', pinned: false, letter: 'AL' })
  })

  it('keeps a pinned live session on its pin regardless of default', () => {
    expect(
      resolveClaudeAccountBadge({
        accounts,
        pinnedAccountId: 'a',
        activeAccountId: 'b',
        launched: { accountId: 'a', pinned: true }
      })
    ).toMatchObject({ accountId: 'a', pinned: true })
  })

  it('keeps a native chat on the account of its own config dir after the default moves', () => {
    expect(
      resolveClaudeAccountBadge({
        accounts,
        pinnedAccountId: null,
        activeAccountId: 'b',
        launched: { accountId: 'a', pinned: true }
      })
    ).toMatchObject({ accountId: 'a', pinned: true, letter: 'AL' })
  })

  it('tracks the live default when no session is live', () => {
    expect(
      resolveClaudeAccountBadge({
        accounts,
        pinnedAccountId: null,
        activeAccountId: 'b',
        launched: null
      })
    ).toMatchObject({ accountId: 'b' })
  })

  it('shows the durable pin for a restored session whose launch record is gone', () => {
    expect(
      resolveClaudeAccountBadge({
        accounts,
        pinnedAccountId: 'a',
        activeAccountId: 'b',
        launched: null,
        hasSession: true
      })
    ).toMatchObject({ accountId: 'a', pinned: true })
  })

  it('does not relabel an unpinned restored session with the current default', () => {
    expect(
      resolveClaudeAccountBadge({
        accounts,
        pinnedAccountId: null,
        activeAccountId: 'b',
        launched: null,
        hasSession: true
      })
    ).toBeNull()
  })

  it('color index is stable', () => {
    expect(claudeAccountColorIndex('abc')).toBe(claudeAccountColorIndex('abc'))
  })
})
