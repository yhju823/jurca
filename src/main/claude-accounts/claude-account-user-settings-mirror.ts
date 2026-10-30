import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { defaultClaudeConfigDir } from '../claude/claude-config-dir-pin'

type JsonObject = Record<string, unknown>

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function readJsonObject(path: string): Promise<JsonObject | null> {
  try {
    const parsed: unknown = JSON.parse(await readFile(path, 'utf8'))
    return isJsonObject(parsed) ? parsed : null
  } catch {
    return null
  }
}

async function readText(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8')
  } catch {
    return null
  }
}

// Why: a pinned account dir has its own settings.json, so without the user's hooks and statusLine its sessions report no id and no usage.
export async function mirrorUserClaudeSettingsIntoConfigDir(
  configDir: string,
  userConfigDir: string = defaultClaudeConfigDir()
): Promise<void> {
  const samePath =
    process.platform === 'win32'
      ? resolve(configDir).toLowerCase() === resolve(userConfigDir).toLowerCase()
      : resolve(configDir) === resolve(userConfigDir)
  if (samePath) {
    return
  }
  let tempPath: string | null = null
  try {
    const userSettings = await readJsonObject(join(userConfigDir, 'settings.json'))
    if (!userSettings) {
      return
    }
    const targetPath = join(configDir, 'settings.json')
    const accountSettings = (await readJsonObject(targetPath)) ?? {}
    const merged = { ...accountSettings, ...userSettings }
    const serialized = JSON.stringify(merged, null, 2)
    const current = await readText(targetPath)
    if (current !== null && current.trim() === serialized) {
      return
    }
    tempPath = `${targetPath}.${process.pid}.${randomUUID()}.tmp`
    await writeFile(tempPath, serialized, 'utf8')
    await rename(tempPath, targetPath)
  } catch (error) {
    console.warn('[claude-accounts] settings mirror failed', error)
    if (tempPath) {
      await rm(tempPath, { force: true }).catch(() => {})
    }
  }
}
