import { useState } from 'react'
import {
  Check,
  Eye,
  FileText,
  Lock,
  Pencil,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import type { DocumentListItem } from '../../types/document'
import {
  extractPlainTextPreview,
  formatRelativeDate,
  getInitials,
} from '../../utils/format'

interface DocumentCardProps {
  document: DocumentListItem
  onOpen: (documentId: string) => void
  onRename: (documentId: string, nextTitle: string) => Promise<void>
  onShare: (document: DocumentListItem) => void
  onRequestDelete: (document: DocumentListItem) => void
}

export function DocumentCard({
  document,
  onOpen,
  onRename,
  onShare,
  onRequestDelete,
}: DocumentCardProps) {
  const [isRenaming, setIsRenaming] = useState(false)
  const [draftTitle, setDraftTitle] = useState(document.title)
  const [renamingBusy, setRenamingBusy] = useState(false)

  const isOwner = document.accessRole === 'owner'
  const canEdit = document.accessRole === 'owner' || document.accessRole === 'editor'
  const preview = extractPlainTextPreview(document.content)

  const commitRename = async () => {
    const trimmed = draftTitle.trim()
    if (!trimmed || trimmed === document.title) {
      setDraftTitle(document.title)
      setIsRenaming(false)
      return
    }
    setRenamingBusy(true)
    try {
      await onRename(document.id, trimmed)
      setIsRenaming(false)
    } finally {
      setRenamingBusy(false)
    }
  }

  return (
    <article className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 hover:shadow-sm">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              <FileText className="h-4 w-4" />
            </div>

            {isRenaming ? (
              <div className="flex flex-1 items-center gap-1">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void commitRename()
                    if (e.key === 'Escape') {
                      setDraftTitle(document.title)
                      setIsRenaming(false)
                    }
                  }}
                  aria-label="Rename document title"
                  autoFocus
                  disabled={renamingBusy}
                  className="w-full rounded-md border border-indigo-400 px-2 py-1 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="button"
                  onClick={() => void commitRename()}
                  disabled={renamingBusy}
                  className="rounded p-1 text-emerald-600 hover:bg-emerald-50"
                  aria-label="Save document name"
                >
                  <Check className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraftTitle(document.title)
                    setIsRenaming(false)
                  }}
                  disabled={renamingBusy}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100"
                  aria-label="Cancel rename"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onOpen(document.id)}
                className="min-w-0 flex-1 text-left"
              >
                <h3 className="truncate text-sm font-semibold text-slate-900 group-hover:text-indigo-700">
                  {document.title}
                </h3>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                  {preview}
                </p>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="flex items-center gap-2">
          <span
            className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold text-white"
            style={{ backgroundColor: document.owner.avatarColor }}
            title={`Owner: ${document.owner.fullName} (${document.owner.email})`}
          >
            {getInitials(document.owner.fullName)}
          </span>
          <div className="text-[11px] text-slate-500">
            <span className="font-medium text-slate-700">
              {isOwner ? 'You' : document.owner.fullName}
            </span>
            <span className="mx-1">&middot;</span>
            <span>{formatRelativeDate(document.updatedAt)}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {isOwner ? (
            document.shares.length > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                <Users className="h-3 w-3" />
                Shared ({document.shares.length})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                <Lock className="h-3 w-3" />
                Private
              </span>
            )
          ) : (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                document.accessRole === 'editor'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {document.accessRole === 'viewer' ? (
                <>
                  <Eye className="h-3 w-3" />
                  Viewer
                </>
              ) : (
                <>
                  <Pencil className="h-3 w-3" />
                  Editor
                </>
              )}
            </span>
          )}

          {canEdit && !isRenaming && (
            <button
              type="button"
              onClick={() => {
                setDraftTitle(document.title)
                setIsRenaming(true)
              }}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label={`Rename ${document.title}`}
              title="Rename"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}

          {isOwner && (
            <>
              <button
                type="button"
                onClick={() => onShare(document)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                aria-label={`Share ${document.title}`}
                title="Share"
              >
                <Share2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onRequestDelete(document)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                aria-label={`Delete ${document.title}`}
                title="Delete"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  )
}
