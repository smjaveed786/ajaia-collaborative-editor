import type { JSONContent } from '@tiptap/react'

export function formatRelativeDate(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) {
    return 'Unknown date'
  }

  const diffMs = Date.now() - date.getTime()
  const diffMinutes = Math.floor(diffMs / 60_000)

  if (diffMinutes < 1) return 'Just now'
  if (diffMinutes < 60) return `${diffMinutes}m ago`

  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours}h ago`

  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 7) return `${diffDays}d ago`

  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  })
}

export function extractPlainTextPreview(content: JSONContent, maxLength = 120): string {
  const parts: string[] = []

  function walk(node: JSONContent | undefined) {
    if (!node) return
    if (node.type === 'text' && typeof node.text === 'string') {
      parts.push(node.text)
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        walk(child)
        if (
          child.type === 'paragraph' ||
          child.type === 'heading' ||
          child.type === 'listItem'
        ) {
          parts.push(' ')
        }
      }
    }
  }

  walk(content)
  const text = parts.join('').replace(/\s+/g, ' ').trim()
  if (!text) return 'Empty document'
  if (text.length <= maxLength) return text
  return `${text.slice(0, maxLength - 1)}…`
}

export function getInitials(name: string): string {
  const segments = name.trim().split(/\s+/).filter(Boolean)
  if (segments.length === 0) return '?'
  if (segments.length === 1) return segments[0].slice(0, 2).toUpperCase()
  return `${segments[0][0]}${segments[segments.length - 1][0]}`.toUpperCase()
}
