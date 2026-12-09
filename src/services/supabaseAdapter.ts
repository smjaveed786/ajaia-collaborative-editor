import type { JSONContent } from '@tiptap/react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { EMPTY_DOCUMENT_CONTENT } from '../data/seed'
import type {
  CreateDocumentInput,
  DocumentListItem,
  DocumentShareWithUser,
  EffectiveAccessRole,
  ShareRole,
  UpdateDocumentPatch,
  UserProfile,
  WorkspaceAdapter,
} from '../types/document'
import { AuthorizationError, NotFoundError, ValidationError } from './errors'

interface DbProfileRow {
  id: string
  email: string
  full_name: string
  avatar_color: string
}

interface DbShareRow {
  id: string
  document_id: string
  user_id: string
  role: ShareRole
  created_at: string
  user?: DbProfileRow | DbProfileRow[] | null
}

interface DbDocumentRow {
  id: string
  title: string
  content: JSONContent
  owner_id: string
  created_at: string
  updated_at: string
  owner?: DbProfileRow | DbProfileRow[] | null
  document_shares?: DbShareRow[] | null
}

function mapProfile(row: DbProfileRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    avatarColor: row.avatar_color,
  }
}

function unwrapSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

export class SupabaseStorageAdapter implements WorkspaceAdapter {
  readonly mode = 'supabase' as const
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  private async ensureAuthenticatedActor(actorId: string): Promise<string> {
    const { data, error } = await this.client.auth.getUser()
    if (error || !data.user) {
      throw new AuthorizationError(
        'Your Supabase session has expired or is missing. Please sign in again.',
      )
    }
    if (data.user.id !== actorId) {
      throw new AuthorizationError('Active Supabase session does not match requested user.')
    }
    return data.user.id
  }

  private mapDocumentRow(row: DbDocumentRow, actorId: string): DocumentListItem {
    const ownerRow = unwrapSingle(row.owner)
    const owner: UserProfile = ownerRow
      ? mapProfile(ownerRow)
      : {
          id: row.owner_id,
          email: 'unknown@example.com',
          fullName: 'Unknown User',
          avatarColor: '#64748b',
        }

    const shares: DocumentShareWithUser[] = (row.document_shares ?? [])
      .map((share): DocumentShareWithUser | null => {
        const userRow = unwrapSingle(share.user)
        if (!userRow) return null
        return {
          id: share.id,
          documentId: share.document_id,
          userId: share.user_id,
          role: share.role,
          createdAt: share.created_at,
          user: mapProfile(userRow),
        }
      })
      .filter((s): s is DocumentShareWithUser => s !== null)

    let accessRole: EffectiveAccessRole
    if (row.owner_id === actorId) {
      accessRole = 'owner'
    } else {
      const actorShare = shares.find((s) => s.userId === actorId)
      if (!actorShare) {
        throw new AuthorizationError('You do not have permission to access this document.')
      }
      accessRole = actorShare.role
    }

    return {
      id: row.id,
      title: row.title,
      content: row.content ?? EMPTY_DOCUMENT_CONTENT,
      ownerId: row.owner_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      owner,
      accessRole,
      shares,
    }
  }

  private async tryEnsureProfile(): Promise<UserProfile | null> {
    if (typeof this.client.rpc !== 'function') {
      return null
    }
    const { data, error } = await this.client.rpc('ensure_current_user_profile')
    if (error) {
      if (error.code === '42501') {
        throw new AuthorizationError(
          'Your Supabase session has expired or is missing. Please sign in again.',
        )
      }
      // PGRST202 indicates the optional self-healing RPC is not yet installed in SQL
      if (error.code === 'PGRST202') {
        return null
      }
      throw new Error(error.message)
    }
    const row = unwrapSingle(data as DbProfileRow | DbProfileRow[] | null)
    return row ? mapProfile(row) : null
  }

