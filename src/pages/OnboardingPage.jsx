import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Home, Link2, ArrowRight, LogOut, ShoppingBasket } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { dataService } from '../services/dataService'

export function OnboardingPage() {
  const { profile, activeHousehold, authError, signOut, refreshSessionAndHouseholds, selectHousehold } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  useEffect(() => {
    if (activeHousehold) {
      navigate('/', { replace: true })
    }
  }, [activeHousehold, navigate])

  const pendingInvite = sessionStorage.getItem('messmate_pending_invite') || ''
  const [tab, setTab] = useState(pendingInvite ? 'join' : 'create') // 'create' | 'join'
  const [householdName, setHouseholdName] = useState('')
  const [currency, setCurrency] = useState('SAR')
  const [inviteInput, setInviteInput] = useState(pendingInvite)
  const [submitting, setSubmitting] = useState(false)

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!householdName.trim()) {
      toast.error('Please enter a household name.')
      return
    }
    setSubmitting(true)
    try {
      const hh = await dataService.createHousehold({ name: householdName, currency })
      await refreshSessionAndHouseholds()
      await selectHousehold(hh.id)
      toast.success(`Household "${hh.name}" created!`)
      navigate('/', { replace: true })
    } catch (err) {
      toast.error(err.message || 'Could not create household')
    } finally {
      setSubmitting(false)
    }
  }

  const handleJoin = async (e) => {
    e.preventDefault()
    if (!inviteInput.trim()) {
      toast.error('Paste an invitation link or code.')
      return
    }
    setSubmitting(true)
    try {
      const raw = inviteInput.trim()
      const token = raw.includes('/join/') ? raw.split('/join/').pop().trim() : raw
      const hh = await dataService.joinHouseholdByInvite(token)
      sessionStorage.removeItem('messmate_pending_invite')
      await refreshSessionAndHouseholds()
      await selectHousehold(hh.id)
      toast.success(`Joined "${hh.name}"!`)
      navigate('/', { replace: true })
    } catch (err) {
      toast.error(err.message || 'Invalid or expired invite code')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#16A34A] text-white">
              <ShoppingBasket className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-extrabold text-[#111827]">
                Welcome, {profile?.full_name || 'Roommate'}
              </h1>
              <p className="text-xs text-[#64748B]">Set up your shared kitchen</p>
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#64748B] hover:text-[#111827]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Log out
          </button>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
          {authError && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#DC2626]">
              {authError}
            </div>
          )}
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-[#F8FAFC] p-1">
            <button
              type="button"
              onClick={() => setTab('create')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                tab === 'create'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#64748B] hover:text-[#111827]'
              }`}
            >
              <Home className="h-3.5 w-3.5 text-[#16A34A]" />
              Create Household
            </button>
            <button
              type="button"
              onClick={() => setTab('join')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                tab === 'join'
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#64748B] hover:text-[#111827]'
              }`}
            >
              <Link2 className="h-3.5 w-3.5 text-[#16A34A]" />
              Join Household
            </button>
          </div>

          {tab === 'create' ? (
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                  Household / Kitchen Name
                </label>
                <input
                  type="text"
                  value={householdName}
                  onChange={(e) => setHouseholdName(e.target.value)}
                  placeholder="e.g. Villa 14 Kitchen"
                  className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#16A34A] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                  Currency
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#16A34A] focus:outline-none"
                >
                  <option value="SAR">SAR (Saudi Riyal)</option>
                  <option value="AED">AED (UAE Dirham)</option>
                  <option value="USD">USD (US Dollar)</option>
                  <option value="EUR">EUR (Euro)</option>
                  <option value="GBP">GBP (British Pound)</option>
                  <option value="INR">INR (Indian Rupee)</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] py-2.5 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60"
              >
                <span>{submitting ? 'Creating...' : 'Create Household'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleJoin} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                  Invitation Link or Code
                </label>
                <input
                  type="text"
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value)}
                  placeholder="e.g. VILLA14K or full invite URL"
                  className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#16A34A] focus:outline-none"
                />
                <p className="mt-1.5 text-xs text-[#64748B]">
                  Ask your household admin for the MessMate invite link or 8-character code.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] py-2.5 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60"
              >
                <span>{submitting ? 'Joining...' : 'Join Household'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
