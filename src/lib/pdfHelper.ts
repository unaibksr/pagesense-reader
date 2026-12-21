import * as pdfjsLib from 'pdfjs-dist'
import type { BookMeta } from '../types'
import { generateCoverDataUrl } from './textParser'

// Configure worker for Vite bundling
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString()

export type PdfDocumentProxy = pdfjsLib.PDFDocumentProxy

export interface OpenedPdf {
  doc: PdfDocumentProxy
  destroy: () => Promise<void>
}

export interface PdfWordSpan {
  id: string
  text: string
  cleanWord: string
  sentence: string
  left: number
  top: number
  fontSize: number
  width: number
}

export async function parsePdfFile(file: File): Promise<{ meta: BookMeta; pdfData: ArrayBuffer }> {
  const buffer = await file.arrayBuffer()
  // Clone before passing to pdfjs because worker may transfer/detach buffer
  const copyForCheck = buffer.slice(0)
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(copyForCheck) })
  const doc = await loadingTask.promise

  const numPages = doc.numPages
  let title = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim()
  let author = 'PDF Document'

  try {
    const metadata = await doc.getMetadata()
    const info = metadata.info as Record<string, unknown> | undefined
    if (info?.Title && typeof info.Title === 'string' && info.Title.trim()) {
      title = info.Title.trim()
    }
    if (info?.Author && typeof info.Author === 'string' && info.Author.trim()) {
      author = info.Author.trim()
    }
  } catch {
    // ignore missing metadata
  }

  // Render page 1 thumbnail for library cover
  let coverUrl: string | undefined
  try {
    const page = await doc.getPage(1)
    const vp = page.getViewport({ scale: 0.45 })
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.floor(vp.width))
    canvas.height = Math.max(1, Math.floor(vp.height))
    const ctx = canvas.getContext('2d')
    if (ctx) {
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise
      coverUrl = canvas.toDataURL('image/jpeg', 0.78)
    }
  } catch {
    coverUrl = generateCoverDataUrl(title, author, '#7c3f3f', '#4a2424')
  }

  await loadingTask.destroy()

  return {
    meta: {
      id: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      author,
      format: 'pdf',
      coverUrl,
      addedAt: Date.now(),
      lastOpenedAt: Date.now(),
      totalUnits: numPages,
      progressUnit: 1,
      progressRatio: 0,
      fileSize: file.size,
    },
    pdfData: buffer,
  }
}

export async function openPdfDocument(pdfData: ArrayBuffer): Promise<OpenedPdf> {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(pdfData.slice(0)) })
  const doc = await loadingTask.promise
  return {
    doc,
    destroy: () => loadingTask.destroy(),
  }
}

export async function renderPdfPageToCanvas(
  pdfDoc: PdfDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  containerWidth: number,
  zoom = 1,
): Promise<{ width: number; height: number; wordSpans: PdfWordSpan[]; fullText: string }> {
  const page = await pdfDoc.getPage(pageNumber)
  const baseViewport = page.getViewport({ scale: 1 })
  const fitScale = Math.max(0.5, (containerWidth - 4) / baseViewport.width)
  const scale = fitScale * zoom
  const viewport = page.getViewport({ scale })

  const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
  canvas.width = Math.floor(viewport.width * dpr)
  canvas.height = Math.floor(viewport.height * dpr)
  canvas.style.width = `${Math.floor(viewport.width)}px`
  canvas.style.height = `${Math.floor(viewport.height)}px`

  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, viewport.width, viewport.height)
    await page.render({ canvasContext: ctx, viewport, canvas }).promise
  }

  // Build tappable word overlay from text content
  const textContent = await page.getTextContent()
  const items = textContent.items.filter(
    (it): it is Extract<typeof it, { str: string }> =>
      'str' in it && typeof it.str === 'string' && it.str.length > 0,
  )

  const fullText = items.map((it) => it.str + (it.hasEOL ? '\n' : ' ')).join('')
  const wordSpans: PdfWordSpan[] = []

  // Track running char position for sentence extraction
  let cursor = 0
  items.forEach((item, itemIdx) => {
    const tx = pdfjsLib.Util.transform(viewport.transform, item.transform)
    const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs(item.height * scale) || 12
    const leftBase = tx[4]
    const topBase = tx[5] - fontHeight * 0.85
    const totalWidth = Math.max(item.width * scale, fontHeight * item.str.length * 0.45)

    // Split text item into words while preserving positions proportionally
    const str = item.str
    const regex = /[A-Za-zÀ-ÖØ-öø-ÿ'’-]+/g
    let match: RegExpExecArray | null
    while ((match = regex.exec(str)) !== null) {
      const wordText = match[0]
      const clean = wordText.replace(/^['’\-]+|['’\-]+$/g, '').toLowerCase()
      if (!clean || clean.length < 1) continue

      const startRatio = match.index / Math.max(1, str.length)
      const lenRatio = wordText.length / Math.max(1, str.length)
      const charIdxInFull = cursor + match.index
      const sentence = extractSentenceAt(fullText, charIdxInFull)

      wordSpans.push({
        id: `p${pageNumber}-${itemIdx}-${match.index}`,
        text: wordText,
        cleanWord: clean,
        sentence,
        left: leftBase + startRatio * totalWidth,
        top: topBase,
        fontSize: fontHeight,
        width: Math.max(totalWidth * lenRatio, 10),
      })
    }

    cursor += str.length + 1
  })

  return {
    width: Math.floor(viewport.width),
    height: Math.floor(viewport.height),
    wordSpans,
    fullText,
  }
}

export function extractSentenceAt(text: string, index: number): string {
  const safe = Math.max(0, Math.min(text.length - 1, index))
  let start = safe
  while (start > 0 && !/[.!?\n]/.test(text[start - 1])) {
    start--
    if (safe - start > 240) break
  }
  let end = safe
  while (end < text.length && !/[.!?]/.test(text[end])) {
    end++
    if (end - safe > 260) break
  }
  if (end < text.length && /[.!?]/.test(text[end])) end++
  return text.slice(start, end).replace(/\s+/g, ' ').trim()
}
