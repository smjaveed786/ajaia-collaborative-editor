import type { JSONContent } from '@tiptap/react'
import { EMPTY_DOCUMENT_CONTENT } from '../data/seed'
import { ValidationError } from '../services/errors'

export const MAX_IMPORT_FILE_SIZE_BYTES = 2 * 1024 * 1024 // 2 MB
export const ALLOWED_IMPORT_EXTENSIONS = ['.txt', '.md'] as const

export type SupportedImportExtension = (typeof ALLOWED_IMPORT_EXTENSIONS)[number]

export interface ImportedDocumentPayload {
  title: string
  content: JSONContent
  extension: SupportedImportExtension
}

export function getFileExtension(filename: string): string {
  const trimmed = filename.trim()
  const lastDot = trimmed.lastIndexOf('.')
  if (lastDot <= 0 || lastDot === trimmed.length - 1) {
    return ''
  }
  return trimmed.slice(lastDot).toLowerCase()
}

export function deriveTitleFromFilename(filename: string): string {
  const trimmed = filename.trim()
  const lastDot = trimmed.lastIndexOf('.')
  const base = lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed
  const cleaned = base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
  return cleaned || 'Imported Document'
}

export function validateImportFile(file: Pick<File, 'name' | 'size'>): SupportedImportExtension {
  if (!file || !file.name) {
    throw new ValidationError('No file selected for import.')
  }

  const ext = getFileExtension(file.name)
  if (ext !== '.txt' && ext !== '.md') {
    throw new ValidationError(
      `Unsupported file type "${ext || 'unknown'}". Only .txt and .md files are supported.`,
    )
  }

  if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2)
    throw new ValidationError(
      `File "${file.name}" is ${sizeMb} MB, which exceeds the 2 MB maximum file size.`,
    )
  }

  return ext
}

function parseInlineMarkdown(text: string): JSONContent[] {
  if (!text) return []

  const nodes: JSONContent[] = []
  const pattern = /(\*\*([^*]+)\*\*|__([^_]+)__|\*([^*]+)\*|_([^_]+)_)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push({
        type: 'text',
        text: text.slice(lastIndex, match.index),
      })
    }

    if (match[2] !== undefined || match[3] !== undefined) {
      nodes.push({
        type: 'text',
        marks: [{ type: 'bold' }],
        text: match[2] ?? match[3],
      })
    } else if (match[4] !== undefined || match[5] !== undefined) {
      nodes.push({
        type: 'text',
        marks: [{ type: 'italic' }],
        text: match[4] ?? match[5],
      })
    }

    lastIndex = pattern.lastIndex
  }

  if (lastIndex < text.length) {
    nodes.push({
      type: 'text',
      text: text.slice(lastIndex),
    })
  }

  return nodes
}

function makeParagraph(inline: JSONContent[]): JSONContent {
  return inline.length > 0
    ? { type: 'paragraph', content: inline }
    : { type: 'paragraph' }
}

export function markdownToTipTapContent(markdown: string): JSONContent {
  const normalized = markdown.replace(/\r\n/g, '\n')
  const lines = normalized.split('\n')

  const blocks: JSONContent[] = []
  let paragraphLines: string[] = []
  let activeListType: 'bulletList' | 'orderedList' | null = null
  let activeListItems: JSONContent[] = []

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return
    const joined = paragraphLines.join(' ').trim()
    if (joined) {
      blocks.push(makeParagraph(parseInlineMarkdown(joined)))
    }
    paragraphLines = []
  }

  const flushList = () => {
    if (!activeListType || activeListItems.length === 0) {
      activeListType = null
      activeListItems = []
      return
    }
    blocks.push({
      type: activeListType,
      content: activeListItems,
    })
    activeListType = null
    activeListItems = []
  }

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()

    if (!trimmed) {
      flushParagraph()
      flushList()
      continue
    }

    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(trimmed)
    if (headingMatch) {
      flushParagraph()
      flushList()
      const level = headingMatch[1].length === 1 ? 1 : 2
      const headingText = headingMatch[2].trim()
      const content = parseInlineMarkdown(headingText)
      blocks.push({
        type: 'heading',
        attrs: { level },
        ...(content.length > 0 ? { content } : {}),
      })
      continue
    }

    const bulletMatch = /^[-*+]\s+(.*)$/.exec(trimmed)
    if (bulletMatch) {
      flushParagraph()
      if (activeListType && activeListType !== 'bulletList') {
        flushList()
      }
      activeListType = 'bulletList'
      activeListItems.push({
        type: 'listItem',
        content: [makeParagraph(parseInlineMarkdown(bulletMatch[1].trim()))],
      })
      continue
    }

    const orderedMatch = /^\d+\.\s+(.*)$/.exec(trimmed)
    if (orderedMatch) {
      flushParagraph()
      if (activeListType && activeListType !== 'orderedList') {
        flushList()
      }
      activeListType = 'orderedList'
      activeListItems.push({
        type: 'listItem',
        content: [makeParagraph(parseInlineMarkdown(orderedMatch[1].trim()))],
      })
      continue
    }

    flushList()
    paragraphLines.push(trimmed)
  }

  flushParagraph()
  flushList()

  if (blocks.length === 0) {
    return structuredCloneSafe(EMPTY_DOCUMENT_CONTENT)
  }

  return {
    type: 'doc',
    content: blocks,
  }
}

export function plainTextToTipTapContent(text: string): JSONContent {
  const normalized = text.replace(/\r\n/g, '\n').trim()
  if (!normalized) {
    return structuredCloneSafe(EMPTY_DOCUMENT_CONTENT)
  }

  const chunks = normalized.split(/\n\s*\n/)
  const blocks: JSONContent[] = chunks.map((chunk) => {
    const lines = chunk.split('\n')
    const inline: JSONContent[] = []
    lines.forEach((line, index) => {
      if (line.length > 0) {
        inline.push({ type: 'text', text: line })
      }
      if (index < lines.length - 1) {
        inline.push({ type: 'hardBreak' })
      }
    })
    return makeParagraph(inline)
  })

  return {
    type: 'doc',
    content: blocks.length > 0 ? blocks : structuredCloneSafe(EMPTY_DOCUMENT_CONTENT).content,
  }
}

function structuredCloneSafe<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T
}

async function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text()
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(new ValidationError('Failed to read the selected file.'))
    reader.readAsText(file)
  })
}

export async function parseImportedFile(file: File): Promise<ImportedDocumentPayload> {
  const extension = validateImportFile(file)
  const rawText = await readFileAsText(file)

  if (rawText.includes('\u0000')) {
    throw new ValidationError('Invalid file contents: binary files cannot be imported.')
  }

  const content =
    extension === '.md'
      ? markdownToTipTapContent(rawText)
      : plainTextToTipTapContent(rawText)

  return {
    title: deriveTitleFromFilename(file.name),
    content,
    extension,
  }
}
