import { balance } from '../lib/ledger.ts'
import { outlook, type Outlook } from '../lib/outlook.ts'
import { useData } from './data.ts'

/** The outlook from the current balance and settings. */
export function useOutlook(): Outlook & { balanceCentavos: number } {
  const { settings, entries, plans, today } = useData()
  const balanceCentavos = balance(settings, entries)
  return {
    balanceCentavos,
    ...outlook({
      ...plans,
      today,
      months: settings.outlookMonths,
      openingCentavos: balanceCentavos - settings.reservedCentavos,
    }),
  }
}
