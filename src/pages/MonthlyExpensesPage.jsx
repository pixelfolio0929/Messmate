import { useCallback, useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { CalendarDays, Users, ShoppingBag } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { dataService } from '../services/dataService'
import { MonthSelector } from '../components/MonthSelector'
import { Avatar } from '../components/Avatar'
import { PurchaseCard } from '../components/PurchaseCard'
import { formatCurrency, formatDayHeader, formatMonthLabel, getCurrentMonthKey } from '../lib/format'

export function MonthlyExpensesPage() {
  const { activeHousehold, activeHouseholdId, members, user, isAdmin, realtimeTick } = useAuth()
  const toast = useToast()

  const [monthKey, setMonthKey] = useState(getCurrentMonthKey)
  const [purchases, setPurchases] = useState([])
  const [isFinalized, setIsFinalized] = useState(false)
  const [loading, setLoading] = useState(true)

  const currency = activeHousehold?.currency || 'SAR'

  const loadMonthData = useCallback(async () => {
    if (!activeHouseholdId) return
    setLoading(true)
    try {
      const [rows, settlement] = await Promise.all([
        dataService.getPurchasesByMonth(activeHouseholdId, monthKey),
        dataService.getMonthSettlementState(activeHouseholdId, monthKey),
      ])
      setPurchases(rows)
      setIsFinalized(settlement.period?.status === 'finalized')
    } catch (err) {
      toast.error(err.message || 'Failed to load monthly total')
    } finally {
      setLoading(false)
    }
  }, [activeHouseholdId, monthKey, toast])

  useEffect(() => {
    loadMonthData()
  }, [loadMonthData, realtimeTick])

  const totalExpenses = useMemo(
    () => purchases.reduce((sum, p) => sum + Number(p.amount || 0), 0),
    [purchases],
  )

  const roommateTotals = useMemo(() => {
    const map = new Map()
    members.forEach((m) => {
      map.set(m.user_id, {
        user_id: m.user_id,
        full_name: m.profile?.full_name || 'Roommate',
        avatar_url: m.profile?.avatar_url || null,
        total: 0,
        count: 0,
      })
    })

    purchases.forEach((p) => {
      const existing = map.get(p.paid_by) || {
        user_id: p.paid_by,
        full_name: p.payer?.full_name || 'Roommate',
        avatar_url: p.payer?.avatar_url || null,
        total: 0,
        count: 0,
      }
      existing.total += Number(p.amount || 0)
      existing.count += 1
      map.set(p.paid_by, existing)
    })

    return Array.from(map.values()).sort((a, b) => b.total - a.total)
  }, [members, purchases])

  const dailyTotals = useMemo(() => {
    const dayMap = new Map()
    purchases.forEach((p) => {
      const dayKey = format(new Date(p.purchase_date), 'yyyy-MM-dd')
      const entry = dayMap.get(dayKey) || {
        dayKey,
        label: formatDayHeader(p.purchase_date),
        total: 0,
        count: 0,
      }
      entry.total += Number(p.amount || 0)
      entry.count += 1
      dayMap.set(dayKey, entry)
    })
    return Array.from(dayMap.values()).sort((a, b) => b.dayKey.localeCompare(a.dayKey))
  }, [purchases])

  const handleDeletePurchase = async (purchaseId) => {
    try {
      await dataService.deletePurchase(activeHouseholdId, purchaseId)
      toast.success('Purchase removed.')
      await loadMonthData()
    } catch (err) {
      toast.error(err.message || 'Could not remove purchase')
    }
  }

  return (
    <div className="space-y-5">
      {/* Header + Month Selector */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#111827]">
            Monthly Total
          </h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            {formatMonthLabel(monthKey)} · {activeHousehold?.name}
          </p>
        </div>
        <MonthSelector monthKey={monthKey} onChange={setMonthKey} />
      </div>

      {/* Simple Summary Card */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-sm text-[#64748B]">Total grocery expenses</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[#111827] sm:text-3xl">
            {formatCurrency(totalExpenses, currency)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-sm text-[#64748B]">Number of purchases</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[#16A34A] sm:text-3xl">
            {purchases.length}
          </p>
        </div>
      </section>

      {loading ? (
        <div className="h-44 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {/* Individual Roommate Purchases */}
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
              <div className="mb-4 flex items-center gap-2">
                <Users className="h-4 w-4 text-[#16A34A]" />
                <h2 className="text-base font-bold text-[#111827]">Paid by Each Roommate</h2>
              </div>

              <div className="divide-y divide-slate-100">
                {roommateTotals.map((rm) => (
                  <div
                    key={rm.user_id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={rm.full_name} src={rm.avatar_url} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#111827]">
                          {rm.full_name}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {rm.count} {rm.count === 1 ? 'purchase' : 'purchases'}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-display text-base font-extrabold text-[#111827]">
                      {formatCurrency(rm.total, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Daily Totals */}
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
              <div className="mb-4 flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-[#16A34A]" />
                <h2 className="text-base font-bold text-[#111827]">Daily Totals</h2>
              </div>

              {dailyTotals.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#64748B]">
                  No purchases recorded in {formatMonthLabel(monthKey)}.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {dailyTotals.map((d) => (
                    <div
                      key={d.dayKey}
                      className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#111827]">{d.label}</p>
                        <p className="text-xs text-[#64748B]">
                          {d.count} {d.count === 1 ? 'purchase' : 'purchases'}
                        </p>
                      </div>
                      <span className="font-display text-base font-bold text-[#111827]">
                        {formatCurrency(d.total, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Purchase History */}
          <section className="space-y-3">
            <h2 className="px-1 text-base font-bold text-[#111827]">
              Purchase History ({purchases.length})
            </h2>

            {purchases.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white px-6 py-10 text-center">
                <ShoppingBag className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-[#111827]">
                  No purchases in {formatMonthLabel(monthKey)}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {purchases.map((purchase) => (
                  <PurchaseCard
                    key={purchase.id}
                    purchase={purchase}
                    currency={currency}
                    currentUserId={user?.id}
                    isAdmin={isAdmin}
                    isMonthFinalized={isFinalized}
                    onDelete={handleDeletePurchase}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
