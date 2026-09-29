#!/usr/bin/env node
// One command for the loop this repo's Windows dev cycle repeats constantly: build the installer,
// close the currently running Jurca, install the new build, and relaunch it. Local-dev convenience
// only -- this is not the app's auto-updater, and it never touches another machine.

import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

if (process.platform !== 'win32') {
  console.error(
    'reinstall-win is Windows-only; this platform has no packaged Jurca install to replace.'
  )
  process.exit(1)
}

const repoRoot = resolveRepoRoot()
const installerPath = join(repoRoot, 'dist', 'Jurca-windows-setup.exe')
const skipBuild = process.argv.includes('--skip-build')

function resolveRepoRoot() {
  return join(import.meta.dirname, '..', '..')
}

function run(command, args) {
  console.log(`$ ${command} ${args.join(' ')}`)
  // Why shell: pnpm on Windows is a .cmd shim, which spawnSync cannot launch without a shell.
  const result = spawnSync(command, args, { cwd: repoRoot, stdio: 'inherit', shell: true })
  if (result.status !== 0) {
    console.error(`${command} exited with code ${result.status}`, result.error ?? '')
    process.exit(result.status ?? 1)
  }
}

function runPowerShell(script) {
  const result = spawnSync('powershell.exe', ['-NoProfile', '-Command', script], {
    stdio: 'inherit'
  })
  if (result.status !== 0) {
    console.error(`powershell step exited with code ${result.status}`)
    process.exit(result.status ?? 1)
  }
}

if (!skipBuild) {
  run('pnpm', ['run', 'build:win'])
} else {
  console.log('--skip-build: reusing the existing dist/Jurca-windows-setup.exe as-is.')
}

if (!existsSync(installerPath)) {
  console.error(`No installer at ${installerPath}. Run without --skip-build first.`)
  process.exit(1)
}

// Why PowerShell here rather than Node process APIs: CloseMainWindow() is a graceful WM_CLOSE
// request (lets the app run its own shutdown/save path) that Node has no equivalent for, and the
// crashpad-handler helper process is what's actually left holding the install directory open after
// a graceful close -- both need Win32-level process inspection, not just a PID kill.
runPowerShell(
  `
  function JurcaApp { Get-CimInstance Win32_Process -Filter "Name='Jurca.exe'" | Where-Object { $_.ExecutablePath -like '*\\Programs\\Jurca\\*' } }
  Get-Process -Name Jurca -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*\\Programs\\Jurca\\*' -and $_.MainWindowHandle -ne 0 } | ForEach-Object { [void]$_.CloseMainWindow() }
  $deadline = (Get-Date).AddSeconds(20)
  while ((Get-Date) -lt $deadline -and @(JurcaApp | Where-Object { $_.CommandLine -notmatch 'crashpad-handler' }).Count -gt 0) { Start-Sleep -Milliseconds 500 }
  JurcaApp | Where-Object { $_.CommandLine -match 'crashpad-handler' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 2
  $remaining = @(JurcaApp).Count
  if ($remaining -gt 0) { Write-Error "Jurca did not close cleanly ($remaining process(es) left); close it by hand and re-run."; exit 1 }
  $p = Start-Process -FilePath '${installerPath.replaceAll("'", "''")}' -PassThru -Wait
  if ($p.ExitCode -ne 0) { Write-Error "installer exited with code $($p.ExitCode)"; exit 1 }
  Start-Process -FilePath "$env:LOCALAPPDATA\\Programs\\Jurca\\Jurca.exe"
  `
)

console.log('Done -- Jurca reinstalled and relaunched.')
