import { useState, useEffect } from 'react'
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { ShoppingBasket, Mail, Lock, User, ArrowRight, Sparkles, CheckCircle2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { dataService } from '../services/dataService'

const PENDING_INVITE_KEY = 'messmate_pending_invite'

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

const registerSchema = z.object({
  fullName: z.string().min(2, 'Enter your full name'),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

const resetSchema = z.object({
  email: z.string().email('Enter a valid email address'),
})

const newPasswordSchema = z.object({
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

export function AuthPage() {
  const [searchParams] = useSearchParams()
  const initialMode = searchParams.get('mode') === 'reset' ? 'reset' : 'login'

  const [mode, setMode] = useState(initialMode) // 'login' | 'register' | 'forgot' | 'reset'
  const [submitting, setSubmitting] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [confirmationEmail, setConfirmationEmail] = useState('')

  const {
    user,
    authError,
    isSupabaseConfigured,
    demoMode,
    enableDemoMode,
    refreshSessionAndHouseholds,
  } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const inviteToken =
    searchParams.get('invite') || sessionStorage.getItem(PENDING_INVITE_KEY)
  const redirectTo =
    location.state?.from || (inviteToken ? `/join/${inviteToken}` : '/')

  useEffect(() => {
    const paramInvite = searchParams.get('invite')
    if (paramInvite) {
      sessionStorage.setItem(PENDING_INVITE_KEY, paramInvite)
    }
  }, [searchParams])

  useEffect(() => {
    if (user && mode !== 'reset') {
      navigate(redirectTo, { replace: true })
    }
  }, [user, mode, navigate, redirectTo])

  const activeSchema =
    mode === 'register'
      ? registerSchema
      : mode === 'forgot'
        ? resetSchema
        : mode === 'reset'
          ? newPasswordSchema
          : loginSchema

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm({
    resolver: zodResolver(activeSchema),
  })

  const switchMode = (nextMode) => {
    setMode(nextMode)
    setResetSent(false)
    setConfirmationEmail('')
    reset()
  }

  const onSubmit = async (values) => {
    setSubmitting(true)
    try {
      if (mode === 'forgot') {
        await dataService.resetPassword(values.email)
        setResetSent(true)
        toast.success('Password reset instructions sent if an account exists.')
        return
      }

      if (mode === 'reset') {
        await dataService.updatePassword(values.password)
        toast.success('Password updated! You are signed in.')
        navigate('/', { replace: true })
        return
      }

      if (mode === 'register') {
        const res = await dataService.signUp({
          fullName: values.fullName,
          email: values.email,
          password: values.password,
        })
        if (res?.user && !res?.session && isSupabaseConfigured && !demoMode) {
          setConfirmationEmail(values.email)
          toast.info('Check your email to confirm your account before logging in.')
          return
        }
        await refreshSessionAndHouseholds()
        toast.success('Account created! Welcome to MessMate.')
        navigate(redirectTo, { replace: true })
        return
      }

      await dataService.signIn({
        email: values.email,
        password: values.password,
      })
      await refreshSessionAndHouseholds()
      toast.success('Signed in to MessMate.')
      navigate(redirectTo, { replace: true })
    } catch (err) {
      const msg = err?.message || 'Authentication failed'
      if (msg.toLowerCase().includes('rate limit')) {
        toast.error('Email rate limit exceeded. Disable "Confirm email" in Supabase Auth settings for instant signup.')
      } else {
        toast.error(msg)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleDemoLaunch = async () => {
    setSubmitting(true)
    try {
      await enableDemoMode()
      toast.success('Entered Villa 14 Kitchen demo household!')
      sessionStorage.removeItem(PENDING_INVITE_KEY)
      navigate(inviteToken ? `/join/${inviteToken}` : '/', { replace: true })
    } catch (err) {
      toast.error(err.message || 'Could not start demo mode')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 py-10">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#16A34A] text-white shadow-sm">
            <ShoppingBasket className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#111827]">MessMate</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Shared grocery expenses &amp; automatic month-end splitting
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-7">
          {!isSupabaseConfigured && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <strong className="font-bold">Supabase not connected:</strong> Set{' '}
              <code className="rounded bg-amber-100 px-1">VITE_SUPABASE_URL</code> and{' '}
              <code className="rounded bg-amber-100 px-1">VITE_SUPABASE_ANON_KEY</code> in{' '}
              your environment variables to share data across roommates.
            </div>
          )}

          {inviteToken && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-medium text-[#15803D]">
              Sign in or create an account to join your roommate&apos;s household.
            </div>
          )}

          {authError && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#DC2626]">
              {authError}
            </div>
          )}
          {(mode === 'login' || mode === 'register') && !confirmationEmail && (
            <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-[#F8FAFC] p-1">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  mode === 'login'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#64748B] hover:text-[#111827]'
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  mode === 'register'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#64748B] hover:text-[#111827]'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {mode === 'forgot' && (
            <div className="mb-5">
              <h2 className="text-base font-bold text-[#111827]">Reset your password</h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Enter your email and we will send you a password recovery link.
              </p>
            </div>
          )}

          {mode === 'reset' && (
            <div className="mb-5">
              <h2 className="text-base font-bold text-[#111827]">Set a new password</h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Enter your new MessMate password below.
              </p>
            </div>
          )}

          {confirmationEmail ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-[#16A34A]" />
              <p className="mt-2 text-sm font-semibold text-[#111827]">Confirm your email</p>
              <p className="mt-1 text-xs text-[#64748B]">
                We sent a confirmation link to <strong>{confirmationEmail}</strong>. Open it, then log in.
              </p>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="mt-4 text-xs font-bold text-[#16A34A] hover:underline"
              >
                Go to Log In
              </button>
            </div>
          ) : resetSent ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-[#16A34A]" />
              <p className="mt-2 text-sm font-semibold text-[#111827]">Check your inbox</p>
              <p className="mt-1 text-xs text-[#64748B]">
                Follow the link in your email to set a new password.
              </p>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="mt-4 text-xs font-bold text-[#16A34A] hover:underline"
              >
                Back to Log In
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="text"
                      placeholder="e.g. Sinan"
                      {...register('fullName')}
                      className="w-full rounded-xl border border-[#E2E8F0] py-2.5 pl-10 pr-3.5 text-sm text-[#111827] focus:border-[#16A34A] focus:outline-none"
                    />
                  </div>
                  {errors.fullName && (
                    <p className="mt-1 text-xs text-[#DC2626]">{errors.fullName.message}</p>
                  )}
                </div>
              )}

              {mode !== 'reset' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="email"
                      placeholder="you@example.com"
                      {...register('email')}
                      className="w-full rounded-xl border border-[#E2E8F0] py-2.5 pl-10 pr-3.5 text-sm text-[#111827] focus:border-[#16A34A] focus:outline-none"
                    />
                  </div>
                  {errors.email && (
                    <p className="mt-1 text-xs text-[#DC2626]">{errors.email.message}</p>
                  )}
                </div>
              )}

              {mode !== 'forgot' && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#111827]">
                      {mode === 'reset' ? 'New Password' : 'Password'}
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-xs font-semibold text-[#16A34A] hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="password"
                      placeholder="••••••••"
                      {...register('password')}
                      className="w-full rounded-xl border border-[#E2E8F0] py-2.5 pl-10 pr-3.5 text-sm text-[#111827] focus:border-[#16A34A] focus:outline-none"
                    />
                  </div>
                  {errors.password && (
                    <p className="mt-1 text-xs text-[#DC2626]">{errors.password.message}</p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] py-2.5 text-sm font-semibold text-white transition hover:bg-[#15803D] disabled:opacity-60"
              >
                <span>
                  {submitting
                    ? 'Please wait...'
                    : mode === 'register'
                      ? 'Create Account'
                      : mode === 'forgot'
                        ? 'Send Reset Link'
                        : mode === 'reset'
                          ? 'Update Password'
                          : 'Log In'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>

              {mode === 'forgot' && (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full text-center text-xs font-semibold text-[#64748B] hover:text-[#111827]"
                >
                  Back to Log In
                </button>
              )}
            </form>
          )}

          {/* Connection Status / Offline Demo Fallback (only when Supabase is not configured) */}
          <div className="mt-6 border-t border-[#E2E8F0] pt-4">
            {!isSupabaseConfigured ? (
              <>
                <button
                  type="button"
                  onClick={handleDemoLaunch}
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 py-2.5 text-xs font-bold text-[#15803D] transition hover:bg-emerald-100"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Continue with Interactive Demo (Villa 14 Kitchen)</span>
                </button>
                <p className="mt-2 text-center text-[11px] text-[#64748B]">
                  Add <code className="rounded bg-slate-100 px-1">VITE_SUPABASE_URL</code> &amp;{' '}
                  <code className="rounded bg-slate-100 px-1">VITE_SUPABASE_ANON_KEY</code> in{' '}
                  <code className="rounded bg-slate-100 px-1">.env</code> to connect live Supabase.
                </p>
              </>
            ) : (
              <p className="text-center text-xs font-medium text-[#15803D]">
                Connected to live Supabase backend
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
