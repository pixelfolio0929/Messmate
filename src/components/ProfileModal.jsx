import { useState, useEffect } from 'react'
import { X, Camera, LogOut, RotateCcw, Users } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { dataService } from '../services/dataService'
import { Avatar } from './Avatar'

export function ProfileModal({ isOpen, onClose, onOpenHousehold }) {
  const {
    user,
    profile,
    myRole,
    demoMode,
    members,
    refreshSessionAndHouseholds,
    switchDemoRoommate,
    resetDemoData,
    signOut,
  } = useAuth()
  const toast = useToast()

  const [fullName, setFullName] = useState(profile?.full_name || '')
  const [avatarFile, setAvatarFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setFullName(profile?.full_name || '')
      setAvatarFile(null)
      setPreviewUrl(null)
    }
  }, [isOpen, profile])

  if (!isOpen || !user) return null

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setAvatarFile(file)
    setPreviewUrl(URL.createObjectURL(file))
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!fullName.trim()) {
      toast.error('Name cannot be empty.')
      return
    }
    setSaving(true)
    try {
      await dataService.updateProfile({
        userId: user.id,
        email: user.email,
        fullName,
        avatarFile,
      })
      await refreshSessionAndHouseholds()
      toast.success('Profile updated.')
      onClose()
    } catch (err) {
      toast.error(err.message || 'Failed to update profile')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <h2 className="text-base font-bold text-[#111827]">Your Profile</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#111827]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 p-5">
          <div className="flex items-center gap-4">
            <div className="relative">
              <Avatar
                name={fullName || profile?.full_name}
                src={previewUrl || profile?.avatar_url}
                size="lg"
              />
              <label className="absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#111827] shadow-xs hover:bg-slate-50">
                <Camera className="h-3.5 w-3.5" />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#111827]">
                {profile?.full_name}
              </p>
              <p className="truncate text-xs text-[#64748B]">{user.email}</p>
              <span className="mt-1 inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#15803D]">
                {myRole}
              </span>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#111827]">Display Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#16A34A] focus:outline-none"
              placeholder="Your name"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-xl bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#15803D] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenHousehold?.()
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm font-semibold text-[#111827] hover:bg-slate-50"
            >
              <Users className="h-4 w-4 text-[#16A34A]" />
              Household
            </button>
          </div>
        </form>

        {demoMode && members.length > 0 && (
          <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wide text-[#64748B]">
                Demo Mode Switch Roommate
              </p>
              <button
                type="button"
                onClick={async () => {
                  await resetDemoData()
                  toast.info('Demo household reset to December sample data.')
                  onClose()
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748B] hover:text-[#111827]"
              >
                <RotateCcw className="h-3 w-3" />
                Reset demo
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {members.map((m) => (
                <button
                  key={m.user_id}
                  type="button"
                  onClick={async () => {
                    await switchDemoRoommate(m.user_id)
                    toast.success(`Switched to ${m.profile?.full_name} (${m.role})`)
                    onClose()
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    m.user_id === user.id
                      ? 'border-[#16A34A] bg-emerald-50 text-[#15803D]'
                      : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#111827]'
                  }`}
                >
                  {m.profile?.full_name} ({m.role})
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="border-t border-[#E2E8F0] px-5 py-3">
          <button
            type="button"
            onClick={async () => {
              onClose()
              await signOut()
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl py-2 text-sm font-semibold text-[#DC2626] hover:bg-red-50"
          >
            <LogOut className="h-4 w-4" />
            Log Out
          </button>
        </div>
      </div>
    </div>
  )
}
