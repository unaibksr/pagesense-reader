import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Headphones,
  List,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import type {
  BookChapter,
  BookHighlight,
  BookMeta,
  CefrLevel,
  ReaderSettings,
  SavedWord,
  TocItem,
  WordDefinitionResult,
} from '../types'
import { isLensWord, lookupWordInContext, stopSpeaking } from '../lib/contextDictionary'
import {
  openPdfDocument,
  renderPdfPageToCanvas,
  type OpenedPdf,
  type PdfDocumentProxy,
  type PdfWordSpan,
} from '../lib/pdfHelper'
import { estimateReadingMinutes, recordReadingSeconds, recordWordLookup } from '../lib/readingStats'
import { buildSampleBook } from '../lib/sampleBooks'
import { getBookContent } from '../lib/storage'
import { WordDefinitionSheet } from './WordDefinitionSheet'
import { TocDrawer } from './TocDrawer'
import { ReaderSettingsSheet } from './SettingsSheet'

interface ReaderViewProps {
  book: BookMeta
  settings: ReaderSettings
  savedWords: SavedWord[]
  highlights: BookHighlight[]
  onBack: () => void
  onUpdateBookProgress: (next: BookMeta) => void
  onUpdateSettings: (next: ReaderSettings) => void
  onSaveWord: (word: SavedWord) => void
  onRemoveSavedWord: (id: string) => void
  onAddHighlight: (hl: BookHighlight) => void
  onDeleteHighlight: (id: string) => void
  onOpenFullSettings: () => void
  onToast: (message: string) => void
}

