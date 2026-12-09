import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import type { ShareRole } from '../types/document'
import { AuthorizationError, ValidationError } from './errors'
import { SupabaseStorageAdapter } from './supabaseAdapter'

function createMockSupabaseClient(options?: {
  authUser?: { id: string; email?: string } | null
  authError?: { message: string } | null
}) {
  const authUser =
    options?.authUser === undefined
      ? { id: 'real-uid-1', email: 'real@example.com' }
      : options.authUser
  const authError = options?.authError ?? null

  const docRow = {
    id: 'doc-uuid-1',
    title: 'Cloud Spec',
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
    owner_id: 'real-uid-1',
    created_at: '2026-12-09T10:00:00.000Z',
    updated_at: '2026-12-09T10:00:00.000Z',
    owner: {
      id: 'real-uid-1',
      email: 'real@example.com',
      full_name: 'Real User',
      avatar_color: '#4f46e5',
    },
    document_shares: [],
  }

  let currentDocRow = { ...docRow }
  let rpcShareResult: {
    data: null
    error: { code?: string; message: string } | null
  } = {
    data: null,
    error: null,
  }
  let updateResult: {
    data: { id: string } | null
    error: { code?: string; message: string } | null
  } = {
    data: { id: 'doc-uuid-1' },
    error: null,
  }

  const profilesFromCalls: string[] = []
  const directShareUpsertCalls: unknown[] = []
  const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = []

  const client = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: authUser },
        error: authError,
      }),
    },
    rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args })
      return rpcShareResult
    }),
    from: vi.fn((table: string) => {
      if (table === 'profiles') {
        profilesFromCalls.push(table)
        return {
          select: vi.fn().mockReturnThis(),
          order: vi.fn().mockResolvedValue({ data: [], error: null }),
        }
      }

      if (table === 'documents') {
        const builder = {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          order: vi.fn().mockImplementation(async () => ({
            data: [currentDocRow],
            error: null,
          })),
          maybeSingle: vi.fn().mockImplementation(async () => ({
            data: currentDocRow,
            error: null,
          })),
          update: vi.fn(() => ({
            eq: vi.fn(() => ({
              select: vi.fn(() => ({
                maybeSingle: vi.fn().mockImplementation(async () => updateResult),
              })),
            })),
          })),
          delete: vi.fn(() => ({
            eq: vi.fn(() => ({
              select: vi.fn(() => ({
                maybeSingle: vi
                  .fn()
                  .mockResolvedValue({ data: { id: 'doc-uuid-1' }, error: null }),
              })),
            })),
          })),
        }
        return builder
      }

      if (table === 'document_shares') {
        return {
          upsert: vi.fn(async (payload: unknown) => {
            directShareUpsertCalls.push(payload)
            return { error: null }
          }),
          delete: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn().mockResolvedValue({ error: null }),
            })),
          })),
        }
      }

      throw new Error(`Unexpected table ${table}`)
    }),
  }

  return {
    client: client as unknown as SupabaseClient,
    rpcCalls,
    profilesFromCalls,
    directShareUpsertCalls,
    setDocRow: (next: typeof docRow) => {
      currentDocRow = next
    },
    setRpcShareResult: (next: typeof rpcShareResult) => {
      rpcShareResult = next
    },
    setUpdateResult: (next: typeof updateResult) => {
      updateResult = next
    },
  }
}

