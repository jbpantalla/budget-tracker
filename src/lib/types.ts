export type EntryType = 'spent' | 'received'
export type Method = 'cash' | 'gcash' | 'card'

/** The parts of an entry the owner types in. */
export interface EntryInput {
  id: string
  type: EntryType
  /** Whole centavos, always above zero. */
  amountCentavos: number
  /** Plain calendar date, YYYY-MM-DD. */
  date: string
  /** Store for money spent, source for money received. May be empty. */
  party: string
  /** Set for money spent, null for money received. */
  category: string | null
  method: Method
  note: string
}

export interface Entry extends EntryInput {
  /** Where the receipt photo is stored, for entries that came from a scan. */
  photoPath: string | null
  createdAt: string
}

export interface Settings {
  startingBalanceCentavos: number
  /** The day the starting balance was counted, YYYY-MM-DD. */
  startingBalanceDate: string
  categories: string[]
  /** Money kept aside. The outlook starts from the balance less this amount. */
  reservedCentavos: number
  /** How far ahead the outlook looks, 1 to 3. */
  outlookMonths: number
}

export type Direction = 'in' | 'out'

export interface RecurringItemInput {
  id: string
  description: string
  /** 1 to 31. Day 31 means the last day of shorter months. */
  dayOfMonth: number
  direction: Direction
  /** Null means not known yet. */
  amountCentavos: number | null
  startDate: string | null
  endDate: string | null
  notes: string
}

export interface OneTimeItemInput {
  id: string
  description: string
  /** Null means not known yet. */
  dueDate: string | null
  direction: Direction
  amountCentavos: number | null
  notes: string
}

export type RecurringItem = RecurringItemInput & { createdAt: string }
export type OneTimeItem = OneTimeItemInput & { createdAt: string }

/** Says an entry settled a planned item, or that a recurring month was skipped. */
export interface PlanMatch {
  id: string
  /** Exactly one of the two item ids is set. */
  recurringItemId: string | null
  oneTimeItemId: string | null
  /** Null only for a one-time item without a date. */
  dueDate: string | null
  /** Null means that month was skipped. */
  entryId: string | null
}

export interface Plans {
  recurring: RecurringItem[]
  oneTime: OneTimeItem[]
  matches: PlanMatch[]
}

export const METHOD_LABELS: Record<Method, string> = {
  cash: 'Cash',
  gcash: 'GCash',
  card: 'Card',
}

export const STARTING_CATEGORIES = [
  'Food',
  'Groceries',
  'Transport',
  'School',
  'Bills',
  'Health',
  'Shopping',
  'Other',
]
