import { useEditorState, type Editor } from '@tiptap/react'
import {
  Bold,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Pilcrow,
  Redo2,
  Underline,
  Undo2,
} from 'lucide-react'

interface EditorToolbarProps {
  editor: Editor | null
  readOnly: boolean
}

interface ToolbarButtonProps {
  label: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}

function ToolbarButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={`inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-xs font-medium transition ${
        active
          ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
      } disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent`}
    >
      {children}
    </button>
  )
}

export function EditorToolbar({ editor, readOnly }: EditorToolbarProps) {
  const editorState = useEditorState({
    editor,
    selector: (ctx) => {
      const e = ctx.editor
      if (!e) {
        return {
          isBold: false,
          isItalic: false,
          isUnderline: false,
          isH1: false,
          isH2: false,
          isParagraph: false,
          isBulletList: false,
          isOrderedList: false,
          canUndo: false,
          canRedo: false,
        }
      }
      return {
        isBold: e.isActive('bold'),
        isItalic: e.isActive('italic'),
        isUnderline: e.isActive('underline'),
        isH1: e.isActive('heading', { level: 1 }),
        isH2: e.isActive('heading', { level: 2 }),
        isParagraph: e.isActive('paragraph') && !e.isActive('heading'),
        isBulletList: e.isActive('bulletList'),
        isOrderedList: e.isActive('orderedList'),
        canUndo: e.can().chain().focus().undo().run(),
        canRedo: e.can().chain().focus().redo().run(),
      }
    },
  })

  const disabled = !editor || readOnly

  return (
    <div
      role="toolbar"
      aria-label="Formatting toolbar"
      className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-white px-4 py-2"
    >
      <div className="flex items-center gap-0.5">
        <ToolbarButton
          label="Undo"
          disabled={disabled || !editorState?.canUndo}
          onClick={() => editor?.chain().focus().undo().run()}
        >
          <Undo2 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Redo"
          disabled={disabled || !editorState?.canRedo}
          onClick={() => editor?.chain().focus().redo().run()}
        >
          <Redo2 className="h-4 w-4" />
        </ToolbarButton>
      </div>

      <span className="mx-1.5 h-5 w-px bg-slate-200" aria-hidden="true" />

      <div className="flex items-center gap-0.5">
        <ToolbarButton
          label="Heading 1"
          active={editorState?.isH1}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          <Heading1 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Heading 2"
          active={editorState?.isH2}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Paragraph"
          active={editorState?.isParagraph}
          disabled={disabled}
          onClick={() => editor?.chain().focus().setParagraph().run()}
        >
          <Pilcrow className="h-4 w-4" />
        </ToolbarButton>
      </div>

      <span className="mx-1.5 h-5 w-px bg-slate-200" aria-hidden="true" />

      <div className="flex items-center gap-0.5">
        <ToolbarButton
          label="Bold"
          active={editorState?.isBold}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          <Bold className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Italic"
          active={editorState?.isItalic}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        >
          <Italic className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Underline"
          active={editorState?.isUnderline}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
        >
          <Underline className="h-4 w-4" />
        </ToolbarButton>
      </div>

      <span className="mx-1.5 h-5 w-px bg-slate-200" aria-hidden="true" />

      <div className="flex items-center gap-0.5">
        <ToolbarButton
          label="Bullet list"
          active={editorState?.isBulletList}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
        >
          <List className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Numbered list"
          active={editorState?.isOrderedList}
          disabled={disabled}
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="h-4 w-4" />
        </ToolbarButton>
      </div>
    </div>
  )
}
