import type { JSONContent } from '@tiptap/react'

export type ShareRole = 'viewer' | 'editor'

export type EffectiveAccessRole = 'owner' | 'editor' | 'viewer'

export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error'

export type StorageMode = 'supabase' | 'local-demo'

export type DashboardSection = 'all' | 'my-documents' | 'shared-with-me' | 'recent'

export interface UserProfile {
  id: string
  email: string
  fullName: string
  avatarColor: string
}

export interface DocumentShare {
  id: string
  documentId: string
  userId: string
  role: ShareRole
  createdAt: string
}

export interface DocumentShareWithUser extends DocumentShare {
  user: UserProfile
}

export interface DocumentRecord {
  id: string
  title: string
  content: JSONContent
  ownerId: string
  createdAt: string
  updatedAt: string
}

export interface DocumentListItem extends DocumentRecord {
  owner: UserProfile
  accessRole: EffectiveAccessRole
  shares: DocumentShareWithUser[]
}

export interface CreateDocumentInput {
  title?: string
  content?: JSONContent
}

export interface UpdateDocumentPatch {
  title?: string
  content?: JSONContent
}

export interface WorkspaceAdapter {
  readonly mode: StorageMode
  listProfiles(actorId: string): Promise<UserProfile[]>
  listDocuments(actorId: string): Promise<DocumentListItem[]>
  getDocument(documentId: string, actorId: string): Promise<DocumentListItem>
  createDocument(actorId: string, input?: CreateDocumentInput): Promise<DocumentListItem>
  updateDocument(
    documentId: string,
    actorId: string,
    patch: UpdateDocumentPatch,
  ): Promise<DocumentListItem>
  deleteDocument(documentId: string, actorId: string): Promise<void>
  shareDocument(
    documentId: string,
    actorId: string,
    targetEmail: string,
    role: ShareRole,
  ): Promise<DocumentShareWithUser[]>
  revokeShare(
    documentId: string,
    actorId: string,
    targetUserId: string,
  ): Promise<DocumentShareWithUser[]>
}
