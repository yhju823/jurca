# Jurca — Company Office UI Plan

> **Superseded:** the rank/office wording described below (Team Lead / Team Member, headquarters,
> branch office, meeting room, etc.) was removed; the UI is back to plain Orca-style projects / workspaces /
> sessions wording. Only the color theme (`main.css` tokens), Jurca branding, and the top usage strip with
> per-account Claude cards were kept. The sections below are historical.

Fork of `stablyai/orca`. Display-layer only reskin: Orca's internal types, stores, IPC,
and orchestration data keep their existing names. Only what the user *reads* changes.

## 1. Existing screen structure

`AppWorkspaceShell.tsx` already renders the three columns this plan needs:

| Column | Component | Content today |
| --- | --- | --- |
| Left | `components/Sidebar.tsx` → `components/sidebar/index` | repos → worktrees → agent rows (`WorktreeCard`, `WorktreeCardAgents`) |
| Center | `TerminalWorkbenchContainer` + `ActivePage` | terminal/chat/agent panes; `Landing.tsx` when no worktree is active |
| Right | `components/right-sidebar/` | file tree, changes, AI vault, activity bar |

Provider usage lives in `components/status-bar/` (`InlineProviderUsage`, `UsageRosterPanel`,
`ProviderDetailsMenu`) over `useAppStore(s => s.rateLimits)` typed by
`src/shared/rate-limit-types.ts` (`ProviderRateLimits`: `session`/`weekly`/`monthly`
windows with `usedPercent`, `resetsAt`, `resetDescription`, plus `planType`, `status`, `error`).

Design tokens: `assets/main.css` — `:root` (light, L132), `.dark` (L256), `@theme inline` (L43).
Existing state tokens to reuse: `--workspace-status-done|review|progress`, `--agent-question`,
`--status-success`, `--destructive`.

## 2. New information structure

Company vocabulary is a **display mapping**, never a rename of code identifiers:

| Orca concept | Displayed as | Original term kept as |
| --- | --- | --- |
| App / all repos | AI 개발 본부 | — |
| Project / Repository | 지사 사무실 | `· Project` suffix / tooltip |
| Workspace / Worktree | 업무 공간 | `· Workspace` suffix / tooltip |
| Session | 회의실 | `· Session` suffix / tooltip |
| Coordinator agent | 팀장 | `· Coordinator` tooltip |
| Dispatched worker | 팀원 | `· Worker` tooltip |

Agent状態 labels map from existing agent state, no new state machine:
근무 중 / 지시 대기 / 검토 대기 / 질문 있음 / 완료 / 오류.

**Top band — 본부 사용량 스트립.** New `components/headquarters/HeadquartersUsageStrip.tsx`,
a horizontal row of per-provider cards rendered on `Landing.tsx` (the本부 dashboard shown when
no session is selected). Each card: provider icon + name, tightest-window `usedPercent`,
progress bar, `planType`, window usage/remaining, reset countdown. Data comes only from
`s.rateLimits`; missing values render `정보 없음` / `측정 불가`. Reuse
`status-bar/tooltip.tsx` (`ProviderIcon`, `barColor`, `formatResetCountdown`, `getWindowSections`),
`status-bar/usage-roster-formatting.ts` (`formatPlanLabel`, `usageTextColorClass`),
`shared/usage-percentage-display.ts` and `hooks/useResetCountdownClock`. No new fetching.

**Left** — 본부 헤더 + 지사 사무실(repo) → 회의실(worktree) tree with 팀장/팀원 counts derived
from existing agent rows, status dot, notification badge, existing search/filter kept.

**Center** — 회의실 header (name, linked 지사, branch/task) + participating 팀장·팀원 chips +
the existing chat/terminal/agent surfaces untouched. Question/approval-waiting state gets
prominent treatment via the existing `--agent-question` token.

**Right** — unchanged panels, relabeled headers only (파일 트리 / 변경 파일 / 작업 요약 / Git 상태).

**Palette** — deep navy / charcoal / slate chrome, blue-teal accent, amber caution, red error.
Adjust the existing token *values* in `main.css` `:root` and `.dark`; do not add a parallel
token set and do not hardcode hex in components. Dark mode is the reference; light mode must
stay legible. No gradients, neon, or illustration.

Avatars: provider logo, person initials, or a flat Lucide icon. No characters.

## 3. Files in scope

- `src/renderer/src/assets/main.css` — token values only (both `:root` and `.dark`)
- `src/renderer/src/components/headquarters/` — new usage strip + status-label mapping
- `src/renderer/src/components/Landing.tsx` — mount the usage strip
- `src/renderer/src/components/sidebar/**` — labels, counts, status
- `src/renderer/src/components/right-sidebar/**` — panel headers
- `src/renderer/src/app-shell/**` — only if the shell must pass new layout props
- `src/renderer/src/i18n/locales/{ko,en}.json` + `i18n/` — all new copy through `translate()`
- renderer stores/tests touched by the above
- packaging identity: `package.json` / `electron-builder` config, `main`'s app id, protocol
  scheme and auto-update disable (the only allowed `main/` change)

Out of scope: `src/main`, `src/preload`, `relay`, `mobile`, remote wire formats, agent
execution logic — except the packaging identity above.

## 4. Behavior that must not change

Project/workspace/session/agent creation, dispatch and orchestration; terminal and chat panes;
git/diff/review flows; SSH and folder-workspace paths; usage numbers must equal what the
status bar already shows; persisted UI state survives restart.

## 5. Packaging

Product `Jurca`, executable `Jurca`, installer `Jurca-windows-setup.exe`, distinct appId,
distinct protocol scheme, distinct userData dir, official auto-update feed disabled. Must
install and run side by side with official Orca without touching its data, shortcuts,
CLI registration, daemon, or uninstaller.

## 6. Verification

During work: `pnpm tc`, `pnpm run check:code-quality:changed`, `pnpm test <changed>`.
Final: `pnpm lint`, `pnpm tc`, `pnpm test`, `pnpm build:win`.
UI: `$electron` skill + Playwright/CDP, background only (`ORCA_BACKGROUND_LAUNCH=1`),
hidden-renderer CDP screenshots at 1280×720, 1440×900, 1920×1080, dark and light, covering:
no project / multiple projects / no session / multiple running sessions / worker busy /
question-waiting / done / error / usage present / usage missing / after restart.

## 7. Done when

Source at `E:\source\jurca-app` (origin `yhju823/jurca` private, upstream `stablyai/orca`,
branch `custom/company-office-ui`), UI bound to real data, all four final checks green,
Windows installer produced, screenshots captured, work committed. MIT LICENSE and the
`Lovecast Inc.` copyright notice stay intact.
