import { translate } from '@/i18n/i18n'

export const usageStripCopy = {
  usage: () => translate('usageStrip.usage', 'Usage'),
  refresh: () => translate('usageStrip.refresh', 'Refresh usage'),
  chooseProviders: () => translate('usageStrip.chooseProviders', 'Choose providers'),
  providerLimit: () =>
    translate('usageStrip.providerLimit', 'Select up to 3 providers. Extra choices are disabled.'),
  window: (label: '5h' | 'wk' | 'mo'): string =>
    translate(
      `usageStrip.window.${label}`,
      label === '5h' ? '5 hours' : label === 'wk' ? 'Weekly' : 'Monthly'
    ),
  noUsage: () => translate('usageStrip.noUsage', 'Usage information unavailable'),
  noData: () => translate('usageStrip.noData', 'No information'),
  unmeasurable: () => translate('usageStrip.unmeasurable', 'Not measurable'),
  accountActive: () => translate('usageStrip.accountActive', 'In use'),
  accountFetching: () => translate('usageStrip.accountFetching', 'Checking usage...'),
  accountNoUsage: () => translate('usageStrip.accountNoUsage', 'Usage unavailable')
}
