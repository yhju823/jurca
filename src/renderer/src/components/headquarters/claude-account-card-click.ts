import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { selectClaudeProviderAccount } from '@/runtime/runtime-provider-accounts-client'
import { useAppStore } from '@/store'
import { decideClaudeAccountCardAction } from './claude-account-card-action'

type AppState = ReturnType<typeof useAppStore.getState>

function activeClaudeAccountId(state: AppState): string | null {
  const { settings } = state
  return (
    settings?.activeClaudeManagedAccountIdsByRuntime?.host ??
    settings?.activeClaudeManagedAccountId ??
    null
  )
}

function accountLabel(state: AppState, accountId: string | null): string {
  return (
    state.settings?.claudeManagedAccounts?.find((account) => account.id === accountId)?.email ??
    translate('auto.components.status.bar.StatusBar.c676918adc', 'System default')
  )
}

async function setDefaultAccount(state: AppState, accountId: string | null): Promise<boolean> {
  try {
    await selectClaudeProviderAccount(state.settings, { accountId, runtime: 'host' })
    state.recordFeatureInteraction('claude-account-switching')
    await state.fetchSettings()
    return true
  } catch (error) {
    console.error('Failed to switch Claude account from usage card:', error)
    return false
  }
}

/** A card click always just picks the account new sessions will use; it never touches a running session. */
export async function handleClaudeAccountCardClick(clickedAccountId: string | null): Promise<void> {
  const state = useAppStore.getState()
  const label = accountLabel(state, clickedAccountId)
  if (
    clickedAccountId &&
    !state.settings?.claudeManagedAccounts?.some((account) => account.id === clickedAccountId)
  ) {
    toast.error(
      translate(
        'components.headquarters.claudeAccountCard.accountMissing',
        'That Claude account no longer exists. Nothing was changed.'
      )
    )
    return
  }
  const action = decideClaudeAccountCardAction({
    clickedAccountId,
    activeAccountId: activeClaudeAccountId(state)
  })
  if (action === 'already-current') {
    toast.info(
      translate(
        'components.headquarters.claudeAccountCard.alreadyCurrent',
        'Already using {{email}}.',
        { email: label }
      )
    )
    return
  }
  if (await setDefaultAccount(state, clickedAccountId)) {
    toast.success(
      translate(
        'components.headquarters.claudeAccountCard.setDefault',
        'New sessions will use {{email}}',
        { email: label }
      )
    )
    return
  }
  toast.error(
    translate(
      'components.headquarters.claudeAccountCard.setDefaultFailed',
      'Could not switch the Claude account. Nothing was changed.'
    )
  )
}
