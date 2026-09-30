import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  attachClaudeLivePtyPersistence,
  beginClaudeAuthSwitch,
  confirmSeededClaudeLivePtys,
  endClaudeAuthSwitch,
  hasLiveClaudePtys,
  isClaudeAccountHeldByPinnedPty,
  isClaudeAccountPossiblyHeld,
  isClaudeAuthSwitchInProgress,
  markClaudePtyExited,
  markClaudePtySpawned,
  markClaudeStructuredChildExited,
  markClaudeStructuredChildSpawned,
  noteClaudeAccountLeavingDefault,
  onLiveClaudePtysDrained,
  seedLiveClaudePtysFromPersistence
} from './live-pty-gate'

describe('Claude live PTY gate', () => {
  afterEach(() => {
    markClaudePtyExited('live-claude-pty')
    markClaudePtyExited('seeded-pty-1')
    markClaudePtyExited('seeded-pty-2')
    markClaudePtyExited('pinned-pty')
    confirmSeededClaudeLivePtys([])
    attachClaudeLivePtyPersistence(null)
    endClaudeAuthSwitch()
  })

  it('allows switching while Claude PTYs are live', () => {
    markClaudePtySpawned('live-claude-pty')

    beginClaudeAuthSwitch()

    expect(isClaudeAuthSwitchInProgress()).toBe(true)
  })

  it('holds the account a frozen structured chat runs in until the child exits', () => {
    markClaudeStructuredChildSpawned('child-1', 'account-b')

    expect(isClaudeAccountHeldByPinnedPty('account-b')).toBe(true)
    expect(hasLiveClaudePtys()).toBe(true)

    markClaudeStructuredChildExited('child-1')

    expect(isClaudeAccountHeldByPinnedPty('account-b')).toBe(false)
    expect(hasLiveClaudePtys()).toBe(false)
  })

  it('tracks the account a pinned PTY holds until it exits', () => {
    markClaudePtySpawned('live-claude-pty', 'account-b')

    expect(isClaudeAccountHeldByPinnedPty('account-b')).toBe(true)
    expect(isClaudeAccountHeldByPinnedPty('account-a')).toBe(false)

    markClaudePtyExited('live-claude-pty')
    expect(isClaudeAccountHeldByPinnedPty('account-b')).toBe(false)
  })

  it('does not treat an account as held because another account has a pinned PTY', () => {
    markClaudePtySpawned('pinned-pty', 'account-b')
    noteClaudeAccountLeavingDefault('account-a')

    expect(isClaudeAccountPossiblyHeld('account-a')).toBe(false)
    expect(isClaudeAccountPossiblyHeld('account-b')).toBe(true)
  })

  it('holds a default switched away from while unpinned PTYs are live, until they drain', () => {
    markClaudePtySpawned('pinned-pty', 'account-b')
    markClaudePtySpawned('live-claude-pty')
    noteClaudeAccountLeavingDefault('account-a')

    expect(isClaudeAccountPossiblyHeld('account-a')).toBe(true)
    expect(isClaudeAccountPossiblyHeld('account-c')).toBe(false)

    markClaudePtyExited('live-claude-pty')

    expect(isClaudeAccountPossiblyHeld('account-a')).toBe(false)
  })

  it('treats every account as held while restart-surviving PTYs of unknown pin are live', () => {
    seedLiveClaudePtysFromPersistence(['seeded-pty-1', 'seeded-pty-2'])
    expect(isClaudeAccountPossiblyHeld('account-a')).toBe(true)

    confirmSeededClaudeLivePtys(['seeded-pty-1'])
    expect(isClaudeAccountPossiblyHeld('account-a')).toBe(true)

    markClaudePtyExited('seeded-pty-1')
    expect(isClaudeAccountPossiblyHeld('account-a')).toBe(false)
  })

  it('still rejects overlapping account switches', () => {
    beginClaudeAuthSwitch()

    expect(() => beginClaudeAuthSwitch()).toThrow('already in progress')
  })

  it('counts seeded session ids as live until confirmed dead', () => {
    seedLiveClaudePtysFromPersistence(['seeded-pty-1', 'seeded-pty-2'])

    expect(hasLiveClaudePtys()).toBe(true)

    confirmSeededClaudeLivePtys(['seeded-pty-1'])

    expect(hasLiveClaudePtys()).toBe(true)

    confirmSeededClaudeLivePtys([])

    expect(hasLiveClaudePtys()).toBe(true)

    markClaudePtyExited('seeded-pty-1')

    expect(hasLiveClaudePtys()).toBe(false)
  })

  it('releases seeded ids the daemon no longer knows', () => {
    const removeClaudeLivePtySessionId = vi.fn()
    attachClaudeLivePtyPersistence({
      addClaudeLivePtySessionId: vi.fn(),
      removeClaudeLivePtySessionId
    })
    seedLiveClaudePtysFromPersistence(['seeded-pty-1', 'seeded-pty-2'])

    confirmSeededClaudeLivePtys(['seeded-pty-2'])

    expect(hasLiveClaudePtys()).toBe(true)
    expect(removeClaudeLivePtySessionId).toHaveBeenCalledWith('seeded-pty-1')
    expect(removeClaudeLivePtySessionId).not.toHaveBeenCalledWith('seeded-pty-2')
  })

  it('keeps a seeded id confirmed by a real spawn out of later pruning', () => {
    seedLiveClaudePtysFromPersistence(['seeded-pty-1'])
    markClaudePtySpawned('seeded-pty-1')

    confirmSeededClaudeLivePtys([])

    expect(hasLiveClaudePtys()).toBe(true)
  })

  it('notifies drain listeners only when the last live Claude PTY exits', () => {
    const onDrained = vi.fn()
    const unsubscribe = onLiveClaudePtysDrained(onDrained)
    try {
      markClaudePtySpawned('live-claude-pty')
      markClaudePtySpawned('seeded-pty-1')

      markClaudePtyExited('live-claude-pty')
      expect(onDrained).not.toHaveBeenCalled()

      markClaudePtyExited('seeded-pty-1')
      expect(onDrained).toHaveBeenCalledTimes(1)

      // Why: exits with no live PTYs left must not fire again — the drain
      // signal marks the 1 -> 0 transition, not every teardown call.
      markClaudePtyExited('seeded-pty-1')
      expect(onDrained).toHaveBeenCalledTimes(1)
    } finally {
      unsubscribe()
    }
  })

  it('notifies drain listeners when seed reconciliation releases the last live id', () => {
    const onDrained = vi.fn()
    const unsubscribe = onLiveClaudePtysDrained(onDrained)
    try {
      seedLiveClaudePtysFromPersistence(['seeded-pty-1'])

      confirmSeededClaudeLivePtys([])

      expect(onDrained).toHaveBeenCalledTimes(1)
    } finally {
      unsubscribe()
    }
  })

  it('stops notifying an unsubscribed drain listener', () => {
    const onDrained = vi.fn()
    const unsubscribe = onLiveClaudePtysDrained(onDrained)
    unsubscribe()

    markClaudePtySpawned('live-claude-pty')
    markClaudePtyExited('live-claude-pty')

    expect(onDrained).not.toHaveBeenCalled()
  })

  it('persists spawns and exits when persistence is attached', () => {
    const addClaudeLivePtySessionId = vi.fn()
    const removeClaudeLivePtySessionId = vi.fn()
    attachClaudeLivePtyPersistence({
      addClaudeLivePtySessionId,
      removeClaudeLivePtySessionId
    })

    markClaudePtySpawned('live-claude-pty')
    expect(addClaudeLivePtySessionId).toHaveBeenCalledWith('live-claude-pty')

    markClaudePtyExited('live-claude-pty')
    expect(removeClaudeLivePtySessionId).toHaveBeenCalledWith('live-claude-pty')
  })
})