  async listProfiles(actorId: string): Promise<UserProfile[]> {
    const uid = await this.ensureAuthenticatedActor(actorId)
    const { data, error } = await this.client
      .from('profiles')
      .select('id, email, full_name, avatar_color')
      .order('full_name', { ascending: true })

    if (error) {
      if (error.code === '42501') {
        throw new AuthorizationError('You do not have permission to view profiles.')
      }
      throw new Error(error.message)
    }

    const profiles = (data as DbProfileRow[]).map(mapProfile)
    if (!profiles.some((p) => p.id === uid)) {
      const ensured = await this.tryEnsureProfile()
      if (ensured) {
        profiles.unshift(ensured)
      }
    }
    return profiles
  }

  async listDocuments(actorId: string): Promise<DocumentListItem[]> {
    const uid = await this.ensureAuthenticatedActor(actorId)
    const { data, error } = await this.client
      .from('documents')
      .select(
        `
        id,
        title,
        content,
        owner_id,
        created_at,
        updated_at,
        owner:profiles!documents_owner_id_fkey (id, email, full_name, avatar_color),
        document_shares (
          id,
          document_id,
          user_id,
          role,
          created_at,
          user:profiles!document_shares_user_id_fkey (id, email, full_name, avatar_color)
        )
      `,
      )
      .order('updated_at', { ascending: false })

    if (error) {
      if (error.code === '42501') {
        throw new AuthorizationError('You do not have permission to list documents.')
      }
      throw new Error(error.message)
    }

    return (data as DbDocumentRow[]).map((row) => this.mapDocumentRow(row, uid))
  }

  async getDocument(documentId: string, actorId: string): Promise<DocumentListItem> {
    const uid = await this.ensureAuthenticatedActor(actorId)
    const { data, error } = await this.client
      .from('documents')
      .select(
        `
        id,
        title,
        content,
        owner_id,
        created_at,
        updated_at,
        owner:profiles!documents_owner_id_fkey (id, email, full_name, avatar_color),
        document_shares (
          id,
          document_id,
          user_id,
          role,
          created_at,
          user:profiles!document_shares_user_id_fkey (id, email, full_name, avatar_color)
        )
      `,
      )
      .eq('id', documentId)
      .maybeSingle()

    if (error) {
      if (error.code === '42501') {
        throw new AuthorizationError('You do not have permission to view this document.')
      }
      throw new Error(error.message)
    }
    if (!data) {
      throw new NotFoundError('Document not found or access denied.')
    }
    return this.mapDocumentRow(data as DbDocumentRow, uid)
  }

  async createDocument(
    actorId: string,
    input?: CreateDocumentInput,
  ): Promise<DocumentListItem> {
    const uid = await this.ensureAuthenticatedActor(actorId)
    const trimmedTitle = input?.title?.trim() || 'Untitled Document'
    const payload = {
      title: trimmedTitle,
      content: input?.content ?? EMPTY_DOCUMENT_CONTENT,
      owner_id: uid,
    }

    let { data, error } = await this.client
      .from('documents')
      .insert(payload)
      .select('id')
      .single()

    // Retry once after ensuring the authenticated user's profile exists if FK fails
    if (error?.code === '23503') {
      const ensured = await this.tryEnsureProfile()
      if (ensured) {
        const retry = await this.client
          .from('documents')
          .insert(payload)
          .select('id')
          .single()
        data = retry.data
        error = retry.error
      }
    }

    if (error || !data) {
      if (error?.code === '42501') {
        throw new AuthorizationError('You do not have permission to create documents.')
      }
      if (error?.code === '23503') {
        throw new Error(
          'Your user profile has not been provisioned yet. Run supabase/schema.sql in the Supabase SQL Editor and retry.',
        )
      }
      throw new Error(error?.message ?? 'Failed to create document.')
    }
    return this.getDocument((data as { id: string }).id, uid)
  }

