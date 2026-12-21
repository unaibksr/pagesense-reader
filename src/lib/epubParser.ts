import JSZip from 'jszip'
import type { BookChapter, BookMeta, TocItem } from '../types'
import { generateCoverDataUrl } from './textParser'

function normalizePath(baseDir: string, relativePath: string): string {
  const cleanRel = decodeURIComponent(relativePath.split('#')[0].split('?')[0])
  if (cleanRel.startsWith('/')) {
    return cleanRel.replace(/^\/+/, '')
  }
  const combined = baseDir ? `${baseDir}/${cleanRel}` : cleanRel
  const parts = combined.split('/')
  const stack: string[] = []
  for (const part of parts) {
    if (!part || part === '.') continue
    if (part === '..') stack.pop()
    else stack.push(part)
  }
  return stack.join('/')
}

function getDirName(path: string): string {
  const idx = path.lastIndexOf('/')
  return idx >= 0 ? path.slice(0, idx) : ''
}

function findZipEntry(zip: JSZip, path: string): JSZip.JSZipObject | null {
  const exact = zip.file(path)
  if (exact) return exact
  const lower = path.toLowerCase()
  const key = Object.keys(zip.files).find((k) => k.toLowerCase() === lower)
  return key ? zip.file(key) : null
}

function getXmlDoc(xmlString: string): Document {
  const parser = new DOMParser()
  const doc = parser.parseFromString(xmlString, 'application/xml')
  if (doc.querySelector('parsererror')) {
    return parser.parseFromString(xmlString, 'text/html')
  }
  return doc
}

function firstText(el: Document | Element, selectors: string[]): string {
  for (const sel of selectors) {
    const node = el.querySelector(sel)
    const val = node?.textContent?.trim()
    if (val) return val
  }
  return ''
}

function mimeFromName(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() ?? ''
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg'
    case 'png':
      return 'image/png'
    case 'gif':
      return 'image/gif'
    case 'webp':
      return 'image/webp'
    case 'svg':
      return 'image/svg+xml'
    default:
      return 'application/octet-stream'
  }
}

async function fileToDataUrl(entry: JSZip.JSZipObject, mime: string): Promise<string> {
  const base64 = await entry.async('base64')
  return `data:${mime};base64,${base64}`
}

function sanitizeElement(el: Element): void {
  const blocked = el.querySelectorAll('script, style, iframe, object, embed, link, meta')
  blocked.forEach((node) => node.remove())

  const all = el.querySelectorAll('*')
  all.forEach((node) => {
    const attrs = Array.from(node.attributes)
    for (const attr of attrs) {
      const name = attr.name.toLowerCase()
      if (name.startsWith('on') || name === 'style' || name === 'xmlns') {
        node.removeAttribute(attr.name)
      }
      if ((name === 'href' || name === 'xlink:href') && attr.value.trim().toLowerCase().startsWith('javascript:')) {
        node.removeAttribute(attr.name)
      }
    }
  })
}

export interface ParsedEpub {
  meta: BookMeta
  chapters: BookChapter[]
  toc: TocItem[]
}

