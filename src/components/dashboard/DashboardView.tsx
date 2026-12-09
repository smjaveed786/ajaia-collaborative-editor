import { FilePlus2, Loader2, Search, Upload, X } from 'lucide-react'
import type { DashboardSection, DocumentListItem } from '../../types/document'
import { DocumentCard } from './DocumentCard'

interface DashboardViewProps {
  section: DashboardSection
  documents: DocumentListItem[]
  searchQuery: string
  onSearchChange: (value: string) => void
  loading: boolean
  error: string | null
  importError: string | null
  onDismissImportError: () => void
  onOpenDocument: (documentId: string) => void
  onCreateDocument: () => void
  onTriggerImport: () => void
  onRenameDocument: (documentId: string, nextTitle: string) => Promise<void>
  onShareDocument: (document: DocumentListItem) => void
  onRequestDeleteDocument: (document: DocumentListItem) => void
}

export function DashboardView({
  section,
  documents,
  searchQuery,
  onSearchChange,
  loading,
  error,
  importError,
  onDismissImportError,
  onOpenDocument,
  onCreateDocument,
  onTriggerImport,
  onRenameDocument,
  onShareDocument,
  onRequestDeleteDocument,
}: DashboardViewProps) {
  const normalizedQuery = searchQuery.trim().toLowerCase()
  const filtered = normalizedQuery
    ? documents.filter((doc) => doc.title.toLowerCase().includes(normalizedQuery))
    : documents

  const sorted = [...filtered].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  )

  const recentDocs = sorted.slice(0, 3)
  const ownedDocs = sorted.filter((doc) => doc.accessRole === 'owner')
  const sharedDocs = sorted.filter((doc) => doc.accessRole !== 'owner')

  const renderGrid = (items: DocumentListItem[], emptyMessage: string) => {
    if (items.length === 0) {
      return (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white/70 px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-700">{emptyMessage}</p>
          <p className="mt-1 text-xs text-slate-500">
            Create a new document or import a .txt / .md file to get started.
          </p>
        </div>
      )
    }

    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((doc) => (
          <DocumentCard
            key={doc.id}
            document={doc}
            onOpen={onOpenDocument}
            onRename={onRenameDocument}
            onShare={onShareDocument}
            onRequestDelete={onRequestDeleteDocument}
          />
        ))}
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50">
      <div className="mx-auto max-w-6xl px-6 py-6 space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              {section === 'all' && 'Workspace Overview'}
              {section === 'recent' && 'Recent Documents'}
              {section === 'my-documents' && 'My Documents'}
              {section === 'shared-with-me' && 'Shared with Me'}
            </h1>
            <p className="text-sm text-slate-500">
              Sorted by last modified &middot; {sorted.length}{' '}
              {sorted.length === 1 ? 'document' : 'documents'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:w-64 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search by title..."
                aria-label="Search documents by title"
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onTriggerImport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-4 w-4 text-slate-500" />
              Import
            </button>

            <button
              type="button"
              onClick={onCreateDocument}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <FilePlus2 className="h-4 w-4" />
              New
            </button>
          </div>
        </header>

        {importError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <div>
              <p className="font-semibold">Import validation error</p>
              <p className="mt-0.5 text-xs text-rose-700">{importError}</p>
            </div>
            <button
              type="button"
              onClick={onDismissImportError}
              className="rounded p-1 text-rose-500 hover:bg-rose-100"
              aria-label="Dismiss import error"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
            Loading workspace documents...
          </div>
        ) : (
          <div className="space-y-8">
            {section === 'all' && (
              <>
                {recentDocs.length > 0 && !normalizedQuery && (
                  <section aria-labelledby="recent-heading" className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2
                        id="recent-heading"
                        className="text-xs font-semibold uppercase tracking-wider text-slate-500"
                      >
                        Recent Documents
                      </h2>
                    </div>
                    {renderGrid(recentDocs, 'No recent documents yet.')}
                  </section>
                )}

                <section aria-labelledby="my-docs-heading" className="space-y-3">
                  <h2
                    id="my-docs-heading"
                    className="text-xs font-semibold uppercase tracking-wider text-slate-500"
                  >
                    My Documents ({ownedDocs.length})
                  </h2>
                  {renderGrid(
                    ownedDocs,
                    normalizedQuery
                      ? `No owned documents matching "${searchQuery}".`
                      : 'You have not created any documents yet.',
                  )}
                </section>

                <section aria-labelledby="shared-docs-heading" className="space-y-3">
                  <h2
                    id="shared-docs-heading"
                    className="text-xs font-semibold uppercase tracking-wider text-slate-500"
                  >
                    Shared with Me ({sharedDocs.length})
                  </h2>
                  {renderGrid(
                    sharedDocs,
                    normalizedQuery
                      ? `No shared documents matching "${searchQuery}".`
                      : 'No documents have been shared with this account yet.',
                  )}
                </section>
              </>
            )}

            {section === 'recent' && (
              <section aria-labelledby="recent-only-heading" className="space-y-3">
                <h2
                  id="recent-only-heading"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-500"
                >
                  Recently Modified
                </h2>
                {renderGrid(
                  sorted.slice(0, 6),
                  normalizedQuery
                    ? `No recent documents matching "${searchQuery}".`
                    : 'No recent documents available.',
                )}
              </section>
            )}

            {section === 'my-documents' && (
              <section aria-labelledby="my-only-heading" className="space-y-3">
                <h2
                  id="my-only-heading"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-500"
                >
                  Owned by You
                </h2>
                {renderGrid(
                  ownedDocs,
                  normalizedQuery
                    ? `No owned documents matching "${searchQuery}".`
                    : 'You do not own any documents yet.',
                )}
              </section>
            )}

            {section === 'shared-with-me' && (
              <section aria-labelledby="shared-only-heading" className="space-y-3">
                <h2
                  id="shared-only-heading"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-500"
                >
                  Collaborator Access
                </h2>
                {renderGrid(
                  sharedDocs,
                  normalizedQuery
                    ? `No shared documents matching "${searchQuery}".`
                    : 'No documents are currently shared with you.',
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
