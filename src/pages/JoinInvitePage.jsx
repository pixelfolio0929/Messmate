import { useEffect, useState } from 'react'
import { useParams, useNavigate, Navigate } from 'react-router-dom'
import { Users, CheckCircle2, AlertCircle, ShoppingBasket, ArrowRight } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { dataService } from '../services/dataService'

export function JoinInvitePage() {
  const { token } = useParams()
  const { loading: authLoading, user, households, refreshSessionAndHouseholds, selectHousehold } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [preview, setPreview] = useState(null)
  const [joining, setJoining] = useState(false)

  useEffect(() => {
    if (token) {
      sessionStorage.setItem('messmate_pending_invite', token)
    }
  }, [token])

  useEffect(() => {
    if (authLoading || !user) return undefined
    let active = true
    ;(async () => {
      setLoading(true)
      try {
        const res = await dataService.getInvitePreview(token)
        if (active) setPreview(res)
      } catch {
        if (active) setPreview(null)
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [token, authLoading, user])

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#16A34A] border-t-transparent" />
          <p className="text-sm font-medium text-[#64748B]">Loading MessMate...</p>
        </div>
      </div>
    )
  }

  // Always open Login first before checking/joining an invitation
  if (!user) {
    return <Navigate to={`/auth?invite=${encodeURIComponent(token || '')}`} replace />
  }

  const alreadyMember = Boolean(
    preview && households.some((h) => h.id === preview.id),
  )

  const handleJoin = async () => {
    if (alreadyMember) {
      sessionStorage.removeItem('messmate_pending_invite')
      await selectHousehold(preview.id)
      navigate('/', { replace: true })
      return
    }
    setJoining(true)
    try {
      const hh = await dataService.joinHouseholdByInvite(token)
      sessionStorage.removeItem('messmate_pending_invite')
      await refreshSessionAndHouseholds()
      await selectHousehold(hh.id)
      toast.success(`You joined ${hh.name}!`)
      navigate('/', { replace: true })
    } catch (err) {
      toast.error(err.message || 'Could not join household')
    } finally {
      setJoining(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4">
      <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 text-center shadow-xs sm:p-7">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-[#16A34A]">
          <ShoppingBasket className="h-6 w-6" />
        </div>

        {loading ? (
          <p className="py-6 text-sm text-[#64748B]">Checking invitation...</p>
        ) : !preview ? (
          <div className="space-y-3 py-2">
            <AlertCircle className="mx-auto h-8 w-8 text-[#DC2626]" />
            <h1 className="font-display text-lg font-bold text-[#111827]">
              Invalid or Expired Invite
            </h1>
            <p className="text-xs text-[#64748B]">
              This invitation link is no longer active. Ask your household admin for a fresh link or enter an invite code.
            </p>
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem('messmate_pending_invite')
                navigate(households.length > 0 ? '/' : '/onboarding', { replace: true })
              }}
              className="mt-2 inline-flex items-center justify-center rounded-xl bg-[#16A34A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#15803D]"
            >
              {households.length > 0 ? 'Go to Home' : 'Continue to Setup'}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#15803D]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Household Invitation
              </span>
              <h1 className="mt-3 font-display text-xl font-extrabold text-[#111827]">
                {preview.name}
              </h1>
              <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#64748B]">
                <Users className="h-3.5 w-3.5" />
                {preview.member_count} active {preview.member_count === 1 ? 'member' : 'members'} •{' '}
                {preview.currency}
              </p>
            </div>

            <button
              type="button"
              onClick={handleJoin}
              disabled={joining}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] py-2.5 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60"
            >
              <span>
                {joining
                  ? 'Joining...'
                  : alreadyMember
                    ? `Open ${preview.name}`
                    : `Join ${preview.name}`}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
