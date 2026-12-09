import { useCallback, useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react'
import Placeholder from '@tiptap/extension-placeholder'
import StarterKit from '@tiptap/starter-kit'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Loader2,
  Share2,
  Trash2,
} from 'lucide-react'
import type {
  DocumentListItem,
  SaveStatus,
  StorageMode,
  UpdateDocumentPatch,
} from '../../types/document'
import { formatRelativeDate } from '../../utils/format'
import { EditorToolbar } from './EditorToolbar'

const AUTOSAVE_DELAY_MS = 800

interface DocumentEditorProps {
  document: DocumentListItem
  storageMode: StorageMode
  onSave: (documentId: string, patch: UpdateDocumentPatch) => Promise<void>
  onBack: () => void
  onOpenShare: (document: DocumentListItem) => void
  onRequestDelete: (document: DocumentListItem) => void
}

export function DocumentEditor({
  document,
  storageMode,
  onSave,
  onBack,
  onOpenShare,
  onRequestDelete,
}: DocumentEditorProps) {
  const isOwner = document.accessRole === 'owner'
  const isReadOnly = document.accessRole === 'viewer'

  const [title, setTitle] = useState(document.title)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [isNavigatingBack, setIsNavigatingBack] = useState(false)

  const pendingPatchRef = useRef<UpdateDocumentPatch | null>(null)
  const debounceTimerRef = useRef<number | null>(null)
  const activeDocIdRef = useRef(document.id)
  const onSaveRef = useRef(onSave)

  useEffect(() => {
    onSaveRef.current = onSave
  }, [onSave])

  const flushSave = useCallback(async () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }

    const patch = pendingPatchRef.current
    if (!patch || isReadOnly) return

    pendingPatchRef.current = null
    setSaveStatus('saving')
    setSaveError(null)

    try {
      await onSaveRef.current(activeDocIdRef.current, patch)
      if (!pendingPatchRef.current) {
        setSaveStatus('saved')
      }
    } catch (err) {
      pendingPatchRef.current = patch
      setSaveStatus('error')
      setSaveError(err instanceof Error ? err.message : 'Failed to save changes.')
    }
  }, [isReadOnly])

  const scheduleAutosave = useCallback(
    (partial: UpdateDocumentPatch) => {
      if (isReadOnly) return
      pendingPatchRef.current = {
        ...pendingPatchRef.current,
        ...partial,
      }
      setSaveStatus('unsaved')
      setSaveError(null)

      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
      }
      debounceTimerRef.current = window.setTimeout(() => {
        void flushSave()
      }, AUTOSAVE_DELAY_MS)
    },
    [flushSave, isReadOnly],
  )

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2],
        },
      }),
      Placeholder.configure({
        placeholder: 'Start writing your document...',
      }),
    ],
    content: document.content,
    editable: !isReadOnly,
    onUpdate: ({ editor: instance }) => {
      if (isReadOnly) return
      const json: JSONContent = instance.getJSON()
      scheduleAutosave({ content: json })
    },
  })

  // Sync editor editable state if permissions change
  useEffect(() => {
    if (editor) {
      editor.setEditable(!isReadOnly)
    }
  }, [isReadOnly, editor])

  // Clear pending timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
      }
    }
  }, [])

  // Guard against browser refresh/close while changes are unsaved
  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (pendingPatchRef.current || saveStatus === 'saving') {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [saveStatus])

  const handleTitleChange = (nextTitle: string) => {
    if (isReadOnly) return
    setTitle(nextTitle)
    scheduleAutosave({ title: nextTitle })
  }

  const handleBack = async () => {
    if (isNavigatingBack) return
    setIsNavigatingBack(true)
    try {
      if (pendingPatchRef.current && !isReadOnly) {
        await flushSave()
      }
      onBack()
    } finally {
      setIsNavigatingBack(false)
    }
  }

  return (
    <div className="flex h-full flex-1 flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => void handleBack()}
              disabled={isNavigatingBack}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Back to Dashboard</span>
              <span className="sm:hidden">Back</span>
            </button>

            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                readOnly={isReadOnly}
                aria-label="Document title"
                placeholder="Untitled Document"
                className="w-full truncate rounded-md border border-transparent px-2 py-1 text-base font-semibold text-slate-900 hover:border-slate-200 focus:border-indigo-400 focus:bg-white focus:outline-none read-only:cursor-default read-only:hover:border-transparent sm:text-lg"
              />
              <div className="flex flex-wrap items-center gap-2 px-2 text-xs text-slate-500">
                <span>
                  Owner: <strong className="font-medium text-slate-700">{document.owner.fullName}</strong>
                </span>
                <span>&middot;</span>
                <span>Updated {formatRelativeDate(document.updatedAt)}</span>
                <span>&middot;</span>
                <span className="text-[11px] font-medium text-slate-600">
                  {storageMode === 'local-demo' ? 'Local Demo Mode' : 'Supabase Cloud'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {isReadOnly ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                <Eye className="h-3.5 w-3.5" />
                Viewer (Read-only)
              </span>
            ) : (
              <div
                aria-live="polite"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium"
              >
                {saveStatus === 'saving' && (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                    <span className="text-slate-700">Saving...</span>
                  </>
                )}
                {saveStatus === 'saved' && (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span className="text-slate-700">Saved</span>
                  </>
                )}
                {saveStatus === 'unsaved' && (
                  <span className="text-amber-700">Unsaved changes...</span>
                )}
                {saveStatus === 'error' && (
                  <>
                    <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                    <span className="text-rose-700">Error</span>
                    <button
                      type="button"
                      onClick={() => void flushSave()}
                      className="ml-1 underline hover:no-underline"
                    >
                      Retry
                    </button>
                  </>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => onOpenShare(document)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <Share2 className="h-4 w-4" />
              Share
            </button>

            {isOwner && (
              <button
                type="button"
                onClick={() => onRequestDelete(document)}
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                aria-label="Delete document"
                title="Delete document"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <EditorToolbar editor={editor} readOnly={isReadOnly} />
      </header>

      {saveError && (
        <div
          role="alert"
          className="border-b border-rose-200 bg-rose-50 px-6 py-2.5 text-xs text-rose-800"
        >
          Autosave failed: {saveError}
        </div>
      )}

      {isReadOnly && (
        <div className="border-b border-amber-200 bg-amber-50/80 px-6 py-2 text-xs text-amber-900">
          You have <strong>Viewer</strong> access to this document. Editing is disabled.
        </div>
      )}

      <main className="flex-1 overflow-y-auto px-4 py-8 sm:px-8">
        <div className="mx-auto max-w-3xl rounded-xl border border-slate-200 bg-white px-6 py-8 shadow-xs sm:px-12 sm:py-10">
          <div className="ajaia-editor">
            <EditorContent editor={editor} />
          </div>
        </div>
      </main>
    </div>
  )
}
