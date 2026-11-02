// @vitest-environment happy-dom

import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useOwnerlessSendRecovery } from './use-structured-agent-session-ownerless-recovery'

describe('useOwnerlessSendRecovery', () => {
  it('resumes an ownerless session when a send is refused for it', async () => {
    const reacquireSession = vi.fn(async () => {})
    const { result } = renderHook(() => useOwnerlessSendRecovery('session-1', reacquireSession))

    act(() => result.current.onSendRefused('agent_session_ownership_unknown', 'msg-1'))
    await waitFor(() => expect(reacquireSession).toHaveBeenCalledTimes(1))
    expect(result.current.error).toBeNull()
  })

  it('names why the session could not be resumed and tries again on the next refusal', async () => {
    const reacquireSession = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('provider unavailable'))
      .mockResolvedValueOnce(undefined)
    const { result } = renderHook(() => useOwnerlessSendRecovery('session-1', reacquireSession))

    act(() => result.current.onSendRefused('agent_session_ownership_unknown', 'msg-1'))
    await waitFor(() => expect(result.current.error).toContain('provider unavailable'))
    expect(reacquireSession).toHaveBeenCalledTimes(1)

    act(() => result.current.onSendRefused('agent_session_ownership_unknown', 'msg-1'))
    await waitFor(() => expect(reacquireSession).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(result.current.error).toBeNull())
  })

  it('retries a repeated refusal after a re-acquire that resolved without restarting', async () => {
    const reacquireSession = vi.fn(async () => {})
    const { result } = renderHook(() => useOwnerlessSendRecovery('session-1', reacquireSession))

    act(() => result.current.onSendRefused('agent_session_ownership_unknown', 'msg-1'))
    await waitFor(() => expect(reacquireSession).toHaveBeenCalledTimes(1))
    await act(async () => {})

    act(() => result.current.onSendRefused('agent_session_ownership_unknown', 'msg-1'))
    await waitFor(() => expect(reacquireSession).toHaveBeenCalledTimes(2))
  })

  it('leaves other refusals alone', () => {
    const reacquireSession = vi.fn(async () => {})
    const { result } = renderHook(() => useOwnerlessSendRecovery('session-1', reacquireSession))

    act(() => result.current.onSendRefused('agent_session_checkpoint_stale', 'msg-1'))

    expect(reacquireSession).not.toHaveBeenCalled()
  })
})
