import type { JSONContent } from '@tiptap/react'
import type { DocumentRecord, DocumentShare, UserProfile } from '../types/document'

export const EMPTY_DOCUMENT_CONTENT: JSONContent = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
}

export const DEMO_PROFILES: UserProfile[] = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'javeed@example.com',
    fullName: 'Javeed Shaikh',
    avatarColor: '#4f46e5',
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    email: 'sarah@example.com',
    fullName: 'Sarah Chen',
    avatarColor: '#0d9488',
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    email: 'alex@example.com',
    fullName: 'Alex Rivera',
    avatarColor: '#d97706',
  },
]

export const DEFAULT_DEMO_USER_ID = DEMO_PROFILES[0].id

export const SEED_DOCUMENTS: DocumentRecord[] = [
  {
    id: 'doc-ajaia-roadmap',
    title: 'Ajaia Q4 Product Roadmap',
    ownerId: '00000000-0000-4000-8000-000000000001',
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-09T11:30:00.000Z',
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Q4 Core Workspace Priorities' }],
        },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Focus on ' },
            { type: 'text', marks: [{ type: 'bold' }], text: 'reliable rich-text persistence' },
            { type: 'text', text: ', granular sharing permissions, and clean import workflows.' },
          ],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Milestones' }],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Debounced TipTap JSONB autosave with status tracking' }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Viewer vs. Editor role enforcement in Supabase RLS' }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Markdown and plain-text document import' }],
                },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: 'doc-architecture-notes',
    title: 'Engineering Architecture Notes',
    ownerId: '00000000-0000-4000-8000-000000000001',
    createdAt: '2026-12-04T14:20:00.000Z',
    updatedAt: '2026-12-08T16:45:00.000Z',
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Adapter Pattern & Data Integrity' }],
        },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'All UI components interact strictly with a typed WorkspaceAdapter interface so authorization checks run consistently in both Supabase and Local Demo modes.',
            },
          ],
        },
      ],
    },
  },
  {
    id: 'doc-onboarding-playbook',
    title: 'Customer Onboarding Playbook',
    ownerId: '00000000-0000-4000-8000-000000000002',
    createdAt: '2026-12-03T10:15:00.000Z',
    updatedAt: '2026-12-09T09:10:00.000Z',
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Enterprise Onboarding Checklist' }],
        },
        {
          type: 'orderedList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Provision workspace and assign initial document owners' }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Import existing Markdown knowledge base files' }],
                },
              ],
            },
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Review viewer/editor sharing guidelines with team leads' }],
                },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: 'doc-security-checklist',
    title: 'Security & Compliance Checklist',
    ownerId: '00000000-0000-4000-8000-000000000003',
    createdAt: '2026-12-02T08:00:00.000Z',
    updatedAt: '2026-12-07T18:00:00.000Z',
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Access Control Verification' }],
        },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Viewers have read-only access to this checklist. Only the document owner may modify sharing permissions or delete the record.',
            },
          ],
        },
      ],
    },
  },
]

export const SEED_SHARES: DocumentShare[] = [
  {
    id: 'share-1',
    documentId: 'doc-ajaia-roadmap',
    userId: '00000000-0000-4000-8000-000000000002',
    role: 'editor',
    createdAt: '2026-12-01T09:05:00.000Z',
  },
  {
    id: 'share-2',
    documentId: 'doc-ajaia-roadmap',
    userId: '00000000-0000-4000-8000-000000000003',
    role: 'viewer',
    createdAt: '2026-12-01T09:06:00.000Z',
  },
  {
    id: 'share-3',
    documentId: 'doc-onboarding-playbook',
    userId: '00000000-0000-4000-8000-000000000001',
    role: 'editor',
    createdAt: '2026-12-03T10:20:00.000Z',
  },
  {
    id: 'share-4',
    documentId: 'doc-security-checklist',
    userId: '00000000-0000-4000-8000-000000000001',
    role: 'viewer',
    createdAt: '2026-12-02T08:10:00.000Z',
  },
]
