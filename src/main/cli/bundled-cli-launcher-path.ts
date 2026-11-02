import { join } from 'node:path'

// Keep Jurca's launcher names separate from the official Orca installation on every platform.
export const LINUX_CLI_COMMAND_NAME = 'jurca-ide'

// Keep path-only callers independent of cli-installer's Electron dependency.
export function getBundledLauncherPath(
  platform: NodeJS.Platform,
  resourcesPath: string
): string | null {
  if (platform === 'darwin') {
    return join(resourcesPath, 'bin', 'jurca')
  }
  if (platform === 'linux') {
    return join(resourcesPath, 'bin', LINUX_CLI_COMMAND_NAME)
  }
  if (platform === 'win32') {
    return join(resourcesPath, 'bin', 'jurca.exe')
  }
  return null
}