  async updateDocument(
    documentId: string,
    actorId: string,
    patch: UpdateDocumentPatch,
  ): Promise<DocumentListItem> {
    if (patch.title === undefined && patch.content === undefined) {
      throw new ValidationError('At least one field (title or content) must be provided.')
    }

    const uid = await this.ensureAuthenticatedActor(actorId)
    const current = await this.getDocument(documentId, uid)
    if (current.accessRole === 'viewer') {
      throw new AuthorizationError('Viewers have read-only access and cannot edit this document.')
    }

    const payload: Record<string, unknown> = {}
    if (patch.title !== undefined) {
      payload.title = patch.title.trim() || 'Untitled Document'
    }
    if (patch.content !== undefined) {
      payload.content = patch.content
    }

    const { data, error } = await this.client
      .from('documents')
      .update(payload)
      .eq('id', documentId)
      .select('id')
      .maybeSingle()

    if (error) {
      if (error.code === '42501') {
        throw new AuthorizationError('You do not have permission to edit this document.')
      }
      throw new Error(error.message)
    }
    if (!data) {
      throw new AuthorizationError('You do not have permission to edit this document.')
    }

    return this.getDocument(documentId, uid)
  }

  async deleteDocument(documentId: string, actorId: string): Promise<void> {
    const uid = await this.ensureAuthenticatedActor(actorId)
    const current = await this.getDocument(documentId, uid)
    if (current.ownerId !== uid) {
      throw new AuthorizationError('Only the document owner can delete this document.')
    }

    const { data, error } = await this.client
      .from('documents')
      .delete()
      .eq('id', documentId)
      .select('id')
      .maybeSingle()

    if (error) {
      if (error.code === '42501') {
        throw new AuthorizationError('Only the document owner can delete this document.')
      }
      throw new Error(error.message)
    }
    if (!data) {
      throw new AuthorizationError('Only the document owner can delete this document.')
    }
  }

  async shareDocument(
    documentId: string,
    actorId: string,
    targetEmail: string,
    role: ShareRole,
  ): Promise<DocumentShareWithUser[]> {
    const uid = await this.ensureAuthenticatedActor(actorId)
    const current = await this.getDocument(documentId, uid)
    if (current.ownerId !== uid) {
      throw new AuthorizationError('Only the document owner can manage sharing permissions.')
    }

    const normalizedEmail = targetEmail.trim().toLowerCase()
    if (!normalizedEmail) {
      throw new ValidationError('Please enter a collaborator email address.')
    }
    if (role !== 'viewer' && role !== 'editor') {
      throw new ValidationError('Share role must be viewer or editor.')
    }

    const { error: shareError } = await this.client.rpc('share_document_by_email', {
      target_document_id: documentId,
      target_email: normalizedEmail,
      share_role: role,
    })

    if (shareError) {
      if (shareError.code === '42501') {
        throw new AuthorizationError(
          shareError.message || 'Only the document owner can manage sharing permissions.',
        )
      }
      if (shareError.code === '22023' || shareError.code === 'P0002') {
        throw new ValidationError(shareError.message)
      }
      throw new Error(shareError.message)
    }

    const updated = await this.getDocument(documentId, uid)
    return updated.shares
  }

  async revokeShare(
    documentId: string,
    actorId: string,
    targetUserId: string,
  ): Promise<DocumentShareWithUser[]> {
    const uid = await this.ensureAuthenticatedActor(actorId)
    const current = await this.getDocument(documentId, uid)
    if (current.ownerId !== uid) {
      throw new AuthorizationError('Only the document owner can revoke sharing access.')
    }

    const { error } = await this.client
      .from('document_shares')
      .delete()
      .eq('document_id', documentId)
      .eq('user_id', targetUserId)

    if (error) {
      if (error.code === '42501') {
        throw new AuthorizationError('Only the document owner can revoke sharing access.')
      }
      throw new Error(error.message)
    }

    const updated = await this.getDocument(documentId, uid)
    return updated.shares
  }
}
