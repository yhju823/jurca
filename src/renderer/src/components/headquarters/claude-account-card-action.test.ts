import { describe, expect, it } from 'vitest'
import { decideClaudeAccountCardAction } from './claude-account-card-action'

describe('decideClaudeAccountCardAction', () => {
  it('sets the default when a different account is clicked', () => {
    expect(decideClaudeAccountCardAction({ clickedAccountId: 'b', activeAccountId: 'a' })).toBe(
      'set-default'
    )
  })

  it('does not re-select the account that is already the default', () => {
    expect(decideClaudeAccountCardAction({ clickedAccountId: 'a', activeAccountId: 'a' })).toBe(
      'already-current'
    )
  })

  it('handles the system default (null) on either side', () => {
    expect(decideClaudeAccountCardAction({ clickedAccountId: 'b', activeAccountId: null })).toBe(
      'set-default'
    )
    expect(decideClaudeAccountCardAction({ clickedAccountId: null, activeAccountId: null })).toBe(
      'already-current'
    )
  })
})