describe('SupabaseStorageAdapter', () => {
  it('rejects expired or missing Supabase sessions and mismatched actor UUIDs', async () => {
    const expired = createMockSupabaseClient({
      authUser: null,
      authError: { message: 'JWT expired' },
    })
    const expiredAdapter = new SupabaseStorageAdapter(expired.client)

    await expect(expiredAdapter.listDocuments('real-uid-1')).rejects.toBeInstanceOf(
      AuthorizationError,
    )

    const mismatched = createMockSupabaseClient({
      authUser: { id: 'real-uid-1', email: 'real@example.com' },
    })
    const mismatchedAdapter = new SupabaseStorageAdapter(mismatched.client)

    await expect(
      mismatchedAdapter.listDocuments('00000000-0000-4000-8000-000000000001'),
    ).rejects.toBeInstanceOf(AuthorizationError)
  })

  it('rejects empty updateDocument patches with ValidationError', async () => {
    const mock = createMockSupabaseClient()
    const adapter = new SupabaseStorageAdapter(mock.client)

    await expect(
      adapter.updateDocument('doc-uuid-1', 'real-uid-1', {}),
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it('uses atomic share_document_by_email RPC without querying profiles or upserting document_shares directly', async () => {
    const mock = createMockSupabaseClient()
    const adapter = new SupabaseStorageAdapter(mock.client)

    await adapter.shareDocument(
      'doc-uuid-1',
      'real-uid-1',
      '  Collab_User@Example.COM ',
      'editor',
    )

    expect(mock.profilesFromCalls).toHaveLength(0)
    expect(mock.directShareUpsertCalls).toHaveLength(0)
    expect(mock.rpcCalls).toEqual([
      {
        fn: 'share_document_by_email',
        args: {
          target_document_id: 'doc-uuid-1',
          target_email: 'collab_user@example.com',
          share_role: 'editor',
        },
      },
    ])
  })

  it('maps RPC validation and authorization errors cleanly and rejects invalid roles', async () => {
    const mock = createMockSupabaseClient()
    const adapter = new SupabaseStorageAdapter(mock.client)

    await expect(
      adapter.shareDocument('doc-uuid-1', 'real-uid-1', 'other@example.com', 'admin' as ShareRole),
    ).rejects.toBeInstanceOf(ValidationError)
    expect(mock.rpcCalls).toHaveLength(0)

    // Unknown user (P0002)
    mock.setRpcShareResult({
      data: null,
      error: { code: 'P0002', message: 'No user found with email "nobody@example.com"' },
    })
    await expect(
      adapter.shareDocument('doc-uuid-1', 'real-uid-1', 'nobody@example.com', 'viewer'),
    ).rejects.toBeInstanceOf(ValidationError)

    // Self-sharing (22023)
    mock.setRpcShareResult({
      data: null,
      error: { code: '22023', message: 'You are already the owner of this document' },
    })
    await expect(
      adapter.shareDocument('doc-uuid-1', 'real-uid-1', 'real@example.com', 'editor'),
    ).rejects.toBeInstanceOf(ValidationError)

    // Unauthenticated / non-owner (42501)
    mock.setRpcShareResult({
      data: null,
      error: { code: '42501', message: 'Only the document owner can manage sharing permissions' },
    })
    await expect(
      adapter.shareDocument('doc-uuid-1', 'real-uid-1', 'other@example.com', 'viewer'),
    ).rejects.toBeInstanceOf(AuthorizationError)
  })

  it('enforces viewer and editor restrictions and blocks non-owners from calling share_document_by_email RPC', async () => {
    const mock = createMockSupabaseClient({
      authUser: { id: 'viewer-uid', email: 'viewer@example.com' },
    })
    mock.setDocRow({
      id: 'doc-uuid-1',
      title: 'Shared Doc',
      content: { type: 'doc', content: [{ type: 'paragraph' }] },
      owner_id: 'real-uid-1',
      created_at: '2026-12-09T10:00:00.000Z',
      updated_at: '2026-12-09T10:00:00.000Z',
      owner: {
        id: 'real-uid-1',
        email: 'owner@example.com',
        full_name: 'Owner',
        avatar_color: '#4f46e5',
      },
      document_shares: [
        {
          id: 'share-1',
          document_id: 'doc-uuid-1',
          user_id: 'viewer-uid',
          role: 'viewer',
          created_at: '2026-12-09T10:00:00.000Z',
          user: {
            id: 'viewer-uid',
            email: 'viewer@example.com',
            full_name: 'Viewer',
            avatar_color: '#0d9488',
          },
        },
      ] as never,
    })

    const viewerAdapter = new SupabaseStorageAdapter(mock.client)

    await expect(
      viewerAdapter.updateDocument('doc-uuid-1', 'viewer-uid', { title: 'Blocked' }),
    ).rejects.toBeInstanceOf(AuthorizationError)

    await expect(
      viewerAdapter.deleteDocument('doc-uuid-1', 'viewer-uid'),
    ).rejects.toBeInstanceOf(AuthorizationError)

    await expect(
      viewerAdapter.shareDocument('doc-uuid-1', 'viewer-uid', 'other@example.com', 'viewer'),
    ).rejects.toBeInstanceOf(AuthorizationError)
    expect(mock.rpcCalls).toHaveLength(0)

    // Simulate editor whose RLS update returns null (e.g. concurrent role downgrade)
    const editorMock = createMockSupabaseClient({
      authUser: { id: 'editor-uid', email: 'editor@example.com' },
    })
    editorMock.setDocRow({
      id: 'doc-uuid-1',
      title: 'Shared Doc',
      content: { type: 'doc', content: [{ type: 'paragraph' }] },
      owner_id: 'real-uid-1',
      created_at: '2026-12-09T10:00:00.000Z',
      updated_at: '2026-12-09T10:00:00.000Z',
      owner: {
        id: 'real-uid-1',
        email: 'owner@example.com',
        full_name: 'Owner',
        avatar_color: '#4f46e5',
      },
      document_shares: [
        {
          id: 'share-2',
          document_id: 'doc-uuid-1',
          user_id: 'editor-uid',
          role: 'editor',
          created_at: '2026-12-09T10:00:00.000Z',
          user: {
            id: 'editor-uid',
            email: 'editor@example.com',
            full_name: 'Editor',
            avatar_color: '#d97706',
          },
        },
      ] as never,
    })
    editorMock.setUpdateResult({ data: null, error: null })

    const editorAdapter = new SupabaseStorageAdapter(editorMock.client)
    await expect(
      editorAdapter.updateDocument('doc-uuid-1', 'editor-uid', { title: 'Denied by RLS' }),
    ).rejects.toBeInstanceOf(AuthorizationError)
    await expect(
      editorAdapter.shareDocument('doc-uuid-1', 'editor-uid', 'other@example.com', 'viewer'),
    ).rejects.toBeInstanceOf(AuthorizationError)
    expect(editorMock.rpcCalls).toHaveLength(0)
  })

  it('auto-provisions missing profile on listProfiles and retries createDocument on FK 23503', async () => {
    const rpcCalls: Array<{ fn: string; args?: Record<string, unknown> }> = []
    let insertAttempts = 0

    const client = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: 'real-uid-1', email: 'real@ajaia.test' } },
          error: null,
        }),
      },
      rpc: vi.fn(async (fn: string, args?: Record<string, unknown>) => {
        rpcCalls.push({ fn, args })
        if (fn === 'ensure_current_user_profile') {
          return {
            data: [
              {
                id: 'real-uid-1',
                email: 'real@ajaia.test',
                full_name: 'Real User',
                avatar_color: '#4f46e5',
              },
            ],
            error: null,
          }
        }
        return { data: null, error: null }
      }),
      from: vi.fn((table: string) => {
        if (table === 'profiles') {
          return {
            select: vi.fn().mockReturnThis(),
            order: vi.fn().mockResolvedValue({ data: [], error: null }),
          }
        }
        if (table === 'documents') {
          return {
            insert: vi.fn(() => ({
              select: vi.fn(() => ({
                single: vi.fn(async () => {
                  insertAttempts += 1
                  if (insertAttempts === 1) {
                    return {
                      data: null,
                      error: {
                        code: '23503',
                        message: 'violates foreign key constraint documents_owner_id_fkey',
                      },
                    }
                  }
                  return { data: { id: 'doc-uuid-created' }, error: null }
                }),
              })),
            })),
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: 'doc-uuid-created',
                title: 'Provisioned Doc',
                content: { type: 'doc', content: [{ type: 'paragraph' }] },
                owner_id: 'real-uid-1',
                created_at: '2026-12-09T10:00:00.000Z',
                updated_at: '2026-12-09T10:00:00.000Z',
                owner: {
                  id: 'real-uid-1',
                  email: 'real@ajaia.test',
                  full_name: 'Real User',
                  avatar_color: '#4f46e5',
                },
                document_shares: [],
              },
              error: null,
            }),
          }
        }
        throw new Error(`Unexpected table ${table}`)
      }),
    }

    const adapter = new SupabaseStorageAdapter(client as unknown as SupabaseClient)

    const profiles = await adapter.listProfiles('real-uid-1')
    expect(profiles).toHaveLength(1)
    expect(profiles[0].email).toBe('real@ajaia.test')

    const created = await adapter.createDocument('real-uid-1', { title: 'Provisioned Doc' })
    expect(created.id).toBe('doc-uuid-created')
    expect(insertAttempts).toBe(2)
    expect(rpcCalls.filter((c) => c.fn === 'ensure_current_user_profile')).toHaveLength(2)
  })
})
