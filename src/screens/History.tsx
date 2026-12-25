import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { EntryList } from '../components/EntryList.tsx'
import { describeError } from '../data/api.ts'
import { useData } from '../data/data.ts'
import { entriesToCsv } from '../lib/csv.ts'
import { formatMonth, monthOf } from '../lib/dates.ts'
import { exportFile } from '../lib/exportFile.ts'
import { filterEntries } from '../lib/ledger.ts'
import type { EntryType } from '../lib/types.ts'

export function History() {
  const { entries, settings, today, refreshEntries } = useData()
  // Kept in the address, so the filters are still there after editing an entry.
  const [params, setParams] = useSearchParams()
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const type = params.get('type')
  const filter = {
    search: params.get('search') ?? '',
    month: params.get('month') ?? '',
    category: params.get('category') ?? '',
    type: (type === 'spent' || type === 'received' ? type : '') as EntryType | '',
  }
  const filtering = Object.values(filter).some((value) => value !== '')
  const found = filterEntries(entries, filter)

  const used = entries.flatMap((entry) => (entry.category ? [entry.category] : []))
  const categories = [...new Set([...settings.categories, ...used])]
  const months = [...new Set(entries.map((entry) => monthOf(entry.date)))]

  function setFilter(name: keyof typeof filter, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace: true })
  }

  async function exportCsv() {
    setExportError(null)
    setExporting(true)
    try {
      await exportFile(`budget-tracker-${today}.csv`, entriesToCsv(await refreshEntries()))
    } catch (error) {
      setExportError(describeError(error, 'Could not export.'))
    }
    setExporting(false)
  }

  if (entries.length === 0) {
    return (
      <>
        <h1 className="title">History</h1>
        <p className="empty">No entries yet. Add one from Home and it will appear here.</p>
      </>
    )
  }

  return (
    <>
      <div className="section-head title">
        <h1>History</h1>
        <button type="button" className="quiet" disabled={exporting} onClick={() => void exportCsv()}>
          {exporting ? 'Exporting…' : 'Export all to CSV'}
        </button>
      </div>
      {exportError && (
        <p role="alert" className="error">
          {exportError}
        </p>
      )}
      <div className="filters" role="search">
        <input
          type="search"
          aria-label="Search"
          placeholder="Search store, source or note"
          value={filter.search}
          onChange={(event) => setFilter('search', event.target.value)}
        />
        <select
          aria-label="Month"
          value={filter.month}
          onChange={(event) => setFilter('month', event.target.value)}
        >
          <option value="">All months</option>
          {months.map((month) => (
            <option key={month} value={month}>
              {formatMonth(month)}
            </option>
          ))}
        </select>
        <select
          aria-label="Category"
          value={filter.category}
          onChange={(event) => setFilter('category', event.target.value)}
        >
          <option value="">All categories</option>
          {categories.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Type"
          value={filter.type}
          onChange={(event) => setFilter('type', event.target.value)}
        >
          <option value="">All types</option>
          <option value="spent">Spent</option>
          <option value="received">Received</option>
        </select>
      </div>

      <div className="section-head">
        <p className="muted" role="status">
          {found.length} {found.length === 1 ? 'entry' : 'entries'}
        </p>
        {filtering && (
          <button
            type="button"
            className="quiet"
            onClick={() => setParams(new URLSearchParams(), { replace: true })}
          >
            Clear filters
          </button>
        )}
      </div>
      {found.length > 0 ? (
        <EntryList entries={found} backTo={`/history?${params}`} />
      ) : (
        <p className="empty">Nothing matches these filters.</p>
      )}
    </>
  )
}
