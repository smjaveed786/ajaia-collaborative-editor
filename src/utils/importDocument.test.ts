import { describe, expect, it } from 'vitest'
import { ValidationError } from '../services/errors'
import {
  MAX_IMPORT_FILE_SIZE_BYTES,
  markdownToTipTapContent,
  parseImportedFile,
  plainTextToTipTapContent,
  validateImportFile,
} from './importDocument'

describe('importDocument utilities', () => {
  it('validates allowed extensions (.txt and .md) and rejects unsupported files', () => {
    expect(validateImportFile({ name: 'notes.md', size: 120 })).toBe('.md')
    expect(validateImportFile({ name: 'REPORT.TXT', size: 120 })).toBe('.txt')

    expect(() => validateImportFile({ name: 'spec.pdf', size: 120 })).toThrow(
      ValidationError,
    )
    expect(() => validateImportFile({ name: 'README', size: 120 })).toThrow(
      ValidationError,
    )
  })

  it('rejects files larger than 2 MB', () => {
    expect(() =>
      validateImportFile({
        name: 'huge.md',
        size: MAX_IMPORT_FILE_SIZE_BYTES + 1,
      }),
    ).toThrow(/exceeds the 2 MB maximum/)
  })

  it('converts Markdown headings, paragraphs, inline formatting, and lists into TipTap JSON', () => {
    const md = [
      '# Product Launch',
      '',
      'This includes **bold** and *italic* text.',
      '',
      '## Action Items',
      '- Draft announcement',
      '- Review metrics',
      '',
      '1. Publish blog post',
      '2. Notify customers',
    ].join('\n')

    const json = markdownToTipTapContent(md)
    expect(json.type).toBe('doc')
    expect(json.content).toHaveLength(5)
    expect(json.content?.[0]).toMatchObject({
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'Product Launch' }],
    })
    expect(json.content?.[1]).toMatchObject({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'This includes ' },
        { type: 'text', marks: [{ type: 'bold' }], text: 'bold' },
        { type: 'text', text: ' and ' },
        { type: 'text', marks: [{ type: 'italic' }], text: 'italic' },
        { type: 'text', text: ' text.' },
      ],
    })
    expect(json.content?.[2]).toMatchObject({
      type: 'heading',
      attrs: { level: 2 },
    })
    expect(json.content?.[3]?.type).toBe('bulletList')
    expect(json.content?.[3]?.content).toHaveLength(2)
    expect(json.content?.[4]?.type).toBe('orderedList')
    expect(json.content?.[4]?.content).toHaveLength(2)
  })

  it('converts plain text into TipTap paragraphs and parses File objects', async () => {
    const file = new File(['First paragraph\n\nSecond paragraph'], 'meeting_notes.txt', {
      type: 'text/plain',
    })
    const parsed = await parseImportedFile(file)

    expect(parsed.title).toBe('meeting notes')
    expect(parsed.extension).toBe('.txt')
    expect(parsed.content.content).toHaveLength(2)

    const binaryFile = new File(['abc\u0000def'], 'corrupt.txt', { type: 'text/plain' })
    await expect(parseImportedFile(binaryFile)).rejects.toBeInstanceOf(ValidationError)

    const emptyDoc = plainTextToTipTapContent('   ')
    expect(emptyDoc.type).toBe('doc')
  })
})
