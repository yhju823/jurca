import { translate } from '@/i18n/i18n'

export type OfficeAgentState =
  | 'working'
  | 'monitoring'
  | 'blocked'
  | 'waiting'
  | 'interrupted'
  | 'failed'
  | 'done'
  | 'idle'
  | 'unverifiable'
  | 'permission'

export const officeVocabulary = {
  app: () => translate('company.office.app', 'AI Development HQ'),
  project: () => translate('company.office.project', 'Branch Office · Project'),
  workspace: () => translate('company.office.workspace', 'Team Space · Workspace'),
  session: () => translate('company.office.session', 'Meeting Room · Session'),
  coordinator: () => translate('company.office.coordinator', 'Team Lead · Coordinator'),
  worker: () => translate('company.office.worker', 'Team Member · Worker'),
  participantRole: (role: 'lead' | 'member'): string =>
    translate(
      role === 'lead' ? 'company.office.participantLead' : 'company.office.participantMember',
      role === 'lead' ? 'Team Lead' : 'Team Member'
    ),
  participantSummary: (leadCount: number, memberCount: number): string =>
    translate('company.office.participants', 'Team Lead {{value0}} · Team Member {{value1}}', {
      value0: leadCount,
      value1: memberCount
    }),
  self: () => translate('company.office.self', 'Me'),
  agent: (provider: string): string =>
    translate('company.office.agent', 'Team Lead · {{value0}}', { value0: provider }),
  explorer: () => translate('company.office.explorer', 'Work Materials'),
  changes: () => translate('company.office.changes', 'Changed Files'),
  summary: () => translate('company.office.summary', 'Work Summary'),
  gitStatus: () => translate('company.office.gitStatus', 'Git Status'),
  usage: () => translate('company.office.usage', 'HQ usage'),
  chooseProviders: () => translate('company.office.chooseProviders', 'Choose providers'),
  providerLimit: () =>
    translate(
      'company.office.providerLimit',
      'Select up to 3 providers. Extra choices are disabled.'
    ),
  window: (label: '5h' | 'wk' | 'mo'): string =>
    translate(
      `company.office.window.${label}`,
      label === '5h' ? '5 hours' : label === 'wk' ? 'Weekly' : 'Monthly'
    ),
  noUsage: () => translate('company.office.noUsage', 'Usage information unavailable'),
  noData: () => translate('company.office.noData', 'No information'),
  unmeasurable: () => translate('company.office.unmeasurable', 'Not measurable'),
  used: () => translate('company.office.used', 'used'),
  reset: () => translate('company.office.reset', 'Resets'),
  createWorkspace: (isMeetingRoom: boolean): string =>
    translate(
      isMeetingRoom ? 'company.office.createMeetingRoom' : 'company.office.createWorkspace',
      isMeetingRoom ? 'Create meeting room' : 'Create team space'
    ),
  registerBranchOffice: () =>
    translate('company.office.registerBranchOffice', 'Register branch office'),
  moveUpWorkspace: () => translate('company.office.moveUpWorkspace', 'Move up meeting room'),
  moveDownWorkspace: () => translate('company.office.moveDownWorkspace', 'Move down meeting room'),
  noRooms: () => translate('company.office.noRooms', 'No workspaces found'),
  roomSummary: (roomCount: number, activeCount?: number): string =>
    activeCount === undefined
      ? translate('company.office.rooms', '{{value0}} rooms', { value0: roomCount })
      : translate('company.office.roomsWithActive', '{{value0}} rooms · {{value1}} working', {
          value0: roomCount,
          value1: activeCount
        }),
  workerCount: (count: number): string =>
    translate('company.office.workerCount', '{{value0}} team members', { value0: count }),
  state: (state: OfficeAgentState): string => {
    switch (state) {
      case 'working':
        return translate('company.office.agentState.working', 'Working')
      case 'monitoring':
        return translate('company.office.agentState.monitoring', 'Monitoring background tasks')
      case 'waiting':
        return translate('company.office.agentState.waiting', 'Waiting for input')
      case 'idle':
        return translate('company.office.agentState.idle', 'Idle')
      case 'unverifiable':
        return translate('company.office.agentState.unverifiable', 'No recent update')
      case 'blocked':
        return translate('company.office.agentState.blocked', 'Blocked')
      case 'permission':
        return translate('company.office.agentState.permission', 'Needs attention')
      case 'done':
        return translate('company.office.agentState.done', 'Done')
      case 'interrupted':
        return translate('company.office.agentState.interrupted', 'Interrupted')
      case 'failed':
        return translate('company.office.agentState.failed', 'Failed')
    }
  },
  stateShort: (state: OfficeAgentState): string => {
    switch (state) {
      case 'working':
      case 'monitoring':
        return translate('company.office.agentState.workingShort', 'Working')
      case 'waiting':
        return translate('company.office.agentState.waitingShort', 'Waiting')
      case 'blocked':
        return translate('company.office.agentState.blockedShort', 'Awaiting review')
      case 'permission':
        return translate('company.office.agentState.permissionShort', 'Needs attention')
      case 'idle':
        return translate('company.office.agentState.idleShort', 'Idle')
      case 'unverifiable':
        return translate('company.office.agentState.unverifiableShort', 'No recent update')
      case 'done':
        return translate('company.office.agentState.doneShort', 'Done')
      case 'interrupted':
        return translate('company.office.agentState.interruptedShort', 'Interrupted')
      case 'failed':
        return translate('company.office.agentState.failedShort', 'Failed')
    }
  },
  stateWithOriginal: (state: OfficeAgentState): string => officeVocabulary.state(state)
}
