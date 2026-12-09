import {
  DEMO_PROFILES,
  EMPTY_DOCUMENT_CONTENT,
  SEED_DOCUMENTS,
  SEED_SHARES,
} from '../data/seed'
import type {
  CreateDocumentInput,
  DocumentListItem,
  DocumentRecord,
  DocumentShare,
  DocumentShareWithUser,
  EffectiveAccessRole,
  ShareRole,
  UpdateDocumentPatch,
  UserProfile,
  WorkspaceAdapter,
} from '../types/document'
import { AuthorizationError, NotFoundError, ValidationError } from './errors'

export const LOCAL_STORAGE_KEY = 'ajaia_workspace_demo_v1'

interface PersistedDemoState {
  profiles: UserProfile[]
  documents: DocumentRecord[]
  shares: DocumentShare[]
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export class LocalDemoStorageAdapter implements WorkspaceAdapter {
  readonly mode = 'local-demo' as const
  private readonly storageKey: string
  private readonly storage: Storage | null

  constructor(storage?: Storage | null, storageKey: string = LOCAL_STORAGE_KEY) {
    this.storageKey = storageKey
    if (storage !== undefined) {
      this.storage = storage
    } else if (typeof window !== 'undefined' && window.localStorage) {
      this.storage = window.localStorage
    } else {
      this.storage = null
    }
  }

  private memoryFallback: PersistedDemoState | null = null

  private loadState(): PersistedDemoState {
    if (this.storage) {
      const raw = this.storage.getItem(this.storageKey)
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as Partial<PersistedDemoState>
          if (
            Array.isArray(parsed.profiles) &&
            Array.isArray(parsed.documents) &&
            Array.isArray(parsed.shares)
          ) {
            return {
              profiles: parsed.profiles,
              documents: parsed.documents,
              shares: parsed.shares,
            }
          }
        } catch {
          // Fall through to re-seed corrupted localStorage state
        }
      }
      const seeded: PersistedDemoState = {
        profiles: clone(DEMO_PROFILES),
        documents: clone(SEED_DOCUMENTS),
        shares: clone(SEED_SHARES),
      }
      this.saveState(seeded)
      return seeded
    }

