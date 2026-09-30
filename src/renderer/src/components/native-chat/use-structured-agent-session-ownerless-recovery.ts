import { useCallback, useRef, useState } from 'react'
import { translate } from '@/i18n/i18n'

/**
 * A send refused because the session has no live owner (its provider child died or was released)
 * resumes the session. The re-send needs nothing here: the resumed session publishes a new fence,
 * which requeues the blocked message under its own operation id.
 *
 * One in-flight attempt per message; a settled attempt clears itself so the user's Retry earns another.
 */
export function useOwnerlessSendRecovery(sessionId: string, reacquireSession: () => Promise<void>) {
  const attemptedIdRef = useRef<string | null>(null)
  const [failure, setFailure] = useState<{ sessionId: string; message: string } | null>(null)
  const onSendRefused = useCallback(
    (code: string, clientMessageId: string): void => {
      if (
        code !== 'agent_session_ownership_unknown' ||
        attemptedIdRef.current === clientMessageId
      ) {
        return
      }
      attemptedIdRef.current = clientMessageId
      reacquireSession().then(
        () => {
          // Why: re-acquire can resolve without restarting (host already holds a child), so a later refusal must retry.
          attemptedIdRef.current = null
          setFailure(null)
        },
        (caught: unknown) => {
          attemptedIdRef.current = null
          setFailure({
            sessionId,
            message: translate(
              'components.native.chat.NativeChatStructuredSession.restartFailed',
              'Could not restart this chat: {{reason}}',
              { reason: caught instanceof Error ? caught.message : String(caught) }
            )
          })
        }
      )
    },
    [reacquireSession, sessionId]
  )
  return { onSendRefused, error: failure?.sessionId === sessionId ? failure.message : null }
}
