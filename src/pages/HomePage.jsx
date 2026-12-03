import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Plus, ShoppingBag, Lock, UserPlus, Copy, Check } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { dataService } from '../services/dataService'
import { PurchaseCard } from '../components/PurchaseCard'
import { formatCurrency, formatMonthLabel, getCurrentMonthKey } from '../lib/format'

export function HomePage() {
  const { activeHousehold, activeHouseholdId, members, invitations, user, isAdmin, realtimeTick } = useAuth()
  const toast = useToast()
  const [searchParams] = useSearchParams()
  const highlightId = searchParams.get('highlight')

  const currentMonthKey = getCurrentMonthKey()
  const currency = activeHousehold?.currency || 'SAR'

  const [purchases, setPurchases] = useState([])
  const [isFinalized, setIsFinalized] = useState(false)
  const [loading, setLoading] = useState(true)
  const [copiedInvite, setCopiedInvite] = useState(false)

  const loadFeed = useCallback(async () => {
    if (!activeHouseholdId) return
    try {
      const [rows, settlement] = await Promise.all([
        dataService.getPurchasesByMonth(activeHouseholdId, currentMonthKey),
        dataService.getMonthSettlementState(activeHouseholdId, currentMonthKey),
      ])
      setPurchases(rows)
      setIsFinalized(settlement.period?.status === 'finalized')
    } catch (err) {
      toast.error(err.message || 'Failed to load purchases')
    } finally {
      setLoading(false)
    }
  }, [activeHouseholdId, currentMonthKey, toast])

  useEffect(() => {
    loadFeed()
  }, [loadFeed, realtimeTick])

  useEffect(() => {
    if (highlightId && purchases.length > 0) {
      const el = document.getElementById(`purchase-${highlightId}`)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }
  }, [highlightId, purchases])

  const handleDeletePurchase = async (purchaseId) => {
    try {
      await dataService.deletePurchase(activeHouseholdId, purchaseId)
      toast.success('Purchase removed.')
      await loadFeed()
    } catch (err) {
      toast.error(err.message || 'Could not remove purchase')
    }
  }

  const totalExpenses = purchases.reduce((sum, p) => sum + Number(p.amount || 0), 0)

  const activeInvite = invitations?.[0]
  const inviteLink = activeHousehold
    ? activeInvite
      ? `${window.location.origin}/join/${activeInvite.token}`
      : `${window.location.origin}/join/${activeHousehold.invite_code}`
    : ''

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink)
      setCopiedInvite(true)
      toast.success('Invite link copied! Share it with your roommates.')
      setTimeout(() => setCopiedInvite(false), 2000)
    } catch {
      toast.error('Could not copy invite link.')
    }
  }

  return (
    <div className="space-y-6">
      {/* Simple Monthly Summary Hero Card */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              <span className="text-[#16A34A]">{activeHousehold?.name}</span>
              <span className="text-slate-300">·</span>
              <span className="text-[#64748B]">{formatMonthLabel(currentMonthKey)}</span>
              {isFinalized && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-[#64748B]">
                  <Lock className="h-3 w-3" />
                  Finalized
                </span>
              )}
            </div>

            <p className="mt-3 text-sm text-[#64748B]">Total spent this month</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-3">
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#111827] sm:text-4xl">
                {formatCurrency(totalExpenses, currency)}
              </h1>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-[#64748B]">
                {purchases.length} {purchases.length === 1 ? 'purchase' : 'purchases'}
              </span>
            </div>
          </div>

          <Link
            to="/add"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-6 py-3 text-base font-bold text-white shadow-xs transition hover:bg-[#15803D]"
          >
            <Plus className="h-5 w-5" />
            <span>Add Purchase</span>
          </Link>
        </div>
      </section>

      {/* Helpful 1-line Roommate Invite Card when kitchen has only 1 member */}
      {members.length === 1 && activeHousehold && (
        <section className="flex flex-col justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#16A34A] shadow-xs">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#111827]">Invite your roommates</h2>
              <p className="text-xs text-[#64748B]">
                Share your invite link or code <strong className="font-mono text-[#111827]">{activeHousehold.invite_code}</strong> so roommates can join and split expenses.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyInvite}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] px-4 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
          >
            {copiedInvite ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span>{copiedInvite ? 'Copied!' : 'Copy Invite Link'}</span>
          </button>
        </section>
      )}

      {/* Recent Purchases Feed */}
      <section className="space-y-3.5">
        <h2 className="px-1 text-base font-bold text-[#111827]">Recent Purchases</h2>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-36 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white p-5"
              />
            ))}
          </div>
        ) : purchases.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white px-6 py-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-[#16A34A]">
              <ShoppingBag className="h-6 w-6" />
            </div>
            <h3 className="mt-3 font-display text-base font-bold text-[#111827]">
              No purchases yet in {formatMonthLabel(currentMonthKey)}
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-[#64748B]">
              Bought groceries for the kitchen? Add a purchase to share it with your roommates.
            </p>
            <Link
              to="/add"
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#16A34A] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#15803D]"
            >
              <Plus className="h-4 w-4" />
              Add First Purchase
            </Link>
          </div>
        ) : (
          <div className="space-y-3.5">
            {purchases.map((purchase) => (
              <PurchaseCard
                key={purchase.id}
                purchase={purchase}
                currency={currency}
                currentUserId={user?.id}
                isAdmin={isAdmin}
                isMonthFinalized={isFinalized}
                onDelete={handleDeletePurchase}
                highlighted={highlightId === purchase.id}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
