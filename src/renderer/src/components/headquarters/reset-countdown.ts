import { translate } from '@/i18n/i18n'
import { formatResetCountdown } from '../status-bar/tooltip'

export function formatUsageResetCountdown(deltaMs: number): string {
  const value = formatResetCountdown(deltaMs)
  if (value === 'Resets now') {
    return translate('usageStrip.resetNow', 'Resets now')
  }
  const duration = value.replace(/^Resets in /, '')
  const localizedDuration = duration.replace(/(\d+)([dhm])/g, (_, amount: string, unit: string) =>
    translate(`usageStrip.resetUnit.${unit}`, `${amount}${unit}`, { value0: amount })
  )
  return translate('usageStrip.resetCountdown', '{{value0}} until reset', {
    value0: localizedDuration
  })
}
