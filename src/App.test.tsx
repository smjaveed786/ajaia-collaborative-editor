import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { DEMO_PROFILES } from './data/seed'
import { LocalDemoStorageAdapter } from './services/localStorageAdapter'

function createIsolatedAdapter() {
  const store = new Map<string, string>()
  const memoryStorage: Storage = {
    get length() {
      return store.size
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (idx: number) => Array.from(store.keys())[idx] ?? null,
    removeItem: (key: string) => {
      store.delete(key)
    },
    setItem: (key: string, val: string) => {
      store.set(key, val)
    },
  }
  return new LocalDemoStorageAdapter(memoryStorage)
}

describe('Ajaia Workspace App Integration', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('renders dashboard sections, demo mode indicator, and supports searching & switching users', async () => {
    const adapter = createIsolatedAdapter()
    const user = userEvent.setup()

    render(<App adapter={adapter} />)

    await waitFor(() => {
      expect(screen.getAllByText('Ajaia Q4 Product Roadmap').length).toBeGreaterThan(0)
    })

    expect(screen.getByText('Local Demo Mode')).toBeInTheDocument()
    expect(screen.getAllByText('Customer Onboarding Playbook').length).toBeGreaterThan(0)

    // Search by title
    const searchInput = screen.getByLabelText('Search documents by title')
    await user.type(searchInput, 'Roadmap')
    expect(screen.getAllByText('Ajaia Q4 Product Roadmap').length).toBeGreaterThan(0)
    expect(screen.queryByText('Customer Onboarding Playbook')).not.toBeInTheDocument()

    await user.clear(searchInput)

    // Switch demo user to Sarah Chen
    const switcher = screen.getByLabelText('Switch demo user')
    await user.selectOptions(switcher, DEMO_PROFILES[1].id)

    await waitFor(() => {
      expect(screen.getByText('My Documents (1)')).toBeInTheDocument()
    })
  })

  it('creates, edits title, saves on Back to Dashboard, and enforces Viewer read-only mode', async () => {
    const adapter = createIsolatedAdapter()
    const user = userEvent.setup()

    render(<App adapter={adapter} />)

    await waitFor(() => {
      expect(screen.getAllByText('Ajaia Q4 Product Roadmap').length).toBeGreaterThan(0)
    })

    // Create new document
    await user.click(screen.getByRole('button', { name: 'New Document' }))

    const titleInput = await screen.findByLabelText('Document title')
    await user.clear(titleInput)
    await user.type(titleInput, 'Sprint Planning Notes')

    // Navigating back flushes pending save immediately without losing the updated title
    await user.click(screen.getByRole('button', { name: /Back/i }))

    await waitFor(() => {
      expect(screen.getAllByText('Sprint Planning Notes').length).toBeGreaterThan(0)
    })

    // Open document where Javeed has Viewer access ("Security & Compliance Checklist")
    await user.click(screen.getAllByText('Security & Compliance Checklist')[0])

    await waitFor(() => {
      expect(screen.getByText('Viewer (Read-only)')).toBeInTheDocument()
    })
    expect(screen.getByLabelText('Document title')).toHaveAttribute('readonly')
    expect(screen.getByRole('button', { name: 'Bold' })).toBeDisabled()
  })

  it('supports sharing a document from ShareModal and deleting an owned document with confirmation', async () => {
    const adapter = createIsolatedAdapter()
    const user = userEvent.setup()

    render(<App adapter={adapter} />)

    await waitFor(() => {
      expect(screen.getAllByText('Engineering Architecture Notes').length).toBeGreaterThan(0)
    })

    // Share "Engineering Architecture Notes" with Sarah
    const shareButtons = screen.getAllByRole('button', {
      name: 'Share Engineering Architecture Notes',
    })
    await user.click(shareButtons[0])

    const emailInput = await screen.findByLabelText('Invite collaborator by email')
    await user.type(emailInput, 'sarah@example.com')
    await user.click(screen.getByRole('button', { name: 'Share' }))

    await waitFor(() => {
      expect(
        screen.getByText('Shared with sarah@example.com as editor.'),
      ).toBeInTheDocument()
    })
    await user.click(screen.getByRole('button', { name: 'Done' }))

    // Delete "Engineering Architecture Notes" with confirmation dialog
    const deleteButtons = screen.getAllByRole('button', {
      name: 'Delete Engineering Architecture Notes',
    })
    await user.click(deleteButtons[0])

    expect(screen.getByText('Delete document?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete document' }))

    await waitFor(() => {
      expect(screen.queryByText('Engineering Architecture Notes')).not.toBeInTheDocument()
    })
  })

  it('shows validation errors for unsupported file imports and imports valid .md files', async () => {
    const adapter = createIsolatedAdapter()
    render(<App adapter={adapter} />)

    await waitFor(() => {
      expect(screen.getAllByText('Ajaia Q4 Product Roadmap').length).toBeGreaterThan(0)
    })

    const fileInput = screen.getByLabelText('Import text or markdown file')

    // Invalid extension
    const badFile = new File(['binary'], 'contract.pdf', { type: 'application/pdf' })
    fireEvent.change(fileInput, { target: { files: [badFile] } })

    await waitFor(() => {
      expect(screen.getByText('Import validation error')).toBeInTheDocument()
      expect(screen.getByText(/Only \.txt and \.md files are supported/)).toBeInTheDocument()
    })

    // Valid Markdown file
    const mdFile = new File(['# Release Notes\n\n- Added TipTap editor'], 'release_notes.md', {
      type: 'text/markdown',
    })
    fireEvent.change(fileInput, { target: { files: [mdFile] } })

    await waitFor(() => {
      expect(screen.getByLabelText('Document title')).toHaveValue('release notes')
    })
  })
})
