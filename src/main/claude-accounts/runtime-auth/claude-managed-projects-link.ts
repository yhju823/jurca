import {
  constants,
  copyFileSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmdirSync,
  symlinkSync,
  unlinkSync,
  type Stats
} from 'node:fs'
import { dirname, join, relative } from 'node:path'

function lstatOrNull(path: string): Stats | null {
  try {
    return lstatSync(path)
  } catch {
    return null
  }
}

function samePath(a: string, b: string): boolean {
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

function listFiles(dir: string): string[] | null {
  const files: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      const nested = listFiles(path)
      if (!nested) {
        return null
      }
      files.push(...nested)
    } else if (entry.isFile()) {
      files.push(path)
    } else {
      return null
    }
  }
  return files
}

function sameBytes(a: string, b: string): boolean {
  return readFileSync(a).equals(readFileSync(b))
}

function removeEmptyDirs(dir: string): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      removeEmptyDirs(join(dir, entry.name))
    }
  }
  rmdirSync(dir)
}

/** Copy every file, verify it, and only then delete the originals; any conflict keeps the source dir intact. */
function migrateProjectsDir(source: string, target: string): boolean {
  const files = listFiles(source)
  if (!files) {
    return false
  }
  const copied: string[] = []
  try {
    for (const file of files) {
      const dest = join(target, relative(source, file))
      if (lstatOrNull(dest)) {
        // Why: an identical destination is a file an earlier interrupted migration already copied.
        if (!sameBytes(file, dest)) {
          throw new Error(`transcript conflict at ${dest}`)
        }
        continue
      }
      mkdirSync(dirname(dest), { recursive: true })
      copyFileSync(file, dest, constants.COPYFILE_EXCL)
      copied.push(dest)
      if (!sameBytes(file, dest)) {
        throw new Error(`copy verification failed for ${dest}`)
      }
    }
  } catch (error) {
    for (const dest of copied) {
      unlinkSync(dest)
    }
    throw error
  }
  for (const file of files) {
    unlinkSync(file)
  }
  removeEmptyDirs(source)
  return true
}

/**
 * Point a managed account dir's `projects` at the runtime dir's, so a chat keeps one transcript
 * whether it launches from ~/.claude (its account is the default) or from its managed dir.
 * False means the managed dir must keep its own projects and the chat stays on it.
 */
export function linkClaudeManagedProjectsDir(
  managedDir: string,
  runtimeDir: string,
  options: { canMigrate: boolean }
): boolean {
  const target = join(runtimeDir, 'projects')
  const link = join(managedDir, 'projects')
  try {
    mkdirSync(target, { recursive: true })
    const stat = lstatOrNull(link)
    if (stat?.isSymbolicLink()) {
      return samePath(realpathSync(link), realpathSync(target))
    }
    if (stat) {
      // Why: a live CLI on the managed dir may still be appending to a transcript being moved.
      if (!options.canMigrate || !stat.isDirectory() || !migrateProjectsDir(link, target)) {
        return false
      }
    }
    symlinkSync(target, link, 'junction')
    return true
  } catch (error) {
    console.warn('[claude-accounts] Keeping managed Claude projects dir unlinked:', error)
    return false
  }
}

/** Must run before any recursive delete of a managed dir so it can never reach ~/.claude/projects. */
export function unlinkClaudeManagedProjectsDir(managedDir: string): void {
  const link = join(managedDir, 'projects')
  if (lstatOrNull(link)?.isSymbolicLink()) {
    unlinkSync(link)
  }
}
