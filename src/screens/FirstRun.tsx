import { StartingBalanceForm } from '../components/StartingBalanceForm.tsx'
import { STARTING_CATEGORIES, type Settings } from '../lib/types.ts'

interface Props {
  onSave(settings: Settings): Promise<void>
  onSignOut(): Promise<void>
}

export function FirstRun({ onSave, onSignOut }: Props) {
  return (
    <main className="centered">
      <div className="card stack">
        <h1>How much money do you have today?</h1>
        <p>
          Add up your cash, GCash and bank money. Your balance starts from this amount. You can
          change it later in Settings.
        </p>
        <StartingBalanceForm
          submitLabel="Start tracking"
          onSave={(balance) => 
            onSave({
              ...balance,
              categories: STARTING_CATEGORIES,
              reservedCentavos: 0,
              outlookMonths: 3,
            })
          }
        />
        <button type="button" className="quiet" onClick={() => void onSignOut().catch(() => {})}>
          Sign out
        </button>
      </div>
    </main>
  )
}
