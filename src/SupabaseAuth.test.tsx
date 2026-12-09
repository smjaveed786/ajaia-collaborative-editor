import type { Session, User } from '@supabase/supabase-js'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App, { type SupabaseAuthLike } from './App'
import { DEMO_PROFILES } from './data/seed'
import { AuthorizationError } from './services/errors'
import type { DocumentListItem, WorkspaceAdapter } from './types/document'

function makeSession(userId: string, email: string, fullName: string): Session {
  const user = {
    id: userId,
    email,
    user_metadata: { full_name: fullName },
  } as unknown as User

  return {
    access_token: 'mock-access-token',
    refresh_token: 'mock-refresh-token',
    expires_in: 3600,
    token_type: 'bearer',
    user,
  }
}

function createMockSupabaseAuth(initialSession: Session | null = null) {
  let listener: ((event: string, session: Session | null) => void) | null = null

  const auth: SupabaseAuthLike = {
    getSession: vi.fn().mockResolvedValue({
      data: { session: initialSession },
      error: null,
    }),
    onAuthStateChange: vi.fn((cb) => {
      listener = cb
      return {
        data: {
          subscription: {
            unsubscribe: vi.fn(),
          },
        },
      }
    }),
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    resend: vi.fn().mockResolvedValue({ error: null }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
  }

  return {
    auth,
    emitAuthChange: (event: string, session: Session | null) => {
      listener?.(event, session)
    },
  }
}

function createMockSupabaseWorkspaceAdapter(
  ownerId: string,
  ownerEmail: string,
): WorkspaceAdapter {
  const docs: DocumentListItem[] = [
    {
      id: 'supa-doc-1',
      title: 'Supabase Cloud Roadmap',
      content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Cloud content' }] }] },
      ownerId,
      createdAt: '2026-12-09T10:00:00.000Z',
      updatedAt: '2026-12-09T10:00:00.000Z',
      owner: {
        id: ownerId,
        email: ownerEmail,
        fullName: 'Cloud Owner',
        avatarColor: '#4f46e5',
      },
      accessRole: 'owner',
      shares: [],
    },
  ]

  return {
    mode: 'supabase',
    listProfiles: vi.fn().mockResolvedValue([
      {
        id: ownerId,
        email: ownerEmail,
        fullName: 'Cloud Owner',
        avatarColor: '#4f46e5',
      },
    ]),
    listDocuments: vi.fn().mockResolvedValue(docs),
    getDocument: vi.fn().mockResolvedValue(docs[0]),
    createDocument: vi.fn().mockResolvedValue(docs[0]),
    updateDocument: vi.fn().mockResolvedValue(docs[0]),
    deleteDocument: vi.fn().mockResolvedValue(undefined),
    shareDocument: vi.fn().mockResolvedValue([]),
    revokeShare: vi.fn().mockResolvedValue([]),
  }
}

describe('Supabase Auth & Mode Integration', () => {
  it('renders AuthScreen when unauthenticated in Supabase mode and never uses DEMO_PROFILES', async () => {
    const { auth } = createMockSupabaseAuth(null)
    const adapter = createMockSupabaseWorkspaceAdapter('real-supa-uuid', 'real@ajaia.test')

    render(<App adapter={adapter} supabaseAuth={auth} />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sign In' })).toBeInTheDocument()
    })

    expect(screen.getByText('Supabase Cloud')).toBeInTheDocument()
    expect(screen.queryByLabelText('Switch demo user')).not.toBeInTheDocument()
    expect(adapter.listDocuments).not.toHaveBeenCalled()
    for (const demo of DEMO_PROFILES) {
      expect(screen.queryByText(demo.email)).not.toBeInTheDocument()
    }
  })

  it('shows invalid credentials errors and supports sign-in with real user UUID', async () => {
    const realUuid = '8e2a1b40-9c7f-4a62-9b11-1234567890ab'
    const session = makeSession(realUuid, 'cloud@ajaia.test', 'Cloud Owner')
    const { auth } = createMockSupabaseAuth(null)

    vi.mocked(auth.signInWithPassword)
      .mockResolvedValueOnce({
        data: { session: null },
        error: { message: 'Invalid login credentials' },
      })
      .mockResolvedValueOnce({
        data: { session },
        error: null,
      })

    const adapter = createMockSupabaseWorkspaceAdapter(realUuid, 'cloud@ajaia.test')
    const user = userEvent.setup()

    render(<App adapter={adapter} supabaseAuth={auth} />)

    await waitFor(() => {
      expect(screen.getByLabelText('Email Address')).toBeInTheDocument()
    })

    await user.type(screen.getByLabelText('Email Address'), 'cloud@ajaia.test')
    await user.type(screen.getByLabelText('Password'), 'wrongpass')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid login credentials')

    await user.clear(screen.getByLabelText('Password'))
    await user.type(screen.getByLabelText('Password'), 'correctpass')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    await waitFor(() => {
      expect(screen.getAllByText('Supabase Cloud Roadmap').length).toBeGreaterThan(0)
    })

    expect(adapter.listDocuments).toHaveBeenCalledWith(realUuid)
    expect(adapter.listDocuments).not.toHaveBeenCalledWith(DEMO_PROFILES[0].id)
    expect(screen.queryByLabelText('Switch demo user')).not.toBeInTheDocument()
  })

  it('supports sign-up confirmation message, session restoration via getSession(), and sign-out', async () => {
    const realUuid = '3f9c0a11-7b22-4d33-8e44-abcdefabcdef'
    const restoredSession = makeSession(realUuid, 'restored@ajaia.test', 'Restored User')
    const { auth, emitAuthChange } = createMockSupabaseAuth(restoredSession)

    vi.mocked(auth.signUp).mockResolvedValue({
      data: { session: null, user: { id: 'pending-user' } as User },
      error: null,
    })

    const adapter = createMockSupabaseWorkspaceAdapter(realUuid, 'restored@ajaia.test')
    const user = userEvent.setup()

    render(<App adapter={adapter} supabaseAuth={auth} />)

    // Restores existing session automatically on mount
    await waitFor(() => {
      expect(screen.getAllByText('Supabase Cloud Roadmap').length).toBeGreaterThan(0)
    })
    expect(auth.getSession).toHaveBeenCalled()
    expect(adapter.listDocuments).toHaveBeenCalledWith(realUuid)

    // Sign out returns to AuthScreen
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(auth.signOut).toHaveBeenCalled()

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sign In' })).toBeInTheDocument()
    })

    // Switch to Create Account tab and test sign-up notice
    await user.click(screen.getByRole('tab', { name: 'Create Account' }))
    await user.type(screen.getByLabelText('Full Name'), 'New Collaborator')
    await user.type(screen.getByLabelText('Email Address'), 'new@ajaia.test')
    await user.type(screen.getByLabelText('Password'), 'secret123')
    await user.click(screen.getByRole('button', { name: 'Create Account' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      /Check your email to confirm your address/i,
    )

    // External auth state change signs user in and then out cleanly
    act(() => {
      emitAuthChange('SIGNED_IN', restoredSession)
    })
    await waitFor(() => {
      expect(screen.getAllByText('Supabase Cloud Roadmap').length).toBeGreaterThan(0)
    })

    act(() => {
      emitAuthChange('SIGNED_OUT', null)
    })
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sign In' })).toBeInTheDocument()
    })
  })

  it('redirects back to AuthScreen with message when session expires during API access', async () => {
    const realUuid = '77777777-8888-4999-aaaa-bbbbbbbbbbbb'
    const session = makeSession(realUuid, 'expired@ajaia.test', 'Expired User')
    const { auth } = createMockSupabaseAuth(session)
    const adapter = createMockSupabaseWorkspaceAdapter(realUuid, 'expired@ajaia.test')

    vi.mocked(adapter.listDocuments).mockRejectedValueOnce(
      new AuthorizationError(
        'Your Supabase session has expired or is missing. Please sign in again.',
      ),
    )

    render(<App adapter={adapter} supabaseAuth={auth} />)

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/session has expired/i)
    })
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeInTheDocument()
  })

  it('validates full name, email, password, and supports resending confirmation email', async () => {
    const { auth } = createMockSupabaseAuth(null)
    const adapter = createMockSupabaseWorkspaceAdapter('real-uid', 'user@ajaia.test')
    const user = userEvent.setup()

    vi.mocked(auth.signInWithPassword).mockResolvedValueOnce({
      data: { session: null },
      error: { message: 'Email not confirmed' },
    })

    render(<App adapter={adapter} supabaseAuth={auth} />)

    // Invalid email blocked client-side
    const emailInput = await screen.findByLabelText('Email Address')
    await user.type(emailInput, 'not-an-email')
    await user.type(screen.getByLabelText('Password'), 'secret123')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Please enter a valid email address.',
    )
    expect(auth.signInWithPassword).not.toHaveBeenCalled()

    // Full name required on sign-up
    await user.click(screen.getByRole('tab', { name: 'Create Account' }))
    await user.clear(screen.getByLabelText('Email Address'))
    await user.type(screen.getByLabelText('Email Address'), 'valid@ajaia.test')
    await user.click(screen.getByRole('button', { name: 'Create Account' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Full name is required to create an account.',
    )
    expect(auth.signUp).not.toHaveBeenCalled()

    // Unconfirmed email triggers resend confirmation action
    await user.click(screen.getByRole('tab', { name: 'Sign In' }))
    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Email not confirmed')
    const resendButton = await screen.findByRole('button', {
      name: /Resend confirmation email to valid@ajaia.test/i,
    })
    await user.click(resendButton)

    expect(auth.resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'valid@ajaia.test',
    })
    expect(await screen.findByRole('status')).toHaveTextContent(
      /Confirmation email resent to valid@ajaia.test/i,
    )
  })

  it('surfaces an actionable message when Supabase returns email rate limit exceeded', async () => {
    const { auth } = createMockSupabaseAuth(null)
    const adapter = createMockSupabaseWorkspaceAdapter('real-uid', 'user@ajaia.test')
    const user = userEvent.setup()

    vi.mocked(auth.signUp).mockResolvedValueOnce({
      data: { session: null, user: null },
      error: { message: 'email rate limit exceeded' },
    })

    render(<App adapter={adapter} supabaseAuth={auth} />)

    await screen.findByLabelText('Email Address')
    await user.click(screen.getByRole('tab', { name: 'Create Account' }))
    await user.type(screen.getByLabelText('Full Name'), 'Javeed Shaikh')
    await user.type(screen.getByLabelText('Email Address'), 'javeed@ajaia.test')
    await user.type(screen.getByLabelText('Password'), 'secret123')
    await user.click(screen.getByRole('button', { name: 'Create Account' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /built-in email send rate limit was reached/i,
    )
  })
})
