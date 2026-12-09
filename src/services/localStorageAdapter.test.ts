import { beforeEach, describe, expect, it } from 'vitest'
import { DEMO_PROFILES } from '../data/seed'
import { AuthorizationError, ValidationError } from './errors'
import { LocalDemoStorageAdapter } from './localStorageAdapter'

const javeed = DEMO_PROFILES[0] // javeed@example.com
const sarah = DEMO_PROFILES[1] // sarah@example.com
const alex = DEMO_PROFILES[2] // alex@example.com

class MemoryStorage implements Storage {
  private map = new Map<string, string>()

  get length(): number {
    return this.map.size
  }

  clear(): void {
    this.map.clear()
  }

  getItem(key: string): string | null {
    return this.map.get(key) ?? null
  }

  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null
  }

  removeItem(key: string): void {
    this.map.delete(key)
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value)
  }
}

describe('LocalDemoStorageAdapter', () => {
  let backingStorage: MemoryStorage
  let adapter: LocalDemoStorageAdapter

  beforeEach(() => {
    backingStorage = new MemoryStorage()
    adapter = new LocalDemoStorageAdapter(backingStorage)
  })

  it('creates a document and persists TipTap JSON content across adapter reloads', async () => {
    const richContent = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Quarterly Review' }],
        },
        {
          type: 'paragraph',
          content: [
            { type: 'text', marks: [{ type: 'bold' }], text: 'Status:' },
            { type: 'text', text: ' On track' },
          ],
        },
      ],
    }

    const created = await adapter.createDocument(javeed.id, {
      title: 'Q4 Review',
      content: richContent,
    })

    expect(created.title).toBe('Q4 Review')
    expect(created.ownerId).toBe(javeed.id)
    expect(created.accessRole).toBe('owner')

    // Simulate page refresh by constructing a fresh adapter instance over the same storage
    const reloadedAdapter = new LocalDemoStorageAdapter(backingStorage)
    const reopened = await reloadedAdapter.getDocument(created.id, javeed.id)

    expect(reopened.title).toBe('Q4 Review')
    expect(reopened.content).toEqual(richContent)
  })

  it('allows shared editors to edit content but blocks them from deleting or managing shares', async () => {
    const doc = await adapter.createDocument(javeed.id, { title: 'Team Spec' })
    await adapter.shareDocument(doc.id, javeed.id, sarah.email, 'editor')

    const sarahDoc = await adapter.getDocument(doc.id, sarah.id)
    expect(sarahDoc.accessRole).toBe('editor')

    const updated = await adapter.updateDocument(doc.id, sarah.id, {
      title: 'Team Spec v2',
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Edited by Sarah' }] }],
      },
    })
    expect(updated.title).toBe('Team Spec v2')

    await expect(
      adapter.shareDocument(doc.id, sarah.id, alex.email, 'viewer'),
    ).rejects.toBeInstanceOf(AuthorizationError)

    await expect(
      adapter.revokeShare(doc.id, sarah.id, sarah.id),
    ).rejects.toBeInstanceOf(AuthorizationError)

    await expect(adapter.deleteDocument(doc.id, sarah.id)).rejects.toBeInstanceOf(
      AuthorizationError,
    )
  })

  it('restricts shared viewers to read-only access and rejects edits or deletion', async () => {
    const doc = await adapter.createDocument(javeed.id, { title: 'Board Deck' })
    await adapter.shareDocument(doc.id, javeed.id, alex.email, 'viewer')

    const alexView = await adapter.getDocument(doc.id, alex.id)
    expect(alexView.accessRole).toBe('viewer')

    await expect(
      adapter.updateDocument(doc.id, alex.id, { title: 'Tampered Title' }),
    ).rejects.toBeInstanceOf(AuthorizationError)

    await expect(adapter.deleteDocument(doc.id, alex.id)).rejects.toBeInstanceOf(
      AuthorizationError,
    )
  })

  it('blocks unauthorized users from reading, editing, sharing, or deleting private documents', async () => {
    const privateDoc = await adapter.createDocument(javeed.id, {
      title: 'Private Compensation Plan',
    })

    const sarahDocs = await adapter.listDocuments(sarah.id)
    expect(sarahDocs.some((d) => d.id === privateDoc.id)).toBe(false)

    await expect(adapter.getDocument(privateDoc.id, sarah.id)).rejects.toBeInstanceOf(
      AuthorizationError,
    )
    await expect(
      adapter.updateDocument(privateDoc.id, sarah.id, { title: 'Hacked' }),
    ).rejects.toBeInstanceOf(AuthorizationError)
    await expect(
      adapter.shareDocument(privateDoc.id, sarah.id, alex.email, 'editor'),
    ).rejects.toBeInstanceOf(AuthorizationError)
    await expect(
      adapter.deleteDocument(privateDoc.id, sarah.id),
    ).rejects.toBeInstanceOf(AuthorizationError)
  })

  it('allows only the document owner to delete and revoke shares', async () => {
    const doc = await adapter.createDocument(javeed.id, { title: 'Disposable Draft' })
    await adapter.shareDocument(doc.id, javeed.id, sarah.email, 'editor')

    const afterRevoke = await adapter.revokeShare(doc.id, javeed.id, sarah.id)
    expect(afterRevoke).toHaveLength(0)

    await expect(adapter.getDocument(doc.id, sarah.id)).rejects.toBeInstanceOf(
      AuthorizationError,
    )

    await adapter.deleteDocument(doc.id, javeed.id)
    const ownerDocs = await adapter.listDocuments(javeed.id)
    expect(ownerDocs.some((d) => d.id === doc.id)).toBe(false)
  })

  it('validates share recipient emails and rejects unknown or self-share targets', async () => {
    const doc = await adapter.createDocument(javeed.id, { title: 'Share Check' })

    await expect(
      adapter.shareDocument(doc.id, javeed.id, 'nobody@example.com', 'viewer'),
    ).rejects.toBeInstanceOf(ValidationError)

    await expect(
      adapter.shareDocument(doc.id, javeed.id, javeed.email, 'editor'),
    ).rejects.toBeInstanceOf(ValidationError)
  })
})
