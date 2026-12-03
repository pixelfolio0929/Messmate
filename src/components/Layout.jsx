import { useState } from 'react'
import { NavLink, Outlet, Link } from 'react-router-dom'
import { Home, PlusCircle, CalendarDays, Scale, ShoppingBasket, Users, ChevronDown } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { Avatar } from './Avatar'
import { NotificationsMenu } from './NotificationsMenu'
import { HouseholdModal } from './HouseholdModal'
import { ProfileModal } from './ProfileModal'

const NAV_ITEMS = [
  { to: '/', label: 'Home', mobileLabel: 'Home', icon: Home, end: true },
  { to: '/add', label: 'Add Purchase', mobileLabel: 'Add Purchase', icon: PlusCircle },
  { to: '/monthly', label: 'Monthly Total', mobileLabel: 'Monthly Total', icon: CalendarDays },
  { to: '/settlement', label: 'Settlement', mobileLabel: 'Settlement', icon: Scale },
]

export function Layout() {
  const { profile, activeHousehold, demoMode } = useAuth()
  const [householdModalOpen, setHouseholdModalOpen] = useState(false)
  const [profileModalOpen, setProfileModalOpen] = useState(false)

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 md:pb-10">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
          {/* Logo + Household menu */}
          <div className="flex min-w-0 items-center gap-2.5">
            <Link to="/" className="flex shrink-0 items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#16A34A] text-white shadow-xs">
                <ShoppingBasket className="h-5 w-5" />
              </div>
              <span className="font-display text-lg font-extrabold tracking-tight text-[#111827]">
                MessMate
              </span>
            </Link>

            {activeHousehold && (
              <button
                type="button"
                onClick={() => setHouseholdModalOpen(true)}
                className="inline-flex min-w-0 items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#111827] transition-colors hover:border-slate-300 hover:bg-slate-100"
                title="Household & Roommates"
              >
                <Users className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                <span className="max-w-[110px] truncate sm:max-w-[160px]">
                  {activeHousehold.name}
                </span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
              </button>
            )}
          </div>

          {/* Desktop 4-section navigation */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-emerald-50 text-[#15803D]'
                        : 'text-[#64748B] hover:bg-slate-100 hover:text-[#111827]'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </NavLink>
              )
            })}
          </nav>

          {/* Top-right: Notifications & Profile */}
          <div className="flex shrink-0 items-center gap-2">
            {demoMode && (
              <span className="hidden rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#15803D] lg:inline-flex">
                Demo
              </span>
            )}
            <NotificationsMenu />
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white p-1 pr-2.5 transition-colors hover:bg-slate-50"
              aria-label="Open profile menu"
            >
              <Avatar name={profile?.full_name} src={profile?.avatar_url} size="sm" />
              <span className="hidden max-w-[90px] truncate text-xs font-semibold text-[#111827] sm:inline">
                {profile?.full_name || 'Profile'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-5xl px-4 py-5 sm:py-6">
        <Outlet />
      </main>

      {/* Fixed App-Style Mobile Bottom Navigation (4 core sections) */}
      <nav
        className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-4 border-t border-[#E2E8F0] bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(15,23,42,0.08)] md:hidden"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold transition-all active:scale-95 ${
                  isActive ? 'text-[#16A34A]' : 'text-[#64748B]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                      isActive ? 'bg-emerald-50 text-[#16A34A]' : ''
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="truncate">{item.mobileLabel}</span>
                </>
              )}
            </NavLink>
          )
        })}
      </nav>

      {/* Household & Profile Modals */}
      <HouseholdModal
        isOpen={householdModalOpen}
        onClose={() => setHouseholdModalOpen(false)}
      />
      <ProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        onOpenHousehold={() => setHouseholdModalOpen(true)}
      />
    </div>
  )
}