function prepareInteractiveChapterHtml(
  rawHtml: string,
  savedWordSet: Set<string>,
  highlightWordMap: Map<string, BookHighlight['color']>,
  markSaved: boolean,
  lensActive: boolean,
): string {
  const parser = new DOMParser()
  const doc = parser.parseFromString(`<div>${rawHtml}</div>`, 'text/html')
  const root = doc.body.firstElementChild
  if (!root) return rawHtml

  // Mark readable block paragraphs with data-pidx for Read Aloud highlighting
  const blocks = Array.from(root.querySelectorAll('h1, h2, h3, p, blockquote, li'))
  blocks.forEach((b, idx) => {
    if ((b.textContent ?? '').trim().length > 0 && !b.closest('blockquote > p')) {
      b.setAttribute('data-pidx', String(idx))
    }
  })

  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const textNodes: Text[] = []
  let current = walker.nextNode()
  while (current) {
    const parentTag = current.parentElement?.tagName.toLowerCase() ?? ''
    if (
      current.nodeValue &&
      current.nodeValue.trim().length > 0 &&
      !['script', 'style', 'code', 'pre'].includes(parentTag)
    ) {
      textNodes.push(current as Text)
    }
    current = walker.nextNode()
  }

  const wordRegex = /[A-Za-zÀ-ÖØ-öø-ÿ]+(?:['’\-][A-Za-zÀ-ÖØ-öø-ÿ]+)*/g

  for (const textNode of textNodes) {
    const text = textNode.nodeValue ?? ''
    wordRegex.lastIndex = 0
    if (!wordRegex.test(text)) continue
    wordRegex.lastIndex = 0

    const frag = doc.createDocumentFragment()
    let lastIndex = 0
    let match: RegExpExecArray | null

    while ((match = wordRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        frag.appendChild(doc.createTextNode(text.slice(lastIndex, match.index)))
      }
      const token = match[0]
      const clean = token.replace(/^['’\-]+|['’\-]+$/g, '').toLowerCase()
      const span = doc.createElement('span')
      const classes = ['r-word']
      const hlColor = highlightWordMap.get(clean)
      if (hlColor) {
        classes.push(`r-word-hl-${hlColor}`)
      } else if (markSaved && savedWordSet.has(clean)) {
        classes.push('r-word-saved')
      } else if (lensActive && isLensWord(clean)) {
        classes.push('r-word-lens')
      }
      span.className = classes.join(' ')
      span.setAttribute('data-word', clean)
      span.textContent = token
      frag.appendChild(span)
      lastIndex = match.index + token.length
    }

    if (lastIndex < text.length) {
      frag.appendChild(doc.createTextNode(text.slice(lastIndex)))
    }
    textNode.parentNode?.replaceChild(frag, textNode)
  }

  return root.innerHTML
}

function extractParagraphsFromHtml(rawHtml: string): string[] {
  const parser = new DOMParser()
  const doc = parser.parseFromString(`<div>${rawHtml}</div>`, 'text/html')
  const root = doc.body.firstElementChild
  if (!root) return []
  const blocks = Array.from(root.querySelectorAll('h1, h2, h3, p, blockquote, li'))
  return blocks
    .filter((b) => !b.closest('blockquote > p'))
    .map((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

function extractSentenceFromElement(wordEl: HTMLElement): string {
  const block = wordEl.closest('p, blockquote, li, h1, h2, h3, h4, h5, h6, td, div')
  if (!block) return wordEl.textContent ?? ''

  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
  let fullText = ''
  let wordStart = -1
  let wordEnd = -1

  let node = walker.nextNode()
  while (node) {
    const val = node.nodeValue ?? ''
    if (wordEl.contains(node) && wordStart === -1) {
      wordStart = fullText.length
      wordEnd = fullText.length + val.length
    }
    fullText += val
    node = walker.nextNode()
  }

  if (wordStart === -1) return fullText.replace(/\s+/g, ' ').trim().slice(0, 260)

  let start = wordStart
  while (start > 0) {
    const ch = fullText[start - 1]
    if (/[.!?]/.test(ch) && (start >= fullText.length || /\s|["”'’]/.test(fullText[start]))) {
      break
    }
    if (ch === '\n') break
    start--
    if (wordStart - start > 240) break
  }

  let end = wordEnd
  while (end < fullText.length) {
    const ch = fullText[end]
    if (/[.!?]/.test(ch)) {
      end++
      if (end < fullText.length && /["”'’]/.test(fullText[end])) end++
      break
    }
    if (ch === '\n') break
    end++
    if (end - wordEnd > 260) break
  }

  return fullText
    .slice(start, end)
    .replace(/\s+/g, ' ')
    .replace(/^["“\s]+/, '')
    .trim()
}

export function ReaderView({
  book,
  settings,
  savedWords,
  highlights,
  onBack,
  onUpdateBookProgress,
  onUpdateSettings,
  onSaveWord,
  onRemoveSavedWord,
  onAddHighlight,
  onDeleteHighlight,
  onOpenFullSettings,
  onToast,
}: ReaderViewProps) {
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  // EPUB/TXT state
  const [chapters, setChapters] = useState<BookChapter[]>([])
  const [toc, setToc] = useState<TocItem[]>([])
  const [chapterIndex, setChapterIndex] = useState(() =>
    book.format === 'pdf'
      ? 0
      : Math.min(Math.max(0, book.progressUnit), Math.max(0, book.totalUnits - 1)),
  )

  // Paginated sub-page state
  const [subPage, setSubPage] = useState(0)
  const [subPageCount, setSubPageCount] = useState(1)
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth)

  // PDF state
  const [pdfDoc, setPdfDoc] = useState<PdfDocumentProxy | null>(null)
  const [pdfPage, setPdfPage] = useState(() =>
    book.format === 'pdf'
      ? Math.max(1, Math.min(book.progressUnit || 1, book.totalUnits || 1))
      : 1,
  )
  const [pdfZoom, setPdfZoom] = useState(1)
  const [pdfSize, setPdfSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 })
  const [pdfWords, setPdfWords] = useState<PdfWordSpan[]>([])
  const [pdfRendering, setPdfRendering] = useState(false)

  // UI chrome state
  const [chromeVisible, setChromeVisible] = useState(true)
  const [showToc, setShowToc] = useState(false)
  const [showAppearance, setShowAppearance] = useState(false)
  const [tipDismissed, setTipDismissed] = useState(false)
  const [lensActive, setLensActive] = useState(false)

  // Read Aloud state
  const [audioBarOpen, setAudioBarOpen] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [speakIdx, setSpeakIdx] = useState(0)
  const [speakRate, setSpeakRate] = useState<0.75 | 0.95 | 1.2>(0.95)
  const speakingAbortRef = useRef(false)

  // Selected word lookup state
  const [activeWordEl, setActiveWordEl] = useState<HTMLElement | null>(null)
  const [activePdfWordId, setActivePdfWordId] = useState<string | null>(null)
  const [selectedWord, setSelectedWord] = useState<{
    word: string
    cleanWord: string
    sentence: string
  } | null>(null)
  const [lookupLevel, setLookupLevel] = useState<CefrLevel>(settings.targetCefr)
  const [definition, setDefinition] = useState<WordDefinitionResult | null>(null)
  const [defLoading, setDefLoading] = useState(false)

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const proseRef = useRef<HTMLDivElement | null>(null)
  const pagedTrackRef = useRef<HTMLDivElement | null>(null)
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const pdfWrapRef = useRef<HTMLDivElement | null>(null)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  const lookupTokenRef = useRef(0)

  // Track real reading time every 15s while reader is mounted
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        recordReadingSeconds(15)
      }
    }, 15000)
    return () => window.clearInterval(id)
  }, [])

  // Stop speech when leaving reader
  useEffect(() => {
    return () => {
      speakingAbortRef.current = true
      stopSpeaking()
    }
  }, [])

  // Keep lookupLevel in sync with default settings when sheet closed
  useEffect(() => {
    if (!selectedWord) setLookupLevel(settings.targetCefr)
  }, [settings.targetCefr, selectedWord])

  // Load book content from IndexedDB
  useEffect(() => {
    let cancelled = false
    let openedPdf: OpenedPdf | null = null

    async function load() {
      setLoading(true)
      setLoadError(null)
      try {
        let content = null
        try {
          content = await getBookContent(book.id)
        } catch {
          content = null
        }
        if (!content && book.isSample) {
          const sample = buildSampleBook()
          content = { id: sample.meta.id, chapters: sample.chapters, toc: sample.toc }
        }
        if (!content) {
          throw new Error('Book data could not be found in local storage.')
        }
        if (book.format === 'pdf') {
          if (!content.pdfData) throw new Error('Missing PDF binary data.')
          openedPdf = await openPdfDocument(content.pdfData)
          if (cancelled) {
            openedPdf.destroy().catch(() => {})
            return
          }
          setPdfDoc(openedPdf.doc)
        } else {
          if (cancelled) return
          setChapters(content.chapters ?? [])
          setToc(content.toc ?? [])
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to open book.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
      if (openedPdf) openedPdf.destroy().catch(() => {})
    }
  }, [book.id, book.format])

  // Resize tracking for paginated mode & PDF fit-to-width
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // Render PDF page when page/zoom/width changes
  useEffect(() => {
    if (book.format !== 'pdf' || !pdfDoc || !pdfCanvasRef.current) return
    let cancelled = false
    setPdfRendering(true)
    setActivePdfWordId(null)

    const containerW = pdfWrapRef.current?.clientWidth || Math.min(viewportWidth, 760)
    renderPdfPageToCanvas(pdfDoc, pdfPage, pdfCanvasRef.current, Math.min(containerW, 780), pdfZoom)
      .then((res) => {
        if (cancelled) return
        setPdfSize({ width: res.width, height: res.height })
        setPdfWords(res.wordSpans)
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setPdfRendering(false)
      })

    return () => {
      cancelled = true
    }
  }, [book.format, pdfDoc, pdfPage, pdfZoom, viewportWidth])

  // Save reading progress
  const persistProgress = useCallback(
    (unit: number, scrollPct = 0) => {
      const total = Math.max(
        1,
        book.format === 'pdf' ? book.totalUnits : chapters.length || book.totalUnits,
      )
      const ratio =
        book.format === 'pdf'
          ? Math.min(1, unit / total)
          : Math.min(1, (unit + Math.min(1, scrollPct)) / total)

      onUpdateBookProgress({
        ...book,
        lastOpenedAt: Date.now(),
        progressUnit: unit,
        progressRatio: ratio,
        scrollPercent: scrollPct,
      })
    },
    [book, chapters.length, onUpdateBookProgress],
  )

  useEffect(() => {
    if (loading) return
    if (book.format === 'pdf') {
      persistProgress(pdfPage, 0)
    } else if (chapters.length > 0) {
      persistProgress(chapterIndex, 0)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterIndex, pdfPage, loading])

  // Prepare interactive HTML & paragraphs for current chapter
  const savedWordSet = useMemo(
    () => new Set(savedWords.map((w) => w.word.toLowerCase())),
    [savedWords],
  )

  const chapterHighlightMap = useMemo(() => {
    const map = new Map<string, BookHighlight['color']>()
    for (const h of highlights) {
      if (h.unitIndex === chapterIndex) {
        map.set(h.word.toLowerCase(), h.color)
      }
    }
    return map
  }, [highlights, chapterIndex])

  const currentChapter = chapters[chapterIndex]
  const interactiveHtml = useMemo(() => {
    if (!currentChapter) return ''
    return prepareInteractiveChapterHtml(
      currentChapter.html,
      savedWordSet,
      chapterHighlightMap,
      settings.highlightActiveSentence,
      lensActive,
    )
  }, [currentChapter, savedWordSet, chapterHighlightMap, settings.highlightActiveSentence, lensActive])

  const chapterParagraphs = useMemo(
    () => (currentChapter ? extractParagraphsFromHtml(currentChapter.html) : []),
    [currentChapter],
  )

  const readingMinutes = useMemo(
    () => (currentChapter ? estimateReadingMinutes(currentChapter.plainText) : 0),
    [currentChapter],
  )

  // Highlight active Read Aloud paragraph in DOM
  useEffect(() => {
    const root = proseRef.current
    if (!root) return
    root.querySelectorAll('.r-para-speaking').forEach((el) => el.classList.remove('r-para-speaking'))
    if (audioBarOpen && isSpeaking) {
      const target = root.querySelector(`[data-pidx="${speakIdx}"]`) as HTMLElement | null
      if (target) {
        target.classList.add('r-para-speaking')
        target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }
  }, [audioBarOpen, isSpeaking, speakIdx, interactiveHtml])

  // Stop speech when chapter changes
  useEffect(() => {
    speakingAbortRef.current = true
    stopSpeaking()
    setIsSpeaking(false)
    setSpeakIdx(0)
  }, [chapterIndex])

  const speakFromIndex = useCallback(
    (startIndex: number) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        onToast('Read Aloud is not supported in this browser.')
        return
      }
      if (!chapterParagraphs.length) return
      const safeIdx = Math.max(0, Math.min(startIndex, chapterParagraphs.length - 1))
      speakingAbortRef.current = false
      stopSpeaking()
      setSpeakIdx(safeIdx)
      setIsSpeaking(true)

      const utter = new SpeechSynthesisUtterance(chapterParagraphs[safeIdx])
      utter.lang = 'en-US'
      utter.rate = speakRate
      utter.onend = () => {
        if (speakingAbortRef.current) return
        if (safeIdx + 1 < chapterParagraphs.length) {
          speakFromIndex(safeIdx + 1)
        } else {
          setIsSpeaking(false)
        }
      }
      utter.onerror = () => {
        setIsSpeaking(false)
      }
      window.speechSynthesis.speak(utter)
    },
    [chapterParagraphs, onToast, speakRate],
  )

  const togglePlayPause = useCallback(() => {
    if (isSpeaking) {
      speakingAbortRef.current = true
      stopSpeaking()
      setIsSpeaking(false)
    } else {
      speakFromIndex(speakIdx)
    }
  }, [isSpeaking, speakFromIndex, speakIdx])

  // Calculate page count in paginated mode
  useEffect(() => {
    if (book.format === 'pdf' || settings.readingMode !== 'paginated') return
    const timer = window.setTimeout(() => {
      const track = pagedTrackRef.current
      if (!track) return
      const colWidth = Math.max(240, track.parentElement?.clientWidth || viewportWidth)
      const count = Math.max(1, Math.round(track.scrollWidth / colWidth))
      setSubPageCount(count)
      setSubPage((p) => Math.min(p, count - 1))
    }, 60)
    return () => window.clearTimeout(timer)
  }, [
    interactiveHtml,
    settings.fontSize,
    settings.lineHeight,
    settings.font,
    settings.readingMode,
    viewportWidth,
    book.format,
  ])

  // Clear previous active word highlight class
  useEffect(() => {
    return () => {
      activeWordEl?.classList.remove('r-word-active')
    }
  }, [activeWordEl])

  const runLookup = useCallback(
    async (word: string, cleanWord: string, sentence: string, level: CefrLevel) => {
      const token = ++lookupTokenRef.current
      setDefLoading(true)
      try {
        const res = await lookupWordInContext({
          word,
          cleanWord,
          sentence,
          bookTitle: book.title,
          targetLevel: level,
          dictionaryMode: settings.dictionaryMode,
          aiConfig: settings.aiConfig,
        })
        if (lookupTokenRef.current === token) {
          setDefinition(res)
        }
      } finally {
        if (lookupTokenRef.current === token) {
          setDefLoading(false)
        }
      }
    },
    [book.title, settings.aiConfig, settings.dictionaryMode],
  )

  const openWordLookup = useCallback(
    (word: string, cleanWord: string, sentence: string) => {
      setTipDismissed(true)
      recordWordLookup()
      const level = settings.targetCefr
      setLookupLevel(level)
      setSelectedWord({ word, cleanWord, sentence })
      setDefinition(null)
      runLookup(word, cleanWord, sentence, level)
    },
    [runLookup, settings.targetCefr],
  )

  const handleCloseSheet = useCallback(() => {
    activeWordEl?.classList.remove('r-word-active')
    setActiveWordEl(null)
    setActivePdfWordId(null)
    setSelectedWord(null)
    setDefinition(null)
  }, [activeWordEl])

  const goPrevChapter = useCallback(() => {
    if (chapterIndex > 0) {
      setChapterIndex((i) => i - 1)
      setSubPage(0)
      scrollRef.current?.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [chapterIndex])

  const goNextChapter = useCallback(() => {
    if (chapterIndex < chapters.length - 1) {
      setChapterIndex((i) => i + 1)
      setSubPage(0)
      scrollRef.current?.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [chapterIndex, chapters.length])

  const goPrevPage = useCallback(() => {
    if (subPage > 0) {
      setSubPage((p) => p - 1)
    } else if (chapterIndex > 0) {
      setChapterIndex((i) => i - 1)
      setSubPage(0)
    }
  }, [chapterIndex, subPage])

  const goNextPage = useCallback(() => {
    if (subPage < subPageCount - 1) {
      setSubPage((p) => p + 1)
    } else if (chapterIndex < chapters.length - 1) {
      setChapterIndex((i) => i + 1)
      setSubPage(0)
    }
  }, [chapterIndex, chapters.length, subPage, subPageCount])

  // Keyboard shortcuts for desktop comfort
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'Escape') {
        if (selectedWord) handleCloseSheet()
        else if (showToc) setShowToc(false)
        else if (showAppearance) setShowAppearance(false)
      } else if (e.key === 'ArrowRight') {
        if (book.format === 'pdf') setPdfPage((p) => Math.min(book.totalUnits, p + 1))
        else if (settings.readingMode === 'paginated') goNextPage()
        else goNextChapter()
      } else if (e.key === 'ArrowLeft') {
        if (book.format === 'pdf') setPdfPage((p) => Math.max(1, p - 1))
        else if (settings.readingMode === 'paginated') goPrevPage()
        else goPrevChapter()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    book.format,
    book.totalUnits,
    goNextChapter,
    goNextPage,
    goPrevChapter,
    goPrevPage,
    handleCloseSheet,
    selectedWord,
    settings.readingMode,
    showAppearance,
    showToc,
  ])

  const handleProseClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    const wordEl = target.closest('.r-word') as HTMLElement | null

    if (wordEl) {
      e.stopPropagation()
      const raw = wordEl.textContent?.trim() ?? ''
      const clean = (wordEl.dataset.word || raw).replace(/^['’\-]+|['’\-]+$/g, '').toLowerCase()
      if (!clean) return

      activeWordEl?.classList.remove('r-word-active')
      wordEl.classList.add('r-word-active')
      setActiveWordEl(wordEl)

      const sentence = extractSentenceFromElement(wordEl)
      openWordLookup(raw, clean, sentence)
      return
    }

    if (settings.readingMode === 'paginated') {
      const rect = e.currentTarget.getBoundingClientRect()
      const xRatio = (e.clientX - rect.left) / rect.width
      if (xRatio < 0.22) {
        goPrevPage()
        return
      }
      if (xRatio > 0.78) {
        goNextPage()
        return
      }
    }

    setChromeVisible((v) => !v)
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    if (settings.readingMode !== 'paginated' || book.format === 'pdf') return
    const t = e.touches[0]
    touchStartRef.current = { x: t.clientX, y: t.clientY }
  }

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || settings.readingMode !== 'paginated' || book.format === 'pdf') return
    const t = e.changedTouches[0]
    const dx = t.clientX - touchStartRef.current.x
    const dy = t.clientY - touchStartRef.current.y
    touchStartRef.current = null
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) goNextPage()
      else goPrevPage()
    }
  }

  const currentUnit = book.format === 'pdf' ? pdfPage : chapterIndex
  const totalUnits = Math.max(
    1,
    book.format === 'pdf' ? book.totalUnits : chapters.length || book.totalUnits,
  )
  const overallPercent = Math.round(
    book.format === 'pdf'
      ? (pdfPage / totalUnits) * 100
      : ((chapterIndex +
          (settings.readingMode === 'paginated'
            ? (subPage + 1) / Math.max(1, subPageCount)
            : 0.5)) /
          totalUnits) *
          100,
  )

  const matchingSaved = selectedWord
    ? savedWords.find(
        (w) =>
          w.word.toLowerCase() === selectedWord.cleanWord.toLowerCase() &&
          w.bookId === book.id,
      )
    : undefined

  const existingHighlight = selectedWord
    ? highlights.find(
        (h) =>
          h.word.toLowerCase() === selectedWord.cleanWord.toLowerCase() &&
          h.unitIndex === currentUnit,
      )
    : undefined

  const handleToggleSaveCurrent = () => {
    if (!selectedWord || !definition) return
    if (matchingSaved) {
      onRemoveSavedWord(matchingSaved.id)
      onToast(`Removed "${selectedWord.cleanWord}" from Words`)
      return
    }
    onSaveWord({
      id: `word-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      word: selectedWord.cleanWord,
      lemma: definition.lemma,
      phonetic: definition.phonetic,
      partOfSpeech: definition.partOfSpeech,
      cefrLevel: definition.cefrLevel,
      meaning: definition.meaning,
      simpleSynonyms: definition.simpleSynonyms,
      exampleInContext: definition.exampleInContext,
      whyHere: definition.whyHere,
      sentence: selectedWord.sentence,
      bookId: book.id,
      bookTitle: book.title,
      unitIndex: currentUnit,
      savedAt: Date.now(),
      mastered: false,
      reviewCount: 0,
    })
    onToast(`Saved "${selectedWord.cleanWord}" to Words`)
  }

  const handleHighlightCurrent = (color: BookHighlight['color']) => {
    if (!selectedWord || !definition) return
    if (existingHighlight) {
      onDeleteHighlight(existingHighlight.id)
    }
    onAddHighlight({
      id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      bookId: book.id,
      unitIndex: currentUnit,
      word: selectedWord.cleanWord,
      sentence: selectedWord.sentence,
      meaning: definition.meaning,
      cefrLevel: definition.cefrLevel,
      color,
      createdAt: Date.now(),
    })
    if (activeWordEl) {
      activeWordEl.classList.remove('r-word-hl-amber', 'r-word-hl-sage', 'r-word-hl-sky', 'r-word-hl-rose')
      activeWordEl.classList.add(`r-word-hl-${color}`)
    }
    onToast(`Marked "${selectedWord.cleanWord}"`)
  }

  const handleRemoveHighlightCurrent = () => {
    if (!existingHighlight) return
    onDeleteHighlight(existingHighlight.id)
    activeWordEl?.classList.remove('r-word-hl-amber', 'r-word-hl-sage', 'r-word-hl-sky', 'r-word-hl-rose')
    onToast('Highlight cleared')
  }

  const fontClass = `reader-font-${settings.font}`

  return (
    <div
      data-reader-theme={settings.theme}
      className="fixed inset-0 z-40 flex flex-col bg-[var(--reader-bg)] text-[var(--reader-ink)] transition-colors duration-200"
    >
      {/* Always-visible ultra-thin reading progress line */}
      <div className="fixed left-0 right-0 top-0 z-40 h-[2.5px] bg-transparent pointer-events-none">
        <div
          className="h-full bg-[var(--sheet-accent)] transition-all duration-300"
          style={{ width: `${Math.min(100, Math.max(2, overallPercent))}%` }}
        />
      </div>

      {/* Top Bar */}
      <header
        className={`fixed left-0 right-0 top-0 z-30 flex items-center justify-between border-b border-[var(--reader-border)] bg-[var(--reader-chrome)] px-2 pt-safe pb-2 backdrop-blur-md transition-transform duration-200 ${
          chromeVisible ? 'translate-y-0' : '-translate-y-full'
        }`}
      >
        <button
          type="button"
          onClick={onBack}
          className="flex h-10 items-center gap-0.5 rounded-full px-2 text-[14px] font-medium hover:bg-black/5 active:scale-95"
          aria-label="Back to library"
        >
          <ChevronLeft className="h-5 w-5" />
          <span className="hidden sm:inline">Library</span>
        </button>

        <div className="min-w-0 flex-1 px-1.5 text-center">
          <p className="truncate text-[13.5px] font-semibold leading-tight">
            {book.title}
          </p>
          <p className="truncate text-[11px] text-[var(--reader-muted)]">
            {book.format === 'pdf'
              ? `Page ${pdfPage} of ${totalUnits}`
              : `${currentChapter?.title || `Chapter ${chapterIndex + 1}`}${readingMinutes ? ` · ~${readingMinutes} min` : ''}`}
          </p>
        </div>

        <div className="flex items-center gap-0.5">
          {book.format !== 'pdf' && (
            <>
              <button
                type="button"
                onClick={() => {
                  const next = !lensActive
                  setLensActive(next)
                  onToast(
                    next
                      ? 'Smart Lens ON: tricky words underlined'
                      : 'Smart Lens OFF',
                  )
                }}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition active:scale-90 ${
                  lensActive
                    ? 'bg-[#fcf1dd] text-[#b87718]'
                    : 'hover:bg-black/5'
                }`}
                title="Highlight tricky & multi-meaning words"
                aria-label="Smart word lens"
              >
                <Sparkles className="h-[18px] w-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (audioBarOpen) {
                    speakingAbortRef.current = true
                    stopSpeaking()
                    setIsSpeaking(false)
                    setAudioBarOpen(false)
                  } else {
                    setAudioBarOpen(true)
                    speakFromIndex(speakIdx)
                  }
                }}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition active:scale-90 ${
                  audioBarOpen
                    ? 'bg-[var(--sheet-accent-soft)] text-[var(--sheet-accent)]'
                    : 'hover:bg-black/5'
                }`}
                title="Read chapter aloud"
                aria-label="Read aloud"
              >
                <Headphones className="h-[18px] w-[18px]" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setShowToc(true)}
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 active:scale-90"
            aria-label="Table of contents"
          >
            <List className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => setShowAppearance(true)}
            className="flex h-9 w-9 items-center justify-center rounded-full font-['Literata',Georgia,serif] text-[14.5px] font-bold hover:bg-black/5 active:scale-90"
            aria-label="Reading settings"
          >
            Aa
          </button>
        </div>
      </header>

      {/* Tap Hint Pill */}
      {settings.showTapHint && !tipDismissed && !loading && !loadError && !audioBarOpen && (
        <div
          className={`fixed left-1/2 z-20 -translate-x-1/2 transition-all duration-200 ${
            chromeVisible ? 'top-[calc(64px+var(--safe-top))]' : 'top-[calc(14px+var(--safe-top))]'
          }`}
        >
          <button
            type="button"
            onClick={() => setTipDismissed(true)}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--reader-border)] bg-[var(--reader-chrome)] px-3.5 py-1.5 text-[11.5px] font-semibold text-[var(--reader-ink)] shadow-sm backdrop-blur-md"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#c98a2e]" />
            Tap any word for its {settings.targetCefr} meaning in context
          </button>
        </div>
      )}

      {/* Main Content Area */}
      {loading ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-[var(--reader-muted)]">
          <Loader2 className="h-7 w-7 animate-spin text-[#2d5a4c]" />
          <p className="text-[14px] font-medium">Opening book…</p>
        </div>
      ) : loadError ? (
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <p className="text-[16px] font-bold">Could not open book</p>
          <p className="mt-1.5 text-[13.5px] text-[var(--reader-muted)]">{loadError}</p>
          <button
            type="button"
            onClick={onBack}
            className="mt-5 rounded-full bg-[#2d5a4c] px-5 py-2.5 text-[13.5px] font-semibold text-white"
          >
            Back to Library
          </button>
        </div>
      ) : book.format === 'pdf' ? (
        /* PDF Reader */
        <div
          ref={pdfWrapRef}
          className="flex-1 overflow-auto pt-[calc(62px+var(--safe-top))] pb-[calc(86px+var(--safe-bottom))] px-2"
          onClick={(e) => {
            if (!(e.target as HTMLElement).closest('.r-word')) {
              setChromeVisible((v) => !v)
            }
          }}
        >
          <div className="mx-auto flex flex-col items-center">
            <div className="mb-2 flex items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setPdfZoom((z) => Math.max(0.8, Number((z - 0.15).toFixed(2))))
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--reader-border)] bg-[var(--reader-chrome)]"
                aria-label="Zoom out"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setPdfZoom(1)
                }}
                className="rounded-full border border-[var(--reader-border)] bg-[var(--reader-chrome)] px-2.5 py-1 text-[11.5px] font-semibold tabular-nums"
              >
                {Math.round(pdfZoom * 100)}%
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setPdfZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--reader-border)] bg-[var(--reader-chrome)]"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              {pdfRendering && <Loader2 className="ml-1 h-4 w-4 animate-spin text-[#2d5a4c]" />}
            </div>

            <div
              className="relative overflow-hidden rounded-lg bg-white shadow-md"
              style={{
                width: pdfSize.width || '100%',
                height: pdfSize.height || 520,
              }}
            >
              <canvas ref={pdfCanvasRef} className="block" />
              <div className="pdf-text-layer">
                {pdfWords.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setActivePdfWordId(w.id)
                      openWordLookup(w.text, w.cleanWord, w.sentence)
                    }}
                    className={`r-word absolute cursor-pointer border-0 bg-transparent p-0 text-left ${
                      activePdfWordId === w.id ? 'r-word-active' : ''
                    }`}
                    style={{
                      left: `${w.left}px`,
                      top: `${w.top}px`,
                      width: `${w.width}px`,
                      height: `${Math.max(w.fontSize * 1.15, 16)}px`,
                    }}
                    aria-label={`Look up ${w.text}`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : settings.readingMode === 'paginated' ? (
        /* EPUB / Text Paginated Mode */
        <div
          className="relative flex-1 overflow-hidden pt-[calc(58px+var(--safe-top))] pb-[calc(66px+var(--safe-bottom))]"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div className="mx-auto h-full max-w-[700px] overflow-hidden">
            <div
              ref={pagedTrackRef}
              onClick={handleProseClick}
              className={`reader-prose ${fontClass} h-full transition-transform duration-200 ease-out`}
              style={{
                fontSize: `${settings.fontSize}px`,
                lineHeight: settings.lineHeight,
                columnWidth: `${Math.min(viewportWidth, 700)}px`,
                columnGap: '0px',
                columnFill: 'auto',
                width: `${Math.min(viewportWidth, 700)}px`,
                paddingLeft: `${settings.marginX}px`,
                paddingRight: `${settings.marginX}px`,
                paddingTop: '14px',
                boxSizing: 'border-box',
                transform: `translateX(-${subPage * Math.min(viewportWidth, 700)}px)`,
              }}
              dangerouslySetInnerHTML={{ __html: interactiveHtml }}
            />
          </div>
        </div>
      ) : (
        /* EPUB / Text Continuous Scroll Mode */
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto pt-[calc(68px+var(--safe-top))] pb-[calc(132px+var(--safe-bottom))]"
          onClick={handleProseClick}
        >
          <article
            ref={proseRef}
            className={`reader-prose ${fontClass} mx-auto max-w-[680px]`}
            style={{
              fontSize: `${settings.fontSize}px`,
              lineHeight: settings.lineHeight,
              paddingLeft: `${settings.marginX}px`,
              paddingRight: `${settings.marginX}px`,
              paddingTop: '16px',
            }}
            dangerouslySetInnerHTML={{ __html: interactiveHtml }}
          />

          {/* Chapter Navigation Footer */}
          <div
            className="mx-auto mt-10 flex max-w-[680px] items-center justify-between gap-3 border-t border-[var(--reader-border)] pt-6"
            style={{
              paddingLeft: `${settings.marginX}px`,
              paddingRight: `${settings.marginX}px`,
            }}
          >
            <button
              type="button"
              disabled={chapterIndex === 0}
              onClick={(e) => {
                e.stopPropagation()
                goPrevChapter()
              }}
              className="flex items-center gap-1 rounded-full border border-[var(--reader-border)] px-4 py-2 text-[13px] font-semibold disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" /> Previous
            </button>
            <span className="text-[12px] text-[var(--reader-muted)]">
              {chapterIndex + 1} / {chapters.length}
            </span>
            <button
              type="button"
              disabled={chapterIndex >= chapters.length - 1}
              onClick={(e) => {
                e.stopPropagation()
                goNextChapter()
              }}
              className="flex items-center gap-1 rounded-full bg-[#2d5a4c] px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-35"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Floating Read Aloud Audio Player */}
      {audioBarOpen && book.format !== 'pdf' && (
        <div
          className={`fixed left-1/2 z-30 flex w-[calc(100%-24px)] max-w-md -translate-x-1/2 items-center justify-between gap-2 rounded-2xl border border-[var(--sheet-border)] bg-[var(--sheet-bg)]/95 px-3 py-2 text-[var(--sheet-ink)] shadow-xl backdrop-blur-md transition-all duration-200 ${
            chromeVisible ? 'bottom-[calc(76px+var(--safe-bottom))]' : 'bottom-[calc(16px+var(--safe-bottom))]'
          }`}
        >
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => speakFromIndex(Math.max(0, speakIdx - 1))}
              className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--sheet-soft)]"
              aria-label="Previous paragraph"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={togglePlayPause}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2d5a4c] text-white shadow-sm active:scale-95"
              aria-label={isSpeaking ? 'Pause read aloud' : 'Play read aloud'}
            >
              {isSpeaking ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() =>
                speakFromIndex(Math.min(chapterParagraphs.length - 1, speakIdx + 1))
              }
              className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--sheet-soft)]"
              aria-label="Next paragraph"
            >
              <SkipForward className="h-4 w-4" />
            </button>
          </div>

          <div className="min-w-0 flex-1 text-center">
            <p className="text-[11px] font-semibold text-[var(--sheet-muted)] tabular-nums">
              Paragraph {Math.min(speakIdx + 1, Math.max(1, chapterParagraphs.length))} /{' '}
              {Math.max(1, chapterParagraphs.length)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              const next: 0.75 | 0.95 | 1.2 =
                speakRate === 0.75 ? 0.95 : speakRate === 0.95 ? 1.2 : 0.75
              setSpeakRate(next)
              if (isSpeaking) speakFromIndex(speakIdx)
            }}
            className="rounded-full bg-[var(--sheet-soft)] px-2.5 py-1 text-[11px] font-bold tabular-nums text-[var(--sheet-accent)]"
            title="Reading speed"
          >
            {speakRate}×
          </button>

          <button
            type="button"
            onClick={() => {
              speakingAbortRef.current = true
              stopSpeaking()
              setIsSpeaking(false)
              setAudioBarOpen(false)
            }}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--sheet-muted)] hover:bg-[var(--sheet-soft)]"
            aria-label="Close audio player"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Bottom Progress Bar */}
      <footer
        className={`fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--reader-border)] bg-[var(--reader-chrome)] px-4 pt-2.5 pb-safe backdrop-blur-md transition-transform duration-200 ${
          chromeVisible ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <button
            type="button"
            disabled={book.format === 'pdf' ? pdfPage <= 1 : chapterIndex === 0 && subPage === 0}
            onClick={() => {
              if (book.format === 'pdf') setPdfPage((p) => Math.max(1, p - 1))
              else if (settings.readingMode === 'paginated') goPrevPage()
              else goPrevChapter()
            }}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-black/5 disabled:opacity-30"
            aria-label="Previous"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="flex flex-1 flex-col gap-1">
            <input
              type="range"
              min={book.format === 'pdf' ? 1 : 0}
              max={book.format === 'pdf' ? totalUnits : Math.max(0, totalUnits - 1)}
              value={book.format === 'pdf' ? pdfPage : chapterIndex}
              onChange={(e) => {
                const val = Number(e.target.value)
                if (book.format === 'pdf') setPdfPage(val)
                else {
                  setChapterIndex(val)
                  setSubPage(0)
                  scrollRef.current?.scrollTo({ top: 0, behavior: 'instant' })
                }
              }}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-black/15 accent-[#2d5a4c]"
              aria-label="Reading progress"
            />
            <div className="flex items-center justify-between text-[11px] font-medium text-[var(--reader-muted)] tabular-nums">
              <span>
                {book.format === 'pdf'
                  ? `Page ${pdfPage} / ${totalUnits}`
                  : settings.readingMode === 'paginated'
                    ? `Ch. ${chapterIndex + 1} · p.${subPage + 1}/${subPageCount}`
                    : `Chapter ${chapterIndex + 1} of ${totalUnits}`}
              </span>
              <span>{Math.min(100, Math.max(1, overallPercent))}%</span>
            </div>
          </div>

          <button
            type="button"
            disabled={
              book.format === 'pdf'
                ? pdfPage >= totalUnits
                : chapterIndex >= totalUnits - 1 &&
                  (settings.readingMode !== 'paginated' || subPage >= subPageCount - 1)
            }
            onClick={() => {
              if (book.format === 'pdf') setPdfPage((p) => Math.min(totalUnits, p + 1))
              else if (settings.readingMode === 'paginated') goNextPage()
              else goNextChapter()
            }}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-black/5 disabled:opacity-30"
            aria-label="Next"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </footer>

      {/* Contextual Word Definition Bottom Sheet */}
      {selectedWord && (
        <WordDefinitionSheet
          word={selectedWord.word}
          sentence={selectedWord.sentence}
          loading={defLoading}
          definition={definition}
          targetLevel={lookupLevel}
          isSaved={Boolean(matchingSaved)}
          existingHighlightColor={existingHighlight?.color}
          onChangeLevel={(lvl) => {
            setLookupLevel(lvl)
            runLookup(selectedWord.word, selectedWord.cleanWord, selectedWord.sentence, lvl)
          }}
          onLookupSynonym={(syn) => {
            const clean = syn.toLowerCase().trim()
            if (!clean) return
            setSelectedWord({
              word: syn,
              cleanWord: clean,
              sentence: selectedWord.sentence,
            })
            setDefinition(null)
            runLookup(syn, clean, selectedWord.sentence, lookupLevel)
          }}
          onSaveWord={handleToggleSaveCurrent}
          onHighlightWord={handleHighlightCurrent}
          onRemoveHighlight={handleRemoveHighlightCurrent}
          onClose={handleCloseSheet}
        />
      )}

      {/* Table of Contents / Search / Highlights Drawer */}
      {showToc && (
        <TocDrawer
          title={book.title}
          format={book.format}
          toc={toc}
          chapters={chapters}
          currentUnit={currentUnit}
          totalUnits={totalUnits}
          highlights={highlights}
          onSelectUnit={(unit) => {
            if (book.format === 'pdf') setPdfPage(unit)
            else {
              setChapterIndex(unit)
              setSubPage(0)
              scrollRef.current?.scrollTo({ top: 0, behavior: 'instant' })
            }
          }}
          onDeleteHighlight={onDeleteHighlight}
          onClose={() => setShowToc(false)}
        />
      )}

      {/* Reader Appearance Sheet */}
      {showAppearance && (
        <ReaderSettingsSheet
          settings={settings}
          onChange={onUpdateSettings}
          onClose={() => setShowAppearance(false)}
          onOpenFullSettings={onOpenFullSettings}
        />
      )}
    </div>
  )
}