export async function parseEpubFile(file: File): Promise<ParsedEpub> {
  const buffer = await file.arrayBuffer()
  const zip = await JSZip.loadAsync(buffer)

  // 1. Locate container.xml -> OPF path
  const containerEntry = findZipEntry(zip, 'META-INF/container.xml')
  let opfPath = ''
  if (containerEntry) {
    const containerXml = await containerEntry.async('text')
    const containerDoc = getXmlDoc(containerXml)
    const rootfile = containerDoc.querySelector('rootfile')
    opfPath = rootfile?.getAttribute('full-path') ?? ''
  }
  if (!opfPath) {
    const found = Object.keys(zip.files).find((k) => k.toLowerCase().endsWith('.opf'))
    if (!found) {
      throw new Error('This EPUB file is missing its package manifest (.opf).')
    }
    opfPath = found
  }

  const opfEntry = findZipEntry(zip, opfPath)
  if (!opfEntry) {
    throw new Error('Could not read the EPUB package file.')
  }

  const opfXml = await opfEntry.async('text')
  const opfDoc = getXmlDoc(opfXml)
  const opfDir = getDirName(opfPath)

  // 2. Extract metadata
  const rawTitle =
    firstText(opfDoc, ['title', 'dc\\:title']) ||
    file.name.replace(/\.epub$/i, '').replace(/[_-]+/g, ' ').trim()
  const author = firstText(opfDoc, ['creator', 'dc\\:creator']) || 'Unknown Author'
  const language = firstText(opfDoc, ['language', 'dc\\:language']) || 'en'
  const description = firstText(opfDoc, ['description', 'dc\\:description'])

  // 3. Manifest map
  interface ManifestItem {
    id: string
    href: string
    fullPath: string
    mediaType: string
    properties: string
  }
  const manifest = new Map<string, ManifestItem>()
  const manifestByPath = new Map<string, ManifestItem>()

  opfDoc.querySelectorAll('manifest > item').forEach((item) => {
    const id = item.getAttribute('id') ?? ''
    const href = item.getAttribute('href') ?? ''
    if (!id || !href) return
    const fullPath = normalizePath(opfDir, href)
    const entry: ManifestItem = {
      id,
      href,
      fullPath,
      mediaType: item.getAttribute('media-type') ?? '',
      properties: item.getAttribute('properties') ?? '',
    }
    manifest.set(id, entry)
    manifestByPath.set(fullPath.toLowerCase(), entry)
  })

  // 4. Cover image extraction
  let coverUrl: string | undefined
  let coverItem: ManifestItem | undefined

  // EPUB 3 cover-image property
  for (const item of manifest.values()) {
    if (item.properties.split(/\s+/).includes('cover-image')) {
      coverItem = item
      break
    }
  }
  // EPUB 2 <meta name="cover" content="id" />
  if (!coverItem) {
    const coverMeta = opfDoc.querySelector('meta[name="cover"]')
    const coverId = coverMeta?.getAttribute('content')
    if (coverId && manifest.has(coverId)) {
      coverItem = manifest.get(coverId)
    }
  }
  // Fallback: item with "cover" in id or href that is an image
  if (!coverItem) {
    for (const item of manifest.values()) {
      if (
        item.mediaType.startsWith('image/') &&
        /cover/i.test(`${item.id} ${item.href}`)
      ) {
        coverItem = item
        break
      }
    }
  }
  if (coverItem) {
    const zipCover = findZipEntry(zip, coverItem.fullPath)
    if (zipCover) {
      coverUrl = await fileToDataUrl(zipCover, coverItem.mediaType || mimeFromName(coverItem.fullPath))
    }
  }
  if (!coverUrl) {
    const palette = [
      ['#2d5a4c', '#19352d'],
      ['#7c4d3a', '#4a2c20'],
      ['#364f6b', '#1e2f42'],
      ['#5c4b7d', '#34284a'],
      ['#8a6330', '#543b1a'],
    ]
    const pick = palette[rawTitle.length % palette.length]
    coverUrl = generateCoverDataUrl(rawTitle, author, pick[0], pick[1])
  }

  // 5. Spine order
  const spineRefs: ManifestItem[] = []
  opfDoc.querySelectorAll('spine > itemref').forEach((ref) => {
    const idref = ref.getAttribute('idref')
    const linear = ref.getAttribute('linear')
    if (linear === 'no') return
    if (idref && manifest.has(idref)) {
      const item = manifest.get(idref)!
      if (
        item.mediaType.includes('html') ||
        item.mediaType.includes('xml') ||
        /\.(x?html?|xml)$/i.test(item.href)
      ) {
        spineRefs.push(item)
      }
    }
  })

  if (!spineRefs.length) {
    throw new Error('No readable chapters were found inside this EPUB.')
  }

  // 6. Image data-URL cache (inline so IndexedDB persistence survives reloads!)
  const imageCache = new Map<string, string>()
  async function resolveImageUrl(chapterDir: string, src: string): Promise<string | null> {
    if (!src || src.startsWith('data:') || src.startsWith('http://') || src.startsWith('https://')) {
      return src || null
    }
    const target = normalizePath(chapterDir, src)
    const key = target.toLowerCase()
    if (imageCache.has(key)) return imageCache.get(key)!
    const entry = findZipEntry(zip, target)
    if (!entry) return null
    const mItem = manifestByPath.get(key)
    const dataUrl = await fileToDataUrl(entry, mItem?.mediaType || mimeFromName(target))
    imageCache.set(key, dataUrl)
    return dataUrl
  }

  // 7. Parse chapters
  const chapters: BookChapter[] = []
  const pathToChapterIdx = new Map<string, number>()

  for (let i = 0; i < spineRefs.length; i++) {
    const ref = spineRefs[i]
    const entry = findZipEntry(zip, ref.fullPath)
    if (!entry) continue

    const rawHtml = await entry.async('text')
    const doc = new DOMParser().parseFromString(rawHtml, 'text/html')
    const body = doc.body
    if (!body) continue

    sanitizeElement(body)

    const chapterDir = getDirName(ref.fullPath)

    // Convert <img> and SVG <image> sources to data URLs
    const imgs = Array.from(body.querySelectorAll('img'))
    for (const img of imgs) {
      const src = img.getAttribute('src')
      if (src) {
        const resolved = await resolveImageUrl(chapterDir, src)
        if (resolved) img.setAttribute('src', resolved)
        else img.remove()
      }
      img.setAttribute('loading', 'lazy')
    }

    const svgImgs = Array.from(body.querySelectorAll('image'))
    for (const simg of svgImgs) {
      const href = simg.getAttribute('href') || simg.getAttribute('xlink:href')
      if (href) {
        const resolved = await resolveImageUrl(chapterDir, href)
        if (resolved) simg.setAttribute('href', resolved)
      }
    }

    // Keep text-heavy or image-bearing chapters
    const plainText = (body.textContent ?? '').replace(/\s+/g, ' ').trim()
    const hasImages = body.querySelector('img, svg') !== null
    if (!plainText && !hasImages) continue

    const heading =
      body.querySelector('h1, h2, h3')?.textContent?.replace(/\s+/g, ' ').trim() ||
      doc.querySelector('title')?.textContent?.trim() ||
      `Chapter ${chapters.length + 1}`

    // Limit absurdly long heading titles
    const cleanTitle = heading.length > 72 ? `${heading.slice(0, 69)}…` : heading

    const chapterIdx = chapters.length
    pathToChapterIdx.set(ref.fullPath.toLowerCase(), chapterIdx)

    chapters.push({
      id: `ch-${chapterIdx}`,
      title: cleanTitle,
      html: body.innerHTML,
      plainText,
      href: ref.fullPath,
    })
  }

  if (!chapters.length) {
    throw new Error('Could not extract readable text from this EPUB.')
  }

  // 8. Parse Table of Contents (EPUB 3 nav.xhtml or EPUB 2 toc.ncx)
  const toc: TocItem[] = []

  // Try EPUB 3 nav
  let navItem: ManifestItem | undefined
  for (const item of manifest.values()) {
    if (item.properties.split(/\s+/).includes('nav')) {
      navItem = item
      break
    }
  }
  if (navItem) {
    const navEntry = findZipEntry(zip, navItem.fullPath)
    if (navEntry) {
      const navText = await navEntry.async('text')
      const navDoc = new DOMParser().parseFromString(navText, 'text/html')
      const navDir = getDirName(navItem.fullPath)
      const tocNav =
        navDoc.querySelector('nav[epub\\:type="toc"], nav[role="doc-toc"]') ||
        navDoc.querySelector('nav')
      tocNav?.querySelectorAll('a[href]').forEach((a, idx) => {
        const label = a.textContent?.replace(/\s+/g, ' ').trim()
        const href = a.getAttribute('href') ?? ''
        if (!label || !href) return
        const target = normalizePath(navDir, href).toLowerCase()
        const chIdx = pathToChapterIdx.get(target)
        if (chIdx !== undefined) {
          toc.push({ id: `toc-${idx}`, label, chapterIndex: chIdx, href: target })
        }
      })
    }
  }

  // Fallback to EPUB 2 NCX
  if (!toc.length) {
    const spineTocId = opfDoc.querySelector('spine')?.getAttribute('toc')
    const ncxItem =
      (spineTocId && manifest.get(spineTocId)) ||
      Array.from(manifest.values()).find(
        (m) => m.mediaType.includes('ncx') || m.href.toLowerCase().endsWith('.ncx'),
      )
    if (ncxItem) {
      const ncxEntry = findZipEntry(zip, ncxItem.fullPath)
      if (ncxEntry) {
        const ncxXml = await ncxEntry.async('text')
        const ncxDoc = getXmlDoc(ncxXml)
        const ncxDir = getDirName(ncxItem.fullPath)
        ncxDoc.querySelectorAll('navPoint').forEach((np, idx) => {
          const label = np.querySelector('navLabel > text')?.textContent?.trim()
          const src = np.querySelector('content')?.getAttribute('src') ?? ''
          if (!label || !src) return
          const target = normalizePath(ncxDir, src).toLowerCase()
          const chIdx = pathToChapterIdx.get(target)
          if (chIdx !== undefined) {
            toc.push({ id: `toc-${idx}`, label, chapterIndex: chIdx, href: target })
          }
        })
      }
    }
  }

  // Final TOC fallback from chapters
  if (!toc.length) {
    chapters.forEach((ch, idx) => {
      toc.push({
        id: `toc-${idx}`,
        label: ch.title,
        chapterIndex: idx,
        href: ch.href,
      })
    })
  } else {
    // Also adopt better TOC titles onto chapters that got generic titles
    for (const item of toc) {
      const ch = chapters[item.chapterIndex]
      if (ch && /^Chapter \d+$/.test(ch.title) && item.label) {
        ch.title = item.label
      }
    }
  }

  return {
    meta: {
      id: `epub-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title: rawTitle,
      author,
      format: 'epub',
      coverUrl,
      addedAt: Date.now(),
      lastOpenedAt: Date.now(),
      totalUnits: chapters.length,
      progressUnit: 0,
      progressRatio: 0,
      scrollPercent: 0,
      fileSize: file.size,
      language,
      description,
    },
    chapters,
    toc,
  }
}
