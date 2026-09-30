// @vitest-environment happy-dom

import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentSessionWireRefusalCode } from '../../../../shared/agent-session-wire'

const mocks = vi.hoisted(() => ({ call: vi.fn() }))

vi.mock('@/runtime/structured-agent-session-client', () => ({
  callStructuredAgentSession: mocks.call
}))

import { useStructuredAgentSessionOutbox } from './use-structured-agent-session-outbox'
import { useOwnerlessSendRecovery } from './use-structured-agent-session-ownerless-recovery'

const LOCAL_TARGET = { kind: 'local' } as const

function refused(code: AgentSessionWireRefusalCode) {
  return { ok: false, refusal: { code, message: code } }
}

function accepted(fence: number) {
  return {
    ok: true,
    replayed: false,
    fence,
    cursor: { epoch: 'epoch-1', sequence: fence },
    value: {
      clientMessageId: 'client-1',
      submission: {
        clientMessageId: 'client-1',
        fence,
        payloadFingerprint: 'fingerprint',
        dispatchState: 'accepted',
        providerItemId: 'provider-1',
        reason: null,
        submittedAt: fence,
        resolvedAt: fence
      }
    }
  }
}

/** The wiring useStructuredAgentSession performs, without its read/hold transports. */
function useSendWithRecovery(fence: number, reacquireSession: () => Promise<void>) {
  const recovery = useOwnerlessSendRecovery('session-1', reacquireSession)
  const outbox = useStructuredAgentSessionOutbox({
    sessionId: 'session-1',
    target: LOCAL_TARGET,
    fence,
    submissions: [],
    onSendRefused: recovery.onSendRefused
  })
  return { outbox, recovery }
}

function operationIds(): string[] {
  return mocks.call.mock.calls.map(
    (call) => (call[2] as { envelope: { clientOperationId: string } }).envelope.clientOperationId
  )
}

describe('useOwnerlessSendRecovery', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('resumes an ownerless session and delivers the refused message on the new fence', async () => {
    mocks.call
      .mockResolvedValueOnce(refused('agent_session_ownership_unknown'))
      .mockResolvedValueOnce(accepted(2))
    const reacquireSession = vi.fn(async () => {})
    const { result, rerender } = renderHook(
      ({ fence }) => useSendWithRecovery(fence, reacquireSession),
      { initialProps: { fence: 1 } }
    )

    act(() => expect(result.current.outbox.send('hello')).toBe(true))
    await waitFor(() => expect(reacquireSession).toHaveBeenCalledTimes(1))

    // The resumed session publishes its new fence, which requeues the blocked message.
    rerender({ fence: 2 })
    await waitFor(() => expect(mocks.call).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(result.current.outbox.outbox).toHaveLength(0))
    expect(result.current.recovery.error).toBeNull()
    // The same operation id is re-sent, so the host can never deliver it twice.
    expect(operationIds()[1]).toBe(operationIds()[0])
    expect(mocks.call.mock.calls[1]?.[2]).toMatchObject({ envelope: { expectedRuntimeFence: 2 } })
  })

  it('names why the session could not be resumed and tries again on a manual retry', async () => {
    mocks.call
      .mockResolvedValueOnce(refused('agent_session_ownership_unknown'))
      .mockResolvedValueOnce(refused('agent_session_ownership_unknown'))
    const reacquireSession = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('provider unavailable'))
      .mockResolvedValueOnce(undefined)
    const { result } = renderHook(() => useSendWithRecovery(1, reacquireSession))

    act(() => expect(result.current.outbox.send('hello')).toBe(true))
    await waitFor(() => expect(result.current.recovery.error).toContain('provider unavailable'))
    // The blocked head is not re-sent on its own.
    expect(reacquireSession).toHaveBeenCalledTimes(1)
    expect(mocks.call).toHaveBeenCalledTimes(1)

    act(() => result.current.outbox.retry(result.current.outbox.outbox[0]!.clientMessageId))
    await waitFor(() => expect(reacquireSession).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(result.current.recovery.error).toBeNull())
  })

  it('retries a repeated refusal after a re-acquire that resolved without restarting', async () => {
    mocks.call
      .mockResolvedValueOnce(refused('agent_session_ownership_unknown'))
      .mockResolvedValueOnce(refused('agent_session_ownership_unknown'))
    const reacquireSession = vi.fn(async () => {})
    const { result } = renderHook(() => useSendWithRecovery(1, reacquireSession))

    act(() => expect(result.current.outbox.send('hello')).toBe(true))
    await waitFor(() => expect(reacquireSession).toHaveBeenCalledTimes(1))
    await act(async () => {})

    act(() => result.current.outbox.retry(result.current.outbox.outbox[0]!.clientMessageId))
    await waitFor(() => expect(reacquireSession).toHaveBeenCalledTimes(2))
  })

  it('leaves other refusals alone', async () => {
    mocks.call.mockResolvedValueOnce(refused('agent_session_checkpoint_stale'))
    const reacquireSession = vi.fn(async () => {})
    const { result } = renderHook(() => useSendWithRecovery(1, reacquireSession))

    act(() => expect(result.current.outbox.send('hello')).toBe(true))
    await waitFor(() => expect(result.current.outbox.error).toBe('agent_session_checkpoint_stale'))

    expect(reacquireSession).not.toHaveBeenCalled()
  })
})
