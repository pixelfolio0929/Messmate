import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { supabase, isSupabaseConfigured } from '../lib/supabase'
import { dataService, isDemoModeActive, setDemoMode } from '../services/dataService'
import { demoStore } from '../lib/demoStore'
import { useToast } from './ToastContext'
import {
  getNotificationPermission,
  registerMessMateServiceWorker,
  requestNotificationPermission,
  showLocalSystemNotification,
} from '../lib/notifications'

const AuthContext = createContext(null)
const ACTIVE_HOUSEHOLD_KEY = 'messmate_active_household_id'

function getNotificationUrl(item) {
  if (item?.type === 'month_finalized' || item?.type === 'month_reopened') {
    return '/settlement'
  }
  if (item?.purchase_id) {
    return `/?highlight=${item.purchase_id}`
  }
  return '/'
}

export function AuthProvider({ children }) {
  const toast = useToast()
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState(null)
  const [households, setHouseholds] = useState([])
  const [activeHouseholdId, setActiveHouseholdId] = useState(
    () => localStorage.getItem(ACTIVE_HOUSEHOLD_KEY) || null,
  )
  const [householdDetails, setHouseholdDetails] = useState(null)
  const [notifications, setNotifications] = useState([])
  const [realtimeTick, setRealtimeTick] = useState(0)
  const [demoMode, setDemoModeState] = useState(() => isDemoModeActive())
  const [authError, setAuthError] = useState('')
  const [notificationPermission, setNotificationPermission] = useState(() =>
    getNotificationPermission(),
  )

  const activeHouseholdIdRef = useRef(activeHouseholdId)
  const seenNotificationIdsRef = useRef(new Set())
  const notificationsInitializedRef = useRef(false)

  useEffect(() => {
    activeHouseholdIdRef.current = activeHouseholdId
  }, [activeHouseholdId])

  useEffect(() => {
    if (session?.user?.id) {
      registerMessMateServiceWorker()
    }
  }, [session?.user?.id])

  const notifyUserOfNewAlert = useCallback(
    (item) => {
      if (!item || !item.id || seenNotificationIdsRef.current.has(item.id)) return
      seenNotificationIdsRef.current.add(item.id)
      toast.info(item.title, item.message)
      showLocalSystemNotification({
        title: item.title,
        body: item.message,
        tag: item.id,
        url: getNotificationUrl(item),
      })
    },
    [toast],
  )

  const loadNotifications = useCallback(
    async (hid, uid, { notifyNew = false } = {}) => {
      if (!hid || !uid) {
        setNotifications([])
        notificationsInitializedRef.current = false
        seenNotificationIdsRef.current.clear()
        return
      }
      try {
        const list = await dataService.getNotifications(hid, uid)
        if (!notificationsInitializedRef.current) {
          list.forEach((n) => seenNotificationIdsRef.current.add(n.id))
          notificationsInitializedRef.current = true
        } else if (notifyNew) {
          list
            .filter((n) => !n.is_read && !seenNotificationIdsRef.current.has(n.id))
            .forEach((n) => notifyUserOfNewAlert(n))
        }
        setNotifications(list)
      } catch (err) {
        console.error('Failed to load notifications', err)
      }
    },
    [notifyUserOfNewAlert],
  )

  const loadHouseholdData = useCallback(
    async (hid, uid) => {
      if (!hid) {
        setHouseholdDetails(null)
        setNotifications([])
        return
      }
      try {
        const details = await dataService.getHouseholdDetails(hid)
        setHouseholdDetails(details)
        await loadNotifications(hid, uid)
      } catch (err) {
        console.error('Failed to load household details', err)
      }
    },
    [loadNotifications],
  )

  const syncWithSession = useCallback(
    async (providedSession = undefined) => {
      setAuthError('')
      try {
        const sess =
          providedSession !== undefined
            ? providedSession
            : await dataService.getSession()

        setSession(sess)
        if (!sess?.user) {
          setHouseholds([])
          setHouseholdDetails(null)
          setNotifications([])
          return
        }

        const list = await dataService.getUserHouseholds(sess.user.id)
        setHouseholds(list)

        const stored = localStorage.getItem(ACTIVE_HOUSEHOLD_KEY)
        const chosen =
          list.find((h) => h.id === stored)?.id ||
          list.find((h) => h.id === activeHouseholdIdRef.current)?.id ||
          list[0]?.id ||
          null

        setActiveHouseholdId(chosen)
        if (chosen) {
          localStorage.setItem(ACTIVE_HOUSEHOLD_KEY, chosen)
          await loadHouseholdData(chosen, sess.user.id)
        } else {
          localStorage.removeItem(ACTIVE_HOUSEHOLD_KEY)
          setHouseholdDetails(null)
          setNotifications([])
        }
      } catch (err) {
        console.error('Auth initialization error:', err)
        setAuthError(err?.message || 'Could not load your account data.')
      } finally {
        setLoading(false)
      }
    },
    [loadHouseholdData],
  )

  const refreshSessionAndHouseholds = useCallback(async () => {
    await syncWithSession(undefined)
  }, [syncWithSession])

  useEffect(() => {
    setLoading(true)
    syncWithSession(undefined)
  }, [demoMode, syncWithSession])

  // Subscribe to Supabase Auth state changes safely (deferred to avoid auth lock deadlock)
  useEffect(() => {
    if (!isSupabaseConfigured || demoMode || !supabase) return undefined
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, supaSession) => {
      if (event === 'SIGNED_OUT') {
        setTimeout(() => {
          syncWithSession(null)
        }, 0)
        return
      }
      if (
        event === 'SIGNED_IN' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED'
      ) {
        setTimeout(async () => {
          if (supaSession?.user) {
            const hydrated = await dataService.hydrateSessionUser(supaSession.user)
            await syncWithSession(hydrated)
          } else {
            await syncWithSession(null)
          }
        }, 0)
      }
    })
    return () => subscription.unsubscribe()
  }, [demoMode, syncWithSession])

  // Subscribe to Realtime changes for the active household
  useEffect(() => {
    const uid = session?.user?.id
    if (!activeHouseholdId || !uid) return undefined

    notificationsInitializedRef.current = false
    seenNotificationIdsRef.current.clear()

    const unsubscribe = dataService.subscribeHouseholdRealtime({
      householdId: activeHouseholdId,
      userId: uid,
      onPurchasesChange: () => {
        setRealtimeTick((t) => t + 1)
      },
      onNotificationsChange: (payload) => {
        if (payload?.eventType === 'INSERT' && payload?.new) {
          notifyUserOfNewAlert(payload.new)
        }
        loadNotifications(activeHouseholdId, uid, { notifyNew: true })
      },
      onSettlementChange: () => {
        loadHouseholdData(activeHouseholdId, uid)
        setRealtimeTick((t) => t + 1)
      },
    })

    return unsubscribe
  }, [activeHouseholdId, session?.user?.id, loadNotifications, loadHouseholdData, notifyUserOfNewAlert])

  const selectHousehold = useCallback(
    async (hid) => {
      setActiveHouseholdId(hid)
      if (hid) {
        localStorage.setItem(ACTIVE_HOUSEHOLD_KEY, hid)
      } else {
        localStorage.removeItem(ACTIVE_HOUSEHOLD_KEY)
      }
      if (session?.user?.id) {
        await loadHouseholdData(hid, session.user.id)
      }
    },
    [loadHouseholdData, session?.user?.id],
  )

  const enableDemoMode = useCallback(async () => {
    setDemoMode(true)
    setDemoModeState(true)
    await demoStore.signInDemoDefault()
    await syncWithSession(undefined)
  }, [syncWithSession])

  const disableDemoMode = useCallback(() => {
    setDemoMode(false)
    setDemoModeState(false)
  }, [])

  const switchDemoRoommate = useCallback(
    async (userId) => {
      if (!isDemoModeActive()) return
      await demoStore.switchDemoUser(userId)
      await syncWithSession(undefined)
      setRealtimeTick((t) => t + 1)
    },
    [syncWithSession],
  )

  const resetDemoData = useCallback(async () => {
    if (!isDemoModeActive()) return
    demoStore.resetDemo()
    await syncWithSession(undefined)
    setRealtimeTick((t) => t + 1)
  }, [syncWithSession])

  const signOut = useCallback(async () => {
    await dataService.signOut()
    localStorage.removeItem(ACTIVE_HOUSEHOLD_KEY)
    sessionStorage.removeItem('messmate_pending_invite')
    setSession(null)
    setHouseholds([])
    setActiveHouseholdId(null)
    setHouseholdDetails(null)
    setNotifications([])
    setAuthError('')
  }, [])

  const enablePhoneNotifications = useCallback(async () => {
    const perm = await requestNotificationPermission()
    setNotificationPermission(perm)
    if (perm === 'granted') {
      toast.success('Phone notifications enabled!', 'You will get alerts when roommates add purchases.')
      showLocalSystemNotification({
        title: 'MessMate Alerts Enabled',
        body: 'You will now be notified whenever a roommate adds groceries.',
        tag: 'messmate-test-alert',
        url: '/',
      })
    } else if (perm === 'denied') {
      toast.error('Notifications are blocked in your browser settings.')
    }
    return perm
  }, [toast])

  const activeHousehold = households.find((h) => h.id === activeHouseholdId) || null
  const members = householdDetails?.members || []
  const myMemberRecord = members.find((m) => m.user_id === session?.user?.id)
  const myRole = myMemberRecord?.role || activeHousehold?.myRole || 'member'
  const isAdmin = myRole === 'admin'
  const unreadCount = notifications.filter((n) => !n.is_read).length

  const value = {
    loading,
    authError,
    session,
    user: session?.user || null,
    profile: session?.profile || null,
    households,
    activeHousehold,
    activeHouseholdId,
    householdDetails,
    members,
    invitations: householdDetails?.invitations || [],
    myRole,
    isAdmin,
    notifications,
    unreadCount,
    notificationPermission,
    enablePhoneNotifications,
    realtimeTick,
    demoMode,
    isSupabaseConfigured,
    refreshSessionAndHouseholds,
    refreshHousehold: () => loadHouseholdData(activeHouseholdId, session?.user?.id),
    refreshNotifications: () => loadNotifications(activeHouseholdId, session?.user?.id),
    selectHousehold,
    enableDemoMode,
    disableDemoMode,
    switchDemoRoommate,
    resetDemoData,
    signOut,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
