import { useState } from 'react'
import { X, Copy, Check, Link2, Shield, UserMinus, Plus, RefreshCw, Users } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { dataService } from '../services/dataService'
import { extractInviteToken } from '../lib/format'
import { Avatar } from './Avatar'

export function HouseholdModal({ isOpen, onClose }) {
  const {
    user,
    activeHousehold,
    households,
    members,
    invitations,
    isAdmin,
    demoMode,
    selectHousehold,
    refreshHousehold,
    refreshSessionAndHouseholds,
  } = useAuth()
  const toast = useToast()

  const [copiedKey, setCopiedKey] = useState('')
  const [busyAction, setBusyAction] = useState(false)
  const [showCreateOrJoin, setShowCreateOrJoin] = useState(false)
  const [newHouseholdName, setNewHouseholdName] = useState('')
  const [joinCode, setJoinCode] = useState('')

  if (!isOpen || !activeHousehold) return null

  const activeInvite = invitations[0]
  const inviteLink = activeInvite
    ? `${window.location.origin}/join/${activeInvite.token}`
    : `${window.location.origin}/join/${activeHousehold.invite_code}`

  const handleCopy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      toast.success('Copied to clipboard!')
      setTimeout(() => setCopiedKey(''), 2000)
    } catch {
      toast.error('Unable to copy automatically. Please select and copy manually.')
    }
  }

  const handleNewInviteLink = async () => {
    setBusyAction(true)
    try {
      if (activeInvite?.id) {
        await dataService.revokeInviteLink(activeInvite.id)
      }
      await dataService.createInviteLink(activeHousehold.id, user.id)
      await refreshHousehold()
      toast.success('New invitation link generated.')
    } catch (err) {
      toast.error(err.message || 'Failed to generate link')
    } finally {
      setBusyAction(false)
    }
  }

  const handleToggleRole = async (member) => {
    const nextRole = member.role === 'admin' ? 'member' : 'admin'
    setBusyAction(true)
    try {
      await dataService.updateMemberRole(activeHousehold.id, member.user_id, nextRole)
      await refreshHousehold()
      toast.success(`${member.profile?.full_name} is now ${nextRole}.`)
    } catch (err) {
      toast.error(err.message || 'Could not update role')
    } finally {
      setBusyAction(false)
    }
  }

  const handleRemoveMember = async (member) => {
    setBusyAction(true)
    try {
      await dataService.removeMember(activeHousehold.id, member.user_id)
      await refreshHousehold()
      toast.success(`${member.profile?.full_name} removed from household.`)
    } catch (err) {
      toast.error(err.message || 'Could not remove member')
    } finally {
      setBusyAction(false)
    }
  }

  const handleCreateHousehold = async (e) => {
    e.preventDefault()
    if (!newHouseholdName.trim()) return
    setBusyAction(true)
    try {
      const hh = await dataService.createHousehold({ name: newHouseholdName, currency: 'SAR' })
      await refreshSessionAndHouseholds()
      await selectHousehold(hh.id)
      setNewHouseholdName('')
      setShowCreateOrJoin(false)
      toast.success(`Created "${hh.name}"`)
    } catch (err) {
      toast.error(err.message || 'Failed to create household')
    } finally {
      setBusyAction(false)
    }
  }

  const handleJoinHousehold = async (e) => {
    e.preventDefault()
    if (!joinCode.trim()) return
    setBusyAction(true)
    try {
      const token = extractInviteToken(joinCode)
      const hh = await dataService.joinHouseholdByInvite(token)
      await refreshSessionAndHouseholds()
      await selectHousehold(hh.id)
      setJoinCode('')
      setShowCreateOrJoin(false)
      toast.success(`Joined "${hh.name}"`)
    } catch (err) {
      toast.error(err.message || 'Invalid invitation link or code')
    } finally {
      setBusyAction(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#16A34A]">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#111827]">{activeHousehold.name}</h2>
              <p className="text-xs text-[#64748B]">
                {members.length} {members.length === 1 ? 'roommate' : 'roommates'} • Currency:{' '}
                {activeHousehold.currency || 'SAR'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#111827]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Switch Household if multiple */}
          {households.length > 1 && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                Switch Household
              </label>
              <div className="flex flex-wrap gap-2">
                {households.map((hh) => (
                  <button
                    key={hh.id}
                    type="button"
                    onClick={() => selectHousehold(hh.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      hh.id === activeHousehold.id
                        ? 'border-[#16A34A] bg-emerald-50 text-[#15803D]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B] hover:bg-slate-50'
                    }`}
                  >
                    {hh.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Invite Roommates */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-[#16A34A]" />
                <h3 className="text-sm font-bold text-[#111827]">Invite Roommates</h3>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleNewInviteLink}
                  disabled={busyAction}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A] hover:text-[#15803D]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  New link
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Share this link or code with your roommates so they can join {activeHousehold.name}.
            </p>
            {demoMode && (
              <p className="mt-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
                Offline Demo Mode: Data is stored only in this browser. Add Supabase environment variables to invite roommates on other devices.
              </p>
            )}

            <div className="mt-3 space-y-2">
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={inviteLink}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#111827]"
                />
                <button
                  type="button"
                  onClick={() => handleCopy(inviteLink, 'link')}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#16A34A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#15803D]"
                >
                  {copiedKey === 'link' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  Copy link
                </button>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white px-3 py-2">
                <span className="text-xs text-[#64748B]">
                  Invite Code:{' '}
                  <strong className="font-mono text-sm tracking-wider text-[#111827]">
                    {activeHousehold.invite_code}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(activeHousehold.invite_code, 'code')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A] hover:underline"
                >
                  {copiedKey === 'code' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  Copy code
                </button>
              </div>
            </div>
          </div>

          {/* Members List */}
          <div>
            <h3 className="mb-2.5 text-sm font-bold text-[#111827]">Household Members</h3>
            <div className="divide-y divide-slate-100 rounded-2xl border border-[#E2E8F0] bg-white">
              {members.map((m) => {
                const isSelf = m.user_id === user?.id
                return (
                  <div key={m.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={m.profile?.full_name} src={m.profile?.avatar_url} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-[#111827]">
                            {m.profile?.full_name || 'Roommate'}
                          </span>
                          {isSelf && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">
                              You
                            </span>
                          )}
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              m.role === 'admin'
                                ? 'bg-emerald-50 text-[#15803D]'
                                : 'bg-slate-100 text-[#64748B]'
                            }`}
                          >
                            {m.role}
                          </span>
                        </div>
                        {m.profile?.email && (
                          <p className="truncate text-xs text-[#64748B]">{m.profile.email}</p>
                        )}
                      </div>
                    </div>

                    {isAdmin && !isSelf && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => handleToggleRole(m)}
                          title={m.role === 'admin' ? 'Demote to Member' : 'Make Admin'}
                          className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#64748B] hover:bg-slate-50 hover:text-[#111827]"
                        >
                          <span className="inline-flex items-center gap-1">
                            <Shield className="h-3 w-3" />
                            {m.role === 'admin' ? 'Member' : 'Admin'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => handleRemoveMember(m)}
                          title="Remove from household"
                          className="rounded-lg p-1.5 text-[#64748B] hover:bg-red-50 hover:text-[#DC2626]"
                        >
                          <UserMinus className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Create or Join another household */}
          <div className="border-t border-[#E2E8F0] pt-4">
            <button
              type="button"
              onClick={() => setShowCreateOrJoin((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A] hover:text-[#15803D]"
            >
              <Plus className="h-4 w-4" />
              {showCreateOrJoin ? 'Hide create / join household' : 'Create or join another household'}
            </button>

            {showCreateOrJoin && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <form
                  onSubmit={handleCreateHousehold}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                >
                  <p className="text-xs font-bold text-[#111827]">Create New Household</p>
                  <input
                    type="text"
                    value={newHouseholdName}
                    onChange={(e) => setNewHouseholdName(e.target.value)}
                    placeholder="e.g. Apartment 4B"
                    className="mt-2 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs focus:border-[#16A34A] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busyAction || !newHouseholdName.trim()}
                    className="mt-2 w-full rounded-lg bg-[#16A34A] py-1.5 text-xs font-semibold text-white hover:bg-[#15803D] disabled:opacity-50"
                  >
                    Create
                  </button>
                </form>

                <form
                  onSubmit={handleJoinHousehold}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                >
                  <p className="text-xs font-bold text-[#111827]">Join via Invite Link / Code</p>
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="Paste invite link or code"
                    className="mt-2 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs focus:border-[#16A34A] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busyAction || !joinCode.trim()}
                    className="mt-2 w-full rounded-lg border border-[#16A34A] bg-white py-1.5 text-xs font-semibold text-[#16A34A] hover:bg-emerald-50 disabled:opacity-50"
                  >
                    Join Household
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
