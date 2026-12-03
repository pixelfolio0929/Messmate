import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Lock,
  Unlock,
  ArrowRight,
  Copy,
  Check,
  Users,
  AlertCircle,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { dataService } from '../services/dataService'
import { calculateMonthlySettlement } from '../lib/settlement'
import { MonthSelector } from '../components/MonthSelector'
import { Avatar } from '../components/Avatar'
import { formatCurrency, formatDateTime, formatMonthLabel, getCurrentMonthKey } from '../lib/format'

export function SettlementPage() {
  const { activeHousehold, activeHouseholdId, user, isAdmin, realtimeTick } = useAuth()
  const toast = useToast()

  const [monthKey, setMonthKey] = useState(getCurrentMonthKey)
  const [purchases, setPurchases] = useState([])
  const [period, setPeriod] = useState(null)
  const [membersList, setMembersList] = useState([])
  const [selectedIds, setSelectedIds] = useState([])
  const [savedTransfers, setSavedTransfers] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [copiedSummary, setCopiedSummary] = useState(false)

  const currency = activeHousehold?.currency || 'SAR'
  const isFinalized = period?.status === 'finalized'

  const loadSettlement = useCallback(async () => {
    if (!activeHouseholdId) return
    setLoading(true)
    try {
      const [rows, state] = await Promise.all([
        dataService.getPurchasesByMonth(activeHouseholdId, monthKey),
        dataService.getMonthSettlementState(activeHouseholdId, monthKey),
      ])
      setPurchases(rows)
      setPeriod(state.period)
      setMembersList(state.membersWithEligibility)
      setSelectedIds(
        state.membersWithEligibility.filter((m) => m.is_eligible).map((m) => m.user_id),
      )
      setSavedTransfers(state.savedTransfers || [])
    } catch (err) {
      toast.error(err.message || 'Failed to load settlement')
    } finally {
      setLoading(false)
    }
  }, [activeHouseholdId, monthKey, toast])

  useEffect(() => {
    loadSettlement()
  }, [loadSettlement, realtimeTick])

  const eligibleMembers = useMemo(
    () => membersList.filter((m) => selectedIds.includes(m.user_id)),
    [membersList, selectedIds],
  )

  const calculation = useMemo(
    () => calculateMonthlySettlement({ purchases, eligibleMembers }),
    [purchases, eligibleMembers],
  )

  const profileMap = useMemo(() => {
    const map = new Map()
    membersList.forEach((m) => map.set(m.user_id, m))
    return map
  }, [membersList])

  const displayedTransfers = useMemo(() => {
    if (isFinalized && savedTransfers.length > 0) {
      return savedTransfers.map((tr) => ({
        ...tr,
        from_name: profileMap.get(tr.from_user_id)?.full_name || 'Roommate',
        from_avatar: profileMap.get(tr.from_user_id)?.avatar_url || null,
        to_name: profileMap.get(tr.to_user_id)?.full_name || 'Roommate',
        to_avatar: profileMap.get(tr.to_user_id)?.avatar_url || null,
      }))
    }
    return calculation.transfers
  }, [isFinalized, savedTransfers, profileMap, calculation.transfers])

  const toggleEligible = (userId) => {
    if (!isAdmin || isFinalized) return
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    )
  }

  const handleConfirmMembers = async () => {
    if (selectedIds.length === 0) {
      toast.error('Select at least one roommate.')
      return
    }
    setBusy(true)
    try {
      await dataService.confirmMonthlyMembers(activeHouseholdId, monthKey, selectedIds)
      await loadSettlement()
      toast.success(`Roommates updated for ${formatMonthLabel(monthKey)}.`)
    } catch (err) {
      toast.error(err.message || 'Could not update roommates')
    } finally {
      setBusy(false)
    }
  }

  const handleFinalizeMonth = async () => {
    if (selectedIds.length === 0) {
      toast.error('Select at least one roommate first.')
      return
    }
    setBusy(true)
    try {
      await dataService.confirmMonthlyMembers(activeHouseholdId, monthKey, selectedIds)
      await dataService.finalizeMonth(activeHouseholdId, monthKey)
      await loadSettlement()
      toast.success(
        `${formatMonthLabel(monthKey)} settled!`,
        'Payment instructions have been shared with everyone.',
      )
    } catch (err) {
      toast.error(err.message || 'Could not close month')
    } finally {
      setBusy(false)
    }
  }

  const handleReopenMonth = async () => {
    setBusy(true)
    try {
      await dataService.reopenMonth(activeHouseholdId, monthKey)
      await loadSettlement()
      toast.info(`${formatMonthLabel(monthKey)} reopened for edits.`)
    } catch (err) {
      toast.error(err.message || 'Could not reopen month')
    } finally {
      setBusy(false)
    }
  }

  const handleToggleSettled = async (transfer) => {
    if (!transfer.id) return
    setBusy(true)
    try {
      await dataService.toggleTransferSettled(transfer.id, user.id, !transfer.is_settled)
      await loadSettlement()
      toast.success(transfer.is_settled ? 'Marked as not paid yet.' : 'Marked as paid!')
    } catch (err) {
      toast.error(err.message || 'Could not update payment status')
    } finally {
      setBusy(false)
    }
  }

  const handleCopySummary = async () => {
    const lines = [
      `MessMate Monthly Settlement — ${activeHousehold?.name} (${formatMonthLabel(monthKey)})`,
      `Total kitchen expenses: ${formatCurrency(calculation.totalExpenses, currency)}`,
      `Number of roommates: ${calculation.eligibleCount}`,
      `Each person's share: ${formatCurrency(calculation.individualShare, currency)}`,
      '',
      ...calculation.memberBalances.map((m) => {
        if (m.status === 'receive') {
          return `- ${m.full_name} paid ${formatCurrency(m.paid, currency)} – Should receive ${formatCurrency(m.netBalance, currency)}`
        }
        if (m.status === 'pay') {
          return `- ${m.full_name} paid ${formatCurrency(m.paid, currency)} – Needs to pay ${formatCurrency(Math.abs(m.netBalance), currency)}`
        }
        return `- ${m.full_name} paid ${formatCurrency(m.paid, currency)} – All settled`
      }),
      '',
      'Who pays whom:',
      ...(displayedTransfers.length > 0
        ? displayedTransfers.map(
            (t) =>
              `- ${t.from_name} pays ${t.to_name}: ${formatCurrency(t.amount, currency)}${t.is_settled ? ' (Paid)' : ''}`,
          )
        : ['- Everyone is even! No payments needed.']),
    ]

    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setCopiedSummary(true)
      toast.success('Summary copied!')
      setTimeout(() => setCopiedSummary(false), 2000)
    } catch {
      toast.error('Could not copy summary.')
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Month Selector */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-extrabold text-[#111827]">
              Monthly Settlement
            </h1>
            {isFinalized && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-[#15803D]">
                <Lock className="h-3 w-3" />
                Finalized
              </span>
            )}
          </div>
          <p className="mt-0.5 text-sm text-[#64748B]">
            Equal split for {formatMonthLabel(monthKey)}
          </p>
        </div>

        <MonthSelector monthKey={monthKey} onChange={setMonthKey} />
      </div>

      {loading ? (
        <div className="h-56 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
      ) : (
        <>
          {/* Finalized Notice */}
          {isFinalized && (
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
                <div>
                  <p className="text-sm font-bold text-[#111827]">
                    {formatMonthLabel(monthKey)} is finalized
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {period?.finalized_at ? `Closed on ${formatDateTime(period.finalized_at)}. ` : ''}
                    Mark payments as paid below once settled.
                  </p>
                </div>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleReopenMonth}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#111827] hover:bg-slate-50 disabled:opacity-50"
                >
                  <Unlock className="h-3.5 w-3.5 text-[#64748B]" />
                  Reopen Month
                </button>
              )}
            </div>
          )}

          {/* Simple 3-Fact Summary Card */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-sm text-[#64748B]">Total kitchen expenses</p>
                <p className="mt-1 font-display text-2xl font-extrabold text-[#111827]">
                  {formatCurrency(calculation.totalExpenses, currency)}
                </p>
              </div>
              <div>
                <p className="text-sm text-[#64748B]">Number of roommates</p>
                <p className="mt-1 font-display text-2xl font-extrabold text-[#111827]">
                  {calculation.eligibleCount}
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50/70 p-3 sm:-m-1 sm:p-3.5">
                <p className="text-sm font-semibold text-[#15803D]">Each person&apos;s share</p>
                <p className="mt-0.5 font-display text-2xl font-extrabold text-[#15803D]">
                  {formatCurrency(calculation.individualShare, currency)}
                </p>
              </div>
            </div>
          </section>

          {calculation.nonEligiblePaid > 0 && (
            <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                {formatCurrency(calculation.nonEligiblePaid, currency)} was paid by someone not included in this month&apos;s split below.
              </span>
            </div>
          )}

          {/* Plain-English Roommate Breakdown */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
            <h2 className="text-base font-bold text-[#111827]">Who Paid What</h2>

            <div className="mt-3.5 divide-y divide-slate-100">
              {calculation.memberBalances.map((m) => (
                <div
                  key={m.user_id}
                  className="flex flex-col justify-between gap-2 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-3">
                    <Avatar name={m.full_name} src={m.avatar_url} size="md" />
                    <p className="text-sm text-[#111827] sm:text-base">
                      <span className="font-bold">{m.full_name}</span> paid{' '}
                      <span className="font-bold">{formatCurrency(m.paid, currency)}</span>
                    </p>
                  </div>

                  <div>
                    {m.status === 'receive' && (
                      <span className="inline-flex items-center rounded-xl bg-emerald-50 px-3 py-1.5 text-sm font-bold text-[#15803D]">
                        Amount to Receive: {formatCurrency(m.netBalance, currency)}
                      </span>
                    )}
                    {m.status === 'pay' && (
                      <span className="inline-flex items-center rounded-xl bg-red-50 px-3 py-1.5 text-sm font-bold text-[#DC2626]">
                        Amount to Pay: {formatCurrency(Math.abs(m.netBalance), currency)}
                      </span>
                    )}
                    {m.status === 'settled' && (
                      <span className="inline-flex items-center rounded-xl bg-slate-100 px-3 py-1.5 text-sm font-semibold text-[#64748B]">
                        All settled
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-4 rounded-xl bg-[#F8FAFC] px-3.5 py-2.5 text-xs leading-relaxed text-[#64748B] sm:text-sm">
              Roommates who paid less than their share need to pay the difference to roommates who paid more.
            </p>
          </section>

          {/* Straightforward Payment Instructions */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#111827]">Who Pays Whom</h2>
                <p className="text-xs text-[#64748B]">
                  Simple payment steps for {formatMonthLabel(monthKey)}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopySummary}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#111827] hover:bg-slate-50"
              >
                {copiedSummary ? (
                  <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#64748B]" />
                )}
                <span>Copy Summary</span>
              </button>
            </div>

            {displayedTransfers.length === 0 ? (
              <div className="mt-4 rounded-xl bg-[#F8FAFC] p-6 text-center">
                <CheckCircle2 className="mx-auto h-7 w-7 text-[#16A34A]" />
                <p className="mt-2 text-sm font-semibold text-[#111827]">
                  Everyone is even! No payments needed.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {displayedTransfers.map((tr, idx) => {
                  const canMarkPaid =
                    isFinalized &&
                    tr.id &&
                    (isAdmin || user?.id === tr.from_user_id || user?.id === tr.to_user_id)

                  return (
                    <div
                      key={tr.id || idx}
                      className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
                        tr.is_settled
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : 'border-[#E2E8F0] bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <div className="flex items-center gap-2">
                          <Avatar name={tr.from_name} src={tr.from_avatar} size="sm" />
                          <span className="text-sm font-bold text-[#111827]">{tr.from_name}</span>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#64748B]">
                          pays
                          <ArrowRight className="h-3 w-3 text-[#16A34A]" />
                        </span>
                        <div className="flex items-center gap-2">
                          <Avatar name={tr.to_name} src={tr.to_avatar} size="sm" />
                          <span className="text-sm font-bold text-[#111827]">{tr.to_name}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 sm:justify-end">
                        <span
                          className={`font-display text-lg font-extrabold ${
                            tr.is_settled ? 'text-[#64748B] line-through' : 'text-[#15803D]'
                          }`}
                        >
                          {formatCurrency(tr.amount, currency)}
                        </span>

                        {canMarkPaid && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleSettled(tr)}
                            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                              tr.is_settled
                                ? 'border border-emerald-200 bg-white text-[#15803D] hover:bg-emerald-50'
                                : 'bg-[#16A34A] text-white hover:bg-[#15803D]'
                            }`}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>{tr.is_settled ? 'Paid' : 'Mark as Paid'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* Roommates Included & Admin Finalize */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#16A34A]" />
                <div>
                  <h2 className="text-sm font-bold text-[#111827]">
                    Roommates Sharing This Month ({calculation.eligibleCount} of {membersList.length})
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    {isAdmin && !isFinalized
                      ? 'Tap a roommate to include or exclude them from this month.'
                      : period?.members_confirmed
                        ? 'Confirmed by household admin.'
                        : 'Includes all active household roommates.'}
                  </p>
                </div>
              </div>

              {isAdmin && !isFinalized && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmMembers}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[#16A34A] bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-[#15803D] hover:bg-emerald-100 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Save Roommate List
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {membersList.map((m) => {
                const checked = selectedIds.includes(m.user_id)
                return (
                  <button
                    key={m.user_id}
                    type="button"
                    disabled={!isAdmin || isFinalized}
                    onClick={() => toggleEligible(m.user_id)}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      checked
                        ? 'border-[#16A34A] bg-emerald-50 text-[#15803D]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                    } ${!isAdmin || isFinalized ? 'cursor-default opacity-90' : 'hover:border-[#16A34A]'}`}
                  >
                    <Avatar name={m.full_name} src={m.avatar_url} size="xs" />
                    <span>{m.full_name}</span>
                    {checked && <Check className="h-3.5 w-3.5 text-[#16A34A]" />}
                  </button>
                )
              })}
            </div>

            {!isFinalized && (
              <div className="border-t border-slate-100 pt-4">
                {isAdmin ? (
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <p className="text-xs text-[#64748B]">
                      Done adding purchases for {formatMonthLabel(monthKey)}? Finalize to lock the month and send payment steps to everyone.
                    </p>
                    <button
                      type="button"
                      disabled={busy || calculation.eligibleCount === 0}
                      onClick={handleFinalizeMonth}
                      className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#15803D] disabled:opacity-50"
                    >
                      <Lock className="h-4 w-4" />
                      <span>{busy ? 'Finalizing...' : 'Finalize Month'}</span>
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B]">
                    Your household admin will finalize {formatMonthLabel(monthKey)} at the end of the month.
                  </p>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
