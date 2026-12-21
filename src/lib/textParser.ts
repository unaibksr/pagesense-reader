import type { BookChapter, BookMeta, TocItem } from '../types'

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function inlineMarkdown(text: string): string {
  let out = escapeHtml(text)
  out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  out = out.replace(/\*(.+?)\*/g, '<em>$1</em>')
  out = out.replace(/_(.+?)_/g, '<em>$1</em>')
  return out
}

export interface ParsedBookResult {
  meta: BookMeta
  chapters: BookChapter[]
  toc: TocItem[]
}

export async function parseTextFile(file: File): Promise<ParsedBookResult> {
  const raw = await file.text()
  const baseName = file.name.replace(/\.(txt|md|markdown)$/i, '').replace(/[_-]+/g, ' ').trim()
  const title = baseName || 'Imported Text'
  const id = `txt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

  // Split by markdown headings (# / ##) or "Chapter ..." lines
  const normalized = raw.replace(/\r\n/g, '\n')
  const sections = normalized.split(/(?=^#{1,2}\s+.+$|^chapter\s+\d+.*$)/gim).map((s) => s.trim()).filter(Boolean)

  const rawChunks =
    sections.length > 1
      ? sections
      : chunkLongText(normalized, 6500)

  const chapters: BookChapter[] = rawChunks.map((chunk, idx) => {
    const lines = chunk.split('\n')
    let chapterTitle = `Part ${idx + 1}`
    let bodyLines = lines

    const first = lines[0]?.trim() ?? ''
    if (/^#{1,2}\s+/.test(first)) {
      chapterTitle = first.replace(/^#{1,2}\s+/, '').trim()
      bodyLines = lines.slice(1)
    } else if (/^chapter\s+\w+/i.test(first) && first.length < 90) {
      chapterTitle = first
      bodyLines = lines.slice(1)
    }

    const paragraphs = bodyLines
      .join('\n')
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)

    const htmlParts = [`<h2>${escapeHtml(chapterTitle)}</h2>`]
    for (const p of paragraphs) {
      if (p.startsWith('>')) {
        htmlParts.push(`<blockquote><p>${inlineMarkdown(p.replace(/^>\s?/, ''))}</p></blockquote>`)
      } else if (/^###\s+/.test(p)) {
        htmlParts.push(`<h3>${inlineMarkdown(p.replace(/^###\s+/, ''))}</h3>`)
      } else if (/^[-*]\s+/.test(p)) {
        const items = p
          .split('\n')
          .map((l) => `<li>${inlineMarkdown(l.replace(/^[-*]\s+/, ''))}</li>`)
          .join('')
        htmlParts.push(`<ul>${items}</ul>`)
      } else if (/^(-{3,}|\*{3,})$/.test(p)) {
        htmlParts.push('<hr />')
      } else {
        htmlParts.push(`<p>${inlineMarkdown(p.replace(/\n/g, ' '))}</p>`)
      }
    }

    const plainText = [chapterTitle, ...paragraphs].join('\n\n')
    return {
      id: `ch-${idx}`,
      title: chapterTitle,
      html: htmlParts.join('\n'),
      plainText,
    }
  })

  const toc: TocItem[] = chapters.map((ch, idx) => ({
    id: `toc-${idx}`,
    label: ch.title,
    chapterIndex: idx,
  }))

  const coverUrl = generateCoverDataUrl(title, 'Text Document', '#355c7d', '#243c52')

  return {
    meta: {
      id,
      title,
      author: 'Local Document',
      format: 'txt',
      coverUrl,
      addedAt: Date.now(),
      lastOpenedAt: Date.now(),
      totalUnits: chapters.length,
      progressUnit: 0,
      progressRatio: 0,
      scrollPercent: 0,
      fileSize: file.size,
    },
    chapters,
    toc,
  }
}

function chunkLongText(text: string, targetChars: number): string[] {
  const paras = text.split(/\n{2,}/)
  const chunks: string[] = []
  let current = ''
  for (const p of paras) {
    if (current && current.length + p.length > targetChars) {
      chunks.push(current.trim())
      current = p
    } else {
      current = current ? `${current}\n\n${p}` : p
    }
  }
  if (current.trim()) chunks.push(current.trim())
  return chunks.length ? chunks : [text]
}

export function generateCoverDataUrl(
  title: string,
  author: string,
  topColor = '#2d5a4c',
  bottomColor = '#1b3830',
): string {
  const safeTitle = title.slice(0, 42)
  const words = safeTitle.split(/\s+/)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > 14 && cur) {
      lines.push(cur)
      cur = w
    } else {
      cur = (cur + ' ' + w).trim()
    }
  }
  if (cur) lines.push(cur)
  const visibleLines = lines.slice(0, 4)

  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

  const titleSvg = visibleLines
    .map(
      (line, idx) =>
        `<text x="28" y="${120 + idx * 34}" fill="#faf7f2" font-family="Georgia, serif" font-size="25" font-weight="600">${esc(line)}</text>`,
    )
    .join('')

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 400" width="280" height="400">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${topColor}"/>
        <stop offset="100%" stop-color="${bottomColor}"/>
      </linearGradient>
    </defs>
    <rect width="280" height="400" fill="url(#g)"/>
    <rect x="0" y="0" width="12" height="400" fill="rgba(0,0,0,0.18)"/>
    <circle cx="220" cy="70" r="68" fill="rgba(255,245,225,0.08)"/>
    <circle cx="220" cy="70" r="40" fill="rgba(255,245,225,0.08)"/>
    <line x1="28" y1="76" x2="72" y2="76" stroke="rgba(250,247,242,0.5)" stroke-width="2"/>
    ${titleSvg}
    <text x="28" y="346" fill="rgba(250,247,242,0.75)" font-family="Inter, sans-serif" font-size="13" letter-spacing="0.4">${esc(author.slice(0, 28))}</text>
  </svg>`

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
