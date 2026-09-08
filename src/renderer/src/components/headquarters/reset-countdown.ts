import { translate } from '@/i18n/i18n'
import { formatResetCountdown } from '../status-bar/tooltip'

export function formatOfficeResetCountdown(deltaMs: number): string {
  const value = formatResetCountdown(deltaMs)
  if (value === 'Resets now') {
    return translate('company.office.resetNow', 'Resets now')
  }
  const duration = value.replace(/^Resets in /, '')
  const localizedDuration = duration.replace(/(\d+)([dhm])/g, (_, amount: string, unit: string) =>
    translate(`company.office.resetUnit.${unit}`, `${amount}${unit}`, { value0: amount })
  )
  return translate('company.office.resetCountdown', '{{value0}} until reset', {
    value0: localizedDuration
  })
}