    if (!this.memoryFallback) {
      this.memoryFallback = {
        profiles: clone(DEMO_PROFILES),
        documents: clone(SEED_DOCUMENTS),
        shares: clone(SEED_SHARES),
      }
    }
    return this.memoryFallback
  }

  private saveState(state: PersistedDemoState): void {
    if (this.storage) {
      this.storage.setItem(this.storageKey, JSON.stringify(state))
    } else {
      this.memoryFallback = clone(state)
    }
  }

  private requireActor(state: PersistedDemoState, actorId: string): UserProfile {
    const actor = state.profiles.find((p) => p.id === actorId)
    if (!actor) {
      throw new AuthorizationError('Unrecognized user session.')
    }
    return actor
  }

  private resolveAccessRole(
    state: PersistedDemoState,
    document: DocumentRecord,
    actorId: string,
  ): EffectiveAccessRole | null {
    if (document.ownerId === actorId) {
      return 'owner'
    }
    const share = state.shares.find(
      (s) => s.documentId === document.id && s.userId === actorId,
    )
    return share ? share.role : null
  }

  private hydrateDocument(
    state: PersistedDemoState,
    doc: DocumentRecord,
    accessRole: EffectiveAccessRole,
  ): DocumentListItem {
    const owner = state.profiles.find((p) => p.id === doc.ownerId) ?? {
      id: doc.ownerId,
      email: 'unknown@example.com',
      fullName: 'Unknown User',
      avatarColor: '#64748b',
    }
    const shares = this.buildShareList(state, doc.id)
    return {
      ...clone(doc),
      owner: clone(owner),
      accessRole,
      shares,
    }
  }

  private buildShareList(
    state: PersistedDemoState,
    documentId: string,
  ): DocumentShareWithUser[] {
    return state.shares
      .filter((s) => s.documentId === documentId)
      .map((s) => {
        const user = state.profiles.find((p) => p.id === s.userId)
        if (!user) return null
        return {
          ...clone(s),
          user: clone(user),
        }
      })
      .filter((item): item is DocumentShareWithUser => item !== null)
  }

  async listProfiles(actorId: string): Promise<UserProfile[]> {
    const state = this.loadState()
    this.requireActor(state, actorId)
    return clone(state.profiles)
  }

  async listDocuments(actorId: string): Promise<DocumentListItem[]> {
    const state = this.loadState()
    this.requireActor(state, actorId)

    const visible: DocumentListItem[] = []
    for (const doc of state.documents) {
      const role = this.resolveAccessRole(state, doc, actorId)
      if (role) {
        visible.push(this.hydrateDocument(state, doc, role))
      }
    }

    return visible.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )
  }

  async getDocument(documentId: string, actorId: string): Promise<DocumentListItem> {
    const state = this.loadState()
    this.requireActor(state, actorId)

    const doc = state.documents.find((d) => d.id === documentId)
    if (!doc) {
      throw new NotFoundError('Document not found.')
    }

    const role = this.resolveAccessRole(state, doc, actorId)
    if (!role) {
      throw new AuthorizationError('You do not have permission to view this document.')
    }

    return this.hydrateDocument(state, doc, role)
  }

  async createDocument(
    actorId: string,
    input?: CreateDocumentInput,
  ): Promise<DocumentListItem> {
    const state = this.loadState()
    this.requireActor(state, actorId)

    const now = new Date().toISOString()
    const trimmedTitle = input?.title?.trim()
    const newDoc: DocumentRecord = {
      id: createId('doc'),
      title: trimmedTitle && trimmedTitle.length > 0 ? trimmedTitle : 'Untitled Document',
      content: input?.content ? clone(input.content) : clone(EMPTY_DOCUMENT_CONTENT),
      ownerId: actorId,
      createdAt: now,
      updatedAt: now,
    }

    state.documents.unshift(newDoc)
    this.saveState(state)
    return this.hydrateDocument(state, newDoc, 'owner')
  }

  async updateDocument(
    documentId: string,
    actorId: string,
    patch: UpdateDocumentPatch,
  ): Promise<DocumentListItem> {
    if (patch.title === undefined && patch.content === undefined) {
      throw new ValidationError('At least one field (title or content) must be provided.')
    }

    const state = this.loadState()
    this.requireActor(state, actorId)

    const index = state.documents.findIndex((d) => d.id === documentId)
    if (index === -1) {
      throw new NotFoundError('Document not found.')
    }

    const existing = state.documents[index]
    const role = this.resolveAccessRole(state, existing, actorId)
    if (!role) {
      throw new AuthorizationError('You do not have permission to access this document.')
    }
    if (role === 'viewer') {
      throw new AuthorizationError('Viewers have read-only access and cannot edit this document.')
    }

    const nextTitle =
      patch.title !== undefined
        ? patch.title.trim() || 'Untitled Document'
        : existing.title

    const updated: DocumentRecord = {
      ...existing,
      title: nextTitle,
      content: patch.content !== undefined ? clone(patch.content) : existing.content,
      updatedAt: new Date().toISOString(),
    }

    state.documents[index] = updated
    this.saveState(state)
    return this.hydrateDocument(state, updated, role)
  }

  async deleteDocument(documentId: string, actorId: string): Promise<void> {
    const state = this.loadState()
    this.requireActor(state, actorId)

    const doc = state.documents.find((d) => d.id === documentId)
    if (!doc) {
      throw new NotFoundError('Document not found.')
    }

    if (doc.ownerId !== actorId) {
      throw new AuthorizationError('Only the document owner can delete this document.')
    }

    state.documents = state.documents.filter((d) => d.id !== documentId)
    state.shares = state.shares.filter((s) => s.documentId !== documentId)
    this.saveState(state)
  }

  async shareDocument(
    documentId: string,
    actorId: string,
    targetEmail: string,
    role: ShareRole,
  ): Promise<DocumentShareWithUser[]> {
    const state = this.loadState()
    this.requireActor(state, actorId)

    const doc = state.documents.find((d) => d.id === documentId)
    if (!doc) {
      throw new NotFoundError('Document not found.')
    }

    if (doc.ownerId !== actorId) {
      throw new AuthorizationError('Only the document owner can manage sharing permissions.')
    }

    const normalizedEmail = targetEmail.trim().toLowerCase()
    if (!normalizedEmail) {
      throw new ValidationError('Please enter a collaborator email address.')
    }

    const targetUser = state.profiles.find(
      (p) => p.email.toLowerCase() === normalizedEmail,
    )
    if (!targetUser) {
      throw new ValidationError(
        `No workspace user found for "${targetEmail}". Try sarah@example.com, alex@example.com, or javeed@example.com.`,
      )
    }

    if (targetUser.id === doc.ownerId) {
      throw new ValidationError('You are already the owner of this document.')
    }

    const existingIndex = state.shares.findIndex(
      (s) => s.documentId === documentId && s.userId === targetUser.id,
    )

    if (existingIndex !== -1) {
      state.shares[existingIndex] = {
        ...state.shares[existingIndex],
        role,
      }
    } else {
      state.shares.push({
        id: createId('share'),
        documentId,
        userId: targetUser.id,
        role,
        createdAt: new Date().toISOString(),
      })
    }

    this.saveState(state)
    return this.buildShareList(state, documentId)
  }

  async revokeShare(
    documentId: string,
    actorId: string,
    targetUserId: string,
  ): Promise<DocumentShareWithUser[]> {
    const state = this.loadState()
    this.requireActor(state, actorId)

    const doc = state.documents.find((d) => d.id === documentId)
    if (!doc) {
      throw new NotFoundError('Document not found.')
    }

    if (doc.ownerId !== actorId) {
      throw new AuthorizationError('Only the document owner can revoke sharing access.')
    }

    state.shares = state.shares.filter(
      (s) => !(s.documentId === documentId && s.userId === targetUserId),
    )
    this.saveState(state)
    return this.buildShareList(state, documentId)
  }

  resetDemoData(): void {
    const seeded: PersistedDemoState = {
      profiles: clone(DEMO_PROFILES),
      documents: clone(SEED_DOCUMENTS),
      shares: clone(SEED_SHARES),
    }
    this.saveState(seeded)
  }
}
