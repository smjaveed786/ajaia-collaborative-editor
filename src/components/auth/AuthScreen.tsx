import { useState, type FormEvent } from 'react'
import { Loader2, Lock, LogIn, Mail, RefreshCw, User, UserPlus } from 'lucide-react'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface AuthScreenProps {
  onSignIn: (email: string, password: string) => Promise<void>
  onSignUp: (email: string, password: string, fullName: string) => Promise<string | null>
  onResendConfirmation?: (email: string) => Promise<void>
  externalError?: string | null
}

export function AuthScreen({
  onSignIn,
  onSignUp,
  onResendConfirmation,
  externalError = null,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState<string | null>(
    null,
  )

  const displayedError = error ?? externalError

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setNotice(null)

    const trimmedName = fullName.trim()
    const trimmedEmail = email.trim().toLowerCase()

    if (mode === 'sign-up') {
      if (!trimmedName) {
        setError('Full name is required to create an account.')
        return
      }
      if (trimmedName.length < 2) {
        setError('Full name must be at least 2 characters.')
        return
      }
    }

    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Please enter a valid email address.')
      return
    }

    if (!password) {
      setError('Password is required.')
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'sign-in') {
        await onSignIn(trimmedEmail, password)
      } else {
        const confirmationMessage = await onSignUp(
          trimmedEmail,
          password,
          trimmedName,
        )
        if (confirmationMessage) {
          setNotice(confirmationMessage)
          setPendingConfirmationEmail(trimmedEmail)
          setMode('sign-in')
          setPassword('')
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Authentication failed.'
      setError(message)
      if (message.toLowerCase().includes('email not confirmed')) {
        setPendingConfirmationEmail(trimmedEmail)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleResend = async () => {
    const targetEmail = (pendingConfirmationEmail ?? email.trim()).toLowerCase()
    if (!onResendConfirmation || !EMAIL_PATTERN.test(targetEmail)) return

    setError(null)
    setResending(true)
    try {
      await onResendConfirmation(targetEmail)
      setNotice(`Confirmation email resent to ${targetEmail}. Check your inbox.`)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to resend confirmation email.',
      )
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-base font-bold text-white">
              A
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-slate-900">
                Ajaia Workspace
              </h1>
              <p className="text-xs text-slate-500">Collaborative Document Editor</p>
            </div>
          </div>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
            Supabase Cloud
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Authentication mode"
          className="mt-6 grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-100 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'sign-in'}
            onClick={() => {
              setMode('sign-in')
              setError(null)
            }}
            className={`rounded-md py-1.5 text-sm font-medium transition ${
              mode === 'sign-in'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'sign-up'}
            onClick={() => {
              setMode('sign-up')
              setError(null)
              setNotice(null)
            }}
            className={`rounded-md py-1.5 text-sm font-medium transition ${
              mode === 'sign-up'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Create Account
          </button>
        </div>

        <form noValidate onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
          {mode === 'sign-up' && (
            <div>
              <label
                htmlFor="auth-full-name"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Full Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="auth-full-name"
                  type="text"
                  required
                  minLength={2}
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Jane Doe"
                  disabled={submitting}
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                disabled={submitting}
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                disabled={submitting}
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60"
              />
            </div>
          </div>

          {displayedError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
            >
              {displayedError}
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800"
            >
              {notice}
            </div>
          )}

          {pendingConfirmationEmail && onResendConfirmation && (
            <button
              type="button"
              onClick={() => void handleResend()}
              disabled={resending || submitting}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
            >
              {resending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Resending confirmation...
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Resend confirmation email to {pendingConfirmationEmail}
                </>
              )}
            </button>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {mode === 'sign-in' ? 'Signing in...' : 'Creating account...'}
              </>
            ) : mode === 'sign-in' ? (
              <>
                <LogIn className="h-4 w-4" />
                Sign In
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                Create Account
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  )
}
