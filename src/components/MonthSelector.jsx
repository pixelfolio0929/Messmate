import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react'
import { formatMonthLabel, getCurrentMonthKey, shiftMonthKey } from '../lib/format'

export function MonthSelector({ monthKey, onChange }) {
  const currentMonthKey = getCurrentMonthKey()
  const isCurrentOrFuture = monthKey >= currentMonthKey

  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-xs">
      <button
        type="button"
        onClick={() => onChange(shiftMonthKey(monthKey, -1))}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-slate-100 hover:text-[#111827]"
        aria-label="Previous month"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>

      <div className="flex items-center gap-2 px-3 py-1 text-sm font-semibold text-[#111827]">
        <Calendar className="h-4 w-4 text-[#16A34A]" />
        <span className="min-w-[120px] text-center">{formatMonthLabel(monthKey)}</span>
      </div>

      <button
        type="button"
        onClick={() => onChange(shiftMonthKey(monthKey, 1))}
        disabled={isCurrentOrFuture}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-slate-100 hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-35"
        aria-label="Next month"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  )
}
