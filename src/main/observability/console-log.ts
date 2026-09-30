// Persists main-process console.warn/error and renderer console warnings/errors to
// `logs/console.ndjson`. Why: the packaged main process is GUI-subsystem with no console, so
// "See the logs" messages (renderer console.error) and main warnings otherwise reach nothing.

import { format } from 'node:util'
import { join } from 'node:path'
import { app, type WebContents } from 'electron'
import { createLocalFileSink, type LocalFileSink } from './local-file-sink'
import { getLogsDirectory } from './logs-directory'
import { redactString } from './redactor'

const MAX_MESSAGE_CHARS = 8_000

let sink: LocalFileSink | null = null

export function getConsoleLogFilePath(): string {
  return join(getLogsDirectory(), 'console.ndjson')
}

export function consoleLogRecord(
  src: 'main' | 'renderer',
  level: string,
  message: string,
  extra: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    ts: new Date().toISOString(),
    src,
    level,
    msg: redactString(message).slice(0, MAX_MESSAGE_CHARS),
    ...extra
  }
}

function attachRenderer(contents: WebContents): void {
  contents.on('console-message', (event) => {
    if (event.level !== 'warning' && event.level !== 'error') {
      return
    }
    try {
      sink?.push(
        consoleLogRecord('renderer', event.level, event.message, {
          source: event.sourceId,
          line: event.lineNumber
        })
      )
    } catch {
      /* logging must never break main */
    }
  })
}

export function installConsoleLog(): void {
  if (sink) {
    return
  }
  sink = createLocalFileSink({
    filePath: getConsoleLogFilePath(),
    maxBytes: 5 * 1024 * 1024,
    maxFiles: 3
  })
  for (const level of ['warn', 'error'] as const) {
    const original = console[level].bind(console)
    console[level] = (...args: unknown[]) => {
      original(...args)
      try {
        sink?.push(consoleLogRecord('main', level, format(...args)))
      } catch {
        /* logging must never break the caller */
      }
    }
  }
  app.on('web-contents-created', (_event, contents) => attachRenderer(contents))
}

export function shutdownConsoleLog(): void {
  sink?.close()
  sink = null
}
