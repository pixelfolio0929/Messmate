import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, BellRing, CheckCheck, ShoppingBag, Scale, UserPlus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { dataService } from '../services/dataService'
import { formatDistanceToNow } from 'date-fns'

export function NotificationsMenu() {
  const {
    notifications,
    unreadCount,
    activeHouseholdId,
    user,
    refreshNotifications,
    notificationPermission,
    enablePhoneNotifications,
  } = useAuth()
  const [open, setOpen] = useState(false)
  const panelRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!open) return undefined
    const handleOutside = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [open])

  const handleNotificationClick = async (item) => {
    if (!item.is_read) {
      await dataService.markNotificationRead(item.id)
      await refreshNotifications()
    }
    setOpen(false)
    if (item.type === 'month_finalized' || item.type === 'month_reopened') {
      navigate('/settlement')
    } else if (item.purchase_id) {
      navigate(`/?highlight=${item.purchase_id}`)
    } else {
      navigate('/')
    }
  }

  const handleMarkAllRead = async () => {
    if (!activeHouseholdId || !user?.id) return
    await dataService.markAllNotificationsRead(activeHouseholdId, user.id)
    await refreshNotifications()
  }

  const getIcon = (type) => {
    if (type === 'month_finalized' || type === 'month_reopened' || type === 'settlement_marked') {
      return <Scale className="h-4 w-4 text-[#16A34A]" />
    }
    if (type === 'member_joined') {
      return <UserPlus className="h-4 w-4 text-[#16A34A]" />
    }
    return <ShoppingBag className="h-4 w-4 text-[#16A34A]" />
  }

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#111827] transition-colors hover:bg-slate-50"
      >
        <Bell className="h-5 w-5 text-[#64748B]" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#16A34A] px-1 text-[11px] font-bold text-white shadow-xs">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed left-3 right-3 top-16 z-50 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-96">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
            <div>
              <h3 className="text-sm font-bold text-[#111827]">Notifications</h3>
              <p className="text-xs text-[#64748B]">
                {unreadCount > 0 ? `${unreadCount} unread updates` : 'All caught up'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#16A34A] hover:bg-emerald-50"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          {notificationPermission === 'default' && (
            <div className="flex items-center justify-between gap-2 border-b border-emerald-100 bg-emerald-50/70 px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs text-[#111827]">
                <BellRing className="h-4 w-4 shrink-0 text-[#16A34A]" />
                <span>Get pop-up alerts on your device</span>
              </div>
              <button
                type="button"
                onClick={enablePhoneNotifications}
                className="shrink-0 rounded-lg bg-[#16A34A] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#15803D]"
              >
                Turn On
              </button>
            </div>
          )}

          {notificationPermission === 'denied' && (
            <div className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-[11px] text-[#64748B]">
              Device pop-up alerts are blocked in browser settings.
            </div>
          )}

          <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Bell className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-[#111827]">No notifications yet</p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  You will be notified immediately when a roommate adds a purchase.
                </p>
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleNotificationClick(n)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                    !n.is_read ? 'bg-emerald-50/40' : 'bg-white'
                  }`}
                >
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-50">
                    {getIcon(n.type)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-bold text-[#111827]">{n.title}</p>
                      {!n.is_read && <span className="h-2 w-2 shrink-0 rounded-full bg-[#16A34A]" />}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-[#64748B]">{n.message}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
