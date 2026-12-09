import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { Loader2, Menu, X } from 'lucide-react'
import { AuthScreen } from './components/auth'
import { ConfirmDialog, ShareModal } from './components/common'
import { DashboardView } from './components/dashboard'
import { DocumentEditor } from './components/editor'
import { Sidebar } from './components/layout'
import { DEFAULT_DEMO_USER_ID, DEMO_PROFILES } from './data/seed'
import { supabase } from './lib/supabase'
import { AuthorizationError } from './services/errors'
import { LocalDemoStorageAdapter } from './services/localStorageAdapter'
import { getWorkspaceAdapter } from './services/storage'
import type {
  DashboardSection,
  DocumentListItem,
  ShareRole,
  UpdateDocumentPatch,
  UserProfile,
  WorkspaceAdapter,
} from './types/document'
import { parseImportedFile } from './utils/importDocument'

const ACTIVE_USER_STORAGE_KEY = 'ajaia_active_demo_user_id'

export interface SupabaseAuthLike {
  getSession: () => Promise<{
    data: { session: Session | null }
    error: { message: string } | null
  }>
  onAuthStateChange: (
    callback: (event: string, session: Session | null) => void,
  ) => {
    data: { subscription: { unsubscribe: () => void } }
  }
  signInWithPassword: (credentials: {
    email: string
    password: string
  }) => Promise<{
    data: { session: Session | null }
    error: { message: string } | null
  }>
  signUp: (credentials: {
    email: string
    password: string
    options?: { data?: { full_name?: string } }
  }) => Promise<{
    data: { session: Session | null; user: User | null }
    error: { message: string } | null
  }>
  resend?: (credentials: {
    type: 'signup'
    email: string
  }) => Promise<{ error: { message: string } | null }>
  signOut: () => Promise<{ error: { message: string } | null }>
}

interface AppProps {
  adapter?: WorkspaceAdapter
  supabaseAuth?: SupabaseAuthLike | null
}

function getInitialDemoUserId(): string {
  if (typeof window !== 'undefined' && window.localStorage) {
    const saved = window.localStorage.getItem(ACTIVE_USER_STORAGE_KEY)
    if (saved && DEMO_PROFILES.some((p) => p.id === saved)) {
      return saved
    }
  }
  return DEFAULT_DEMO_USER_ID
}

function buildProfileFromSupabaseUser(user: User): UserProfile {
  const email = user.email ?? `${user.id}@unknown.local`
  const metaName =
    typeof user.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name.trim()
      : ''
  const fullName = metaName || email.split('@')[0] || 'Workspace User'
  return {
    id: user.id,
    email,
    fullName,
    avatarColor: '#4f46e5',
  }
}

function formatAuthErrorMessage(message: string): string {
  const lower = message.toLowerCase()
  if (
    lower.includes('rate limit') ||
    lower.includes('over_email_send_rate_limit') ||
    lower.includes('too many requests')
  ) {
    return "Supabase's built-in email send rate limit was reached. Wait a few minutes, configure custom SMTP in Supabase Auth settings, or sign in if your account is already confirmed."
  }
  return message
}

function isSessionExpiredError(err: unknown): boolean {
  if (!(err instanceof AuthorizationError)) return false
  const msg = err.message.toLowerCase()
  return msg.includes('session') || msg.includes('sign in')
}

function App({ adapter: injectedAdapter, supabaseAuth: injectedAuth }: AppProps) {
  const adapter = useMemo(
    () => injectedAdapter ?? getWorkspaceAdapter(),
    [injectedAdapter],
  )
  const isSupabaseMode = adapter.mode === 'supabase'
  const authApi: SupabaseAuthLike | null = useMemo(() => {
    if (!isSupabaseMode) return null
    if (injectedAuth !== undefined) return injectedAuth
    return supabase?.auth ?? null
  }, [isSupabaseMode, injectedAuth])

  const [authInitialized, setAuthInitialized] = useState(!isSupabaseMode)
  const [supabaseSession, setSupabaseSession] = useState<Session | null>(null)
  const [authError, setAuthError] = useState<string | null>(null)

  const [demoUserId, setDemoUserId] = useState<string>(getInitialDemoUserId)
  const [profiles, setProfiles] = useState<UserProfile[]>(() =>
    isSupabaseMode ? [] : DEMO_PROFILES,
  )
  const [documents, setDocuments] = useState<DocumentListItem[]>([])
  const [activeDocument, setActiveDocument] = useState<DocumentListItem | null>(null)
  const [activeSection, setActiveSection] = useState<DashboardSection>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [shareModalDocId, setShareModalDocId] = useState<string | null>(null)
  const [deleteCandidate, setDeleteCandidate] = useState<DocumentListItem | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const activeUserId: string | null = isSupabaseMode
    ? (supabaseSession?.user?.id ?? null)
    : demoUserId

  const activeUser: UserProfile | null = useMemo(() => {
    if (!activeUserId) return null
    const matched = profiles.find((p) => p.id === activeUserId)
    if (matched) return matched
    if (isSupabaseMode && supabaseSession?.user) {
      return buildProfileFromSupabaseUser(supabaseSession.user)
    }
    return isSupabaseMode ? null : DEMO_PROFILES[0]
  }, [activeUserId, profiles, isSupabaseMode, supabaseSession])

  // Restore Supabase session on mount and subscribe to auth state changes
  useEffect(() => {
    if (!isSupabaseMode || !authApi) {
      return
    }

    let active = true

    authApi
      .getSession()
      .then(({ data, error: sessionErr }) => {
        if (!active) return
        if (sessionErr) {
          setSupabaseSession(null)
          setAuthError(sessionErr.message)
          setLoading(false)
        } else {
          setSupabaseSession(data.session)
          setAuthError(null)
          if (!data.session) {
            setLoading(false)
          }
        }
        setAuthInitialized(true)
      })
      .catch((err) => {
        if (!active) return
        setSupabaseSession(null)
        setAuthError(
          err instanceof Error ? err.message : 'Failed to restore Supabase session.',
        )
        setAuthInitialized(true)
        setLoading(false)
      })

    const { data: listener } = authApi.onAuthStateChange((event, nextSession) => {
      if (!active) return
      setSupabaseSession(nextSession)
      setAuthInitialized(true)
      if (event === 'SIGNED_OUT' || !nextSession) {
        setProfiles([])
        setDocuments([])
        setActiveDocument(null)
        setShareModalDocId(null)
        setDeleteCandidate(null)
        setImportError(null)
        setError(null)
        setLoading(false)
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        setAuthError(null)
        setLoading(true)
      }
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [isSupabaseMode, authApi])

  const handleSessionExpiryIfNeeded = useCallback(
    (err: unknown): boolean => {
      if (!isSupabaseMode || !isSessionExpiredError(err)) {
        return false
      }
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Your Supabase session expired. Please sign in again.',
      )
      setSupabaseSession(null)
      setActiveDocument(null)
      setShareModalDocId(null)
      setDeleteCandidate(null)
      setDocuments([])
      setProfiles([])
      if (authApi) {
        void authApi.signOut()
      }
      return true
    },
    [isSupabaseMode, authApi],
  )

  const refreshWorkspace = useCallback(
    async (userId: string) => {
      try {
        const [loadedProfiles, loadedDocs] = await Promise.all([
          adapter.listProfiles(userId),
          adapter.listDocuments(userId),
        ])
        setProfiles(loadedProfiles)
        setDocuments(loadedDocs)
        setError(null)
      } catch (err) {
        if (!handleSessionExpiryIfNeeded(err)) {
          setError(
            err instanceof Error ? err.message : 'Unable to load workspace documents.',
          )
          setDocuments([])
        }
      } finally {
        setLoading(false)
      }
    },
    [adapter, handleSessionExpiryIfNeeded],
  )

  useEffect(() => {
    if (!authInitialized || !activeUserId) {
      return
    }
    let active = true
    Promise.all([
      adapter.listProfiles(activeUserId),
      adapter.listDocuments(activeUserId),
    ])
      .then(([loadedProfiles, loadedDocs]) => {
        if (!active) return
        setProfiles(loadedProfiles)
        setDocuments(loadedDocs)
        setError(null)
      })
      .catch((err) => {
        if (!active) return
        if (!handleSessionExpiryIfNeeded(err)) {
          setError(
            err instanceof Error ? err.message : 'Unable to load workspace documents.',
          )
          setDocuments([])
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [adapter, activeUserId, authInitialized, handleSessionExpiryIfNeeded])

  const handleSignIn = async (email: string, password: string) => {
    if (!authApi) {
      throw new Error('Supabase Auth client is not configured.')
    }
    setAuthError(null)
    const { data, error: signInError } = await authApi.signInWithPassword({
      email,
      password,
    })
    if (signInError) {
      throw new Error(signInError.message)
    }
    if (data.session) {
      setLoading(true)
      setSupabaseSession(data.session)
    }
  }

  const handleSignUp = async (
    email: string,
    password: string,
    fullName: string,
  ): Promise<string | null> => {
    if (!authApi) {
      throw new Error('Supabase Auth client is not configured.')
    }
    setAuthError(null)
    const { data, error: signUpError } = await authApi.signUp({
      email,
      password,
      options: fullName ? { data: { full_name: fullName } } : undefined,
    })
    if (signUpError) {
      throw new Error(formatAuthErrorMessage(signUpError.message))
    }
    if (data.session) {
      setLoading(true)
      setSupabaseSession(data.session)
      return null
    }
    if (
      data.user &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
    ) {
      return 'An account for this email already exists. Please sign in or check your inbox for a confirmation link.'
    }
    return 'Account created. Check your email to confirm your address, then sign in.'
  }

  const handleResendConfirmation = async (email: string) => {
    if (!authApi?.resend) {
      throw new Error('Resending confirmation emails is not available.')
    }
    const { error: resendError } = await authApi.resend({
      type: 'signup',
      email,
    })
    if (resendError) {
      throw new Error(formatAuthErrorMessage(resendError.message))
    }
  }

  const handleSignOut = async () => {
    if (!authApi) return
    setAuthError(null)
    const { error: signOutError } = await authApi.signOut()
    if (signOutError) {
      setError(signOutError.message)
      return
    }
    setSupabaseSession(null)
    setProfiles([])
    setDocuments([])
    setActiveDocument(null)
    setShareModalDocId(null)
    setDeleteCandidate(null)
    setImportError(null)
  }

  const handleSwitchDemoUser = (nextUserId: string) => {
    if (isSupabaseMode) return
    setLoading(true)
    setError(null)
    setDemoUserId(nextUserId)
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(ACTIVE_USER_STORAGE_KEY, nextUserId)
    }
    setActiveDocument(null)
    setShareModalDocId(null)
    setDeleteCandidate(null)
    setImportError(null)
    setMobileNavOpen(false)
  }

  const handleOpenDocument = async (documentId: string) => {
    if (!activeUserId) return
    setError(null)
    try {
      const doc = await adapter.getDocument(documentId, activeUserId)
      setActiveDocument(doc)
      setMobileNavOpen(false)
    } catch (err) {
      if (!handleSessionExpiryIfNeeded(err)) {
        setError(err instanceof Error ? err.message : 'Unable to open document.')
      }
    }
  }

  const handleCreateDocument = async () => {
    if (!activeUserId) return
    setError(null)
    setImportError(null)
    try {
      const created = await adapter.createDocument(activeUserId, {
        title: 'Untitled Document',
      })
      setDocuments((prev) => [created, ...prev])
      setActiveDocument(created)
      setMobileNavOpen(false)
    } catch (err) {
      if (!handleSessionExpiryIfNeeded(err)) {
        setError(err instanceof Error ? err.message : 'Failed to create document.')
      }
    }
  }

  const handleSaveDocument = async (
    documentId: string,
    patch: UpdateDocumentPatch,
  ) => {
    if (!activeUserId) {
      throw new AuthorizationError('Authentication required to save changes.')
    }
    try {
      const updated = await adapter.updateDocument(documentId, activeUserId, patch)
      setDocuments((prev) => {
        const next = prev.map((d) => (d.id === updated.id ? updated : d))
        return next.sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        )
      })
      setActiveDocument((prev) => (prev && prev.id === updated.id ? updated : prev))
    } catch (err) {
      handleSessionExpiryIfNeeded(err)
      throw err
    }
  }

  const handleRenameDocument = async (documentId: string, nextTitle: string) => {
    setError(null)
    try {
      await handleSaveDocument(documentId, { title: nextTitle })
    } catch (err) {
      if (!isSessionExpiredError(err)) {
        setError(err instanceof Error ? err.message : 'Failed to rename document.')
      }
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteCandidate || !activeUserId) return
    setDeleteBusy(true)
    setError(null)
    try {
      await adapter.deleteDocument(deleteCandidate.id, activeUserId)
      setDocuments((prev) => prev.filter((d) => d.id !== deleteCandidate.id))
      if (activeDocument?.id === deleteCandidate.id) {
        setActiveDocument(null)
      }
      if (shareModalDocId === deleteCandidate.id) {
        setShareModalDocId(null)
      }
      setDeleteCandidate(null)
    } catch (err) {
      if (!handleSessionExpiryIfNeeded(err)) {
        setError(err instanceof Error ? err.message : 'Failed to delete document.')
      }
      setDeleteCandidate(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  const handleShare = async (
    documentId: string,
    email: string,
    role: ShareRole,
  ) => {
    if (!activeUserId) {
      throw new AuthorizationError('Authentication required to manage sharing.')
    }
    try {
      const updatedShares = await adapter.shareDocument(
        documentId,
        activeUserId,
        email,
        role,
      )
      setDocuments((prev) =>
        prev.map((d) => (d.id === documentId ? { ...d, shares: updatedShares } : d)),
      )
      setActiveDocument((prev) =>
        prev && prev.id === documentId ? { ...prev, shares: updatedShares } : prev,
      )
    } catch (err) {
      handleSessionExpiryIfNeeded(err)
      throw err
    }
  }

  const handleRevokeShare = async (documentId: string, targetUserId: string) => {
    if (!activeUserId) {
      throw new AuthorizationError('Authentication required to revoke sharing.')
    }
    try {
      const updatedShares = await adapter.revokeShare(
        documentId,
        activeUserId,
        targetUserId,
      )
      setDocuments((prev) =>
        prev.map((d) => (d.id === documentId ? { ...d, shares: updatedShares } : d)),
      )
      setActiveDocument((prev) =>
        prev && prev.id === documentId ? { ...prev, shares: updatedShares } : prev,
      )
    } catch (err) {
      handleSessionExpiryIfNeeded(err)
      throw err
    }
  }

  const handleTriggerImport = () => {
    setImportError(null)
    fileInputRef.current?.click()
  }

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !activeUserId) return

    setImportError(null)
    setError(null)
    try {
      const imported = await parseImportedFile(file)
      const created = await adapter.createDocument(activeUserId, {
        title: imported.title,
        content: imported.content,
      })
      setDocuments((prev) => [created, ...prev])
      setActiveDocument(created)
      setMobileNavOpen(false)
    } catch (err) {
      if (!handleSessionExpiryIfNeeded(err)) {
        setImportError(
          err instanceof Error ? err.message : 'Failed to import selected file.',
        )
      }
    }
  }

  const handleResetDemo = () => {
    if (!isSupabaseMode && adapter instanceof LocalDemoStorageAdapter && activeUserId) {
      setLoading(true)
      setError(null)
      adapter.resetDemoData()
      setActiveDocument(null)
      setShareModalDocId(null)
      setDeleteCandidate(null)
      setImportError(null)
      void refreshWorkspace(activeUserId)
    }
  }

  const shareModalDocument = useMemo(() => {
    if (!shareModalDocId) return null
    return (
      (activeDocument?.id === shareModalDocId ? activeDocument : null) ??
      documents.find((d) => d.id === shareModalDocId) ??
      null
    )
  }, [shareModalDocId, activeDocument, documents])

  const counts = useMemo(() => {
    const owned = documents.filter((d) => d.accessRole === 'owner').length
    const shared = documents.filter((d) => d.accessRole !== 'owner').length
    return {
      all: documents.length,
      recent: Math.min(documents.length, 6),
      owned,
      shared,
    }
  }, [documents])

  if (isSupabaseMode && !authInitialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        <div className="flex items-center gap-2.5">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          Restoring Supabase session...
        </div>
      </div>
    )
  }

  if (isSupabaseMode && (!supabaseSession || !activeUser)) {
    return (
      <AuthScreen
        onSignIn={handleSignIn}
        onSignUp={handleSignUp}
        onResendConfirmation={authApi?.resend ? handleResendConfirmation : undefined}
        externalError={authError}
      />
    )
  }

  if (!activeUser) {
    return null
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50 text-slate-900">
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md"
        onChange={(e) => void handleFileChange(e)}
        className="hidden"
        aria-label="Import text or markdown file"
      />

      {activeDocument ? (
        <DocumentEditor
          key={activeDocument.id}
          document={activeDocument}
          storageMode={adapter.mode}
          onSave={handleSaveDocument}
          onBack={() => setActiveDocument(null)}
          onOpenShare={(doc) => setShareModalDocId(doc.id)}
          onRequestDelete={(doc) => setDeleteCandidate(doc)}
        />
      ) : (
        <div className="flex h-full flex-1 flex-col overflow-hidden lg:flex-row">
          {/* Mobile top header */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
                A
              </div>
              <span className="text-sm font-semibold text-slate-900">
                Ajaia Workspace
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen((open) => !open)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
              aria-label="Toggle navigation menu"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>

          {/* Sidebar */}
          <div
            className={`${
              mobileNavOpen
                ? 'fixed inset-0 z-40 flex bg-slate-900/30 lg:static lg:bg-transparent'
                : 'hidden lg:flex'
            }`}
          >
            <div className="h-full w-72 bg-white shadow-xl lg:shadow-none">
              <Sidebar
                activeSection={activeSection}
                onSelectSection={(sec) => {
                  setActiveSection(sec)
                  setMobileNavOpen(false)
                }}
                onCreateDocument={() => void handleCreateDocument()}
                onTriggerImport={handleTriggerImport}
                profiles={profiles}
                activeUser={activeUser}
                onSwitchUser={handleSwitchDemoUser}
                onSignOut={isSupabaseMode ? () => void handleSignOut() : undefined}
                storageMode={adapter.mode}
                counts={counts}
                onResetDemo={
                  !isSupabaseMode && adapter instanceof LocalDemoStorageAdapter
                    ? handleResetDemo
                    : undefined
                }
              />
            </div>
            {mobileNavOpen && (
              <div
                className="flex-1 lg:hidden"
                onClick={() => setMobileNavOpen(false)}
                aria-hidden="true"
              />
            )}
          </div>

          {/* Dashboard main content */}
          <DashboardView
            section={activeSection}
            documents={documents}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            loading={loading}
            error={error}
            importError={importError}
            onDismissImportError={() => setImportError(null)}
            onOpenDocument={(id) => void handleOpenDocument(id)}
            onCreateDocument={() => void handleCreateDocument()}
            onTriggerImport={handleTriggerImport}
            onRenameDocument={handleRenameDocument}
            onShareDocument={(doc) => setShareModalDocId(doc.id)}
            onRequestDeleteDocument={(doc) => setDeleteCandidate(doc)}
          />
        </div>
      )}

      <ShareModal
        open={Boolean(shareModalDocument)}
        document={shareModalDocument}
        profiles={profiles}
        onShare={handleShare}
        onRevoke={handleRevokeShare}
        onClose={() => setShareModalDocId(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteCandidate)}
        title="Delete document?"
        description={
          deleteCandidate
            ? `This will permanently delete "${deleteCandidate.title}" and remove all collaborator access.`
            : ''
        }
        confirmLabel="Delete document"
        isBusy={deleteBusy}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleteBusy) setDeleteCandidate(null)
        }}
      />
    </div>
  )
}

export default App
