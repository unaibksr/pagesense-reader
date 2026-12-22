import { useCallback, useEffect, useRef, useState } from 'react'
import { BottomNav, type MainTab } from './components/BottomNav'
import { LibraryView } from './components/LibraryView'
import { ReaderView } from './components/ReaderView'
import { SettingsPage } from './components/SettingsSheet'
import { VocabView } from './components/VocabView'
import { parseEpubFile } from './lib/epubParser'
import { parsePdfFile } from './lib/pdfHelper'
import { loadReadingStats, type ReadingStats } from './lib/readingStats'
import { buildSampleBook } from './lib/sampleBooks'
import {
  deleteBook,
  deleteHighlight,
  deleteSavedWord,
  getAllBooks,
  getAllSavedWords,
  getBookHighlights,
  loadSettings,
  saveBook,
  saveHighlight,
  saveSettings,
  saveWord,
  updateBookMeta,
} from './lib/storage'
import { parseTextFile } from './lib/textParser'
import type { BookHighlight, BookMeta, ReaderSettings, SavedWord } from './types'

const THEME_HEX: Record<ReaderSettings['theme'], string> = {
  paper: '#FAF7F2',
  sepia: '#F1E6D2',
  mist: '#EEF2F3',
  night: '#17191C',
  oled: '#000000',
}

export function App() {
  const [settings, setSettings] = useState<ReaderSettings>(() => loadSettings())
  const [activeTab, setActiveTab] = useState<MainTab>('library')
  const [books, setBooks] = useState<BookMeta[]>([])
  const [savedWords, setSavedWords] = useState<SavedWord[]>([])
  const [activeBook, setActiveBook] = useState<BookMeta | null>(null)
  const [activeHighlights, setActiveHighlights] = useState<BookHighlight[]>([])
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [stats, setStats] = useState<ReadingStats>(() => loadReadingStats())
  const [toast, setToast] = useState<string | null>(null)
  const [booted, setBooted] = useState(false)
  const toastTimerRef = useRef<number | null>(null)

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null)
    }, 2200)
  }, [])

  // Initial load & seed sample book on very first visit
  useEffect(() => {
    let cancelled = false
    async function init() {
      let existingBooks: BookMeta[] = []
      let words: SavedWord[] = []
      try {
        existingBooks = await getAllBooks()
        if (!existingBooks.length) {
          const sample = buildSampleBook()
          try {
            await saveBook(sample.meta, {
              chapters: sample.chapters,
              toc: sample.toc,
            })
          } catch {
            // Storage may be restricted (e.g. private browsing / low space); continue with sample book
          }
          existingBooks = [sample.meta]
        }
        words = await getAllSavedWords()
      } catch {
        // Fallback so the app always opens instead of getting stuck on loading
        const sample = buildSampleBook()
        existingBooks = [sample.meta]
      } finally {
        if (!cancelled) {
          setBooks(existingBooks)
          setSavedWords(words)
          setBooted(true)
        }
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [])

  // Sync browser status-bar theme color
  useEffect(() => {
    const meta = document.getElementById('theme-color-meta')
    if (meta) {
      meta.setAttribute('content', activeBook ? THEME_HEX[settings.theme] : '#F6F3EE')
    }
  }, [activeBook, settings.theme])

  const handleUpdateSettings = useCallback((next: ReaderSettings) => {
    setSettings(next)
    saveSettings(next)
  }, [])

  const handleOpenBook = useCallback(async (book: BookMeta) => {
    const updated = { ...book, lastOpenedAt: Date.now() }
    setActiveBook(updated)
    setBooks((prev) => [updated, ...prev.filter((b) => b.id !== book.id)])
    updateBookMeta(updated).catch(() => {})
    let hls: BookHighlight[] = []
    try {
      hls = await getBookHighlights(book.id)
    } catch {
      hls = []
    }
    setActiveHighlights(hls)
  }, [])

  const handleUpdateBookProgress = useCallback((next: BookMeta) => {
    setActiveBook((cur) => (cur?.id === next.id ? next : cur))
    setBooks((prev) => prev.map((b) => (b.id === next.id ? next : b)))
    updateBookMeta(next).catch(() => {})
  }, [])

  const handleImportFiles = useCallback(
    async (files: FileList | File[]) => {
      setImporting(true)
      setImportError(null)
      let lastImported: BookMeta | null = null
      try {
        for (const file of Array.from(files)) {
          const lower = file.name.toLowerCase()
          if (lower.endsWith('.epub') || file.type === 'application/epub+zip') {
            const parsed = await parseEpubFile(file)
            await saveBook(parsed.meta, {
              chapters: parsed.chapters,
              toc: parsed.toc,
            })
            lastImported = parsed.meta
          } else if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
            const parsed = await parsePdfFile(file)
            await saveBook(parsed.meta, {
              pdfData: parsed.pdfData,
            })
            lastImported = parsed.meta
          } else if (
            lower.endsWith('.txt') ||
            lower.endsWith('.md') ||
            lower.endsWith('.markdown') ||
            file.type.startsWith('text/')
          ) {
            const parsed = await parseTextFile(file)
            await saveBook(parsed.meta, {
              chapters: parsed.chapters,
              toc: parsed.toc,
            })
            lastImported = parsed.meta
          } else {
            throw new Error(
              `Unsupported file format: "${file.name}". Please choose an EPUB, PDF, or TXT file.`,
            )
          }
        }
        const refreshed = await getAllBooks()
        setBooks(refreshed)
        showToast(
          files.length === 1 && lastImported
            ? `Added "${lastImported.title}"`
            : `Imported ${files.length} books`,
        )
        if (lastImported && files.length === 1) {
          handleOpenBook(lastImported)
        }
      } catch (err) {
        setImportError(err instanceof Error ? err.message : 'Failed to import file.')
      } finally {
        setImporting(false)
      }
    },
    [handleOpenBook, showToast],
  )

  const handleDeleteBook = useCallback(
    async (id: string) => {
      await deleteBook(id)
      setBooks((prev) => prev.filter((b) => b.id !== id))
      setActiveBook((cur) => (cur?.id === id ? null : cur))
      showToast('Book removed from library')
    },
    [showToast],
  )

  const handleSaveWord = useCallback(async (word: SavedWord) => {
    await saveWord(word)
    setSavedWords((prev) => [word, ...prev.filter((w) => w.id !== word.id)])
  }, [])

  const handleRemoveSavedWord = useCallback(async (id: string) => {
    await deleteSavedWord(id)
    setSavedWords((prev) => prev.filter((w) => w.id !== id))
  }, [])

  const handleToggleMastered = useCallback(async (word: SavedWord) => {
    const updated: SavedWord = {
      ...word,
      mastered: !word.mastered,
      reviewCount: word.reviewCount + 1,
    }
    await saveWord(updated)
    setSavedWords((prev) => prev.map((w) => (w.id === word.id ? updated : w)))
  }, [])

  const handleAddHighlight = useCallback(async (hl: BookHighlight) => {
    await saveHighlight(hl)
    setActiveHighlights((prev) => [hl, ...prev])
  }, [])

  const handleDeleteHighlight = useCallback(async (id: string) => {
    await deleteHighlight(id)
    setActiveHighlights((prev) => prev.filter((h) => h.id !== id))
  }, [])

  if (!booted) {
    return (
      <div className="flex h-full items-center justify-center bg-[var(--app-bg)] text-[var(--ink-muted)]">
        <div className="text-center">
          <p className="font-['Literata',Georgia,serif] text-[22px] font-bold text-[var(--accent)]">
            PageSense
          </p>
          <p className="mt-1 text-[12.5px]">Loading your library…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-full bg-[var(--app-bg)] text-[var(--ink)]">
      {activeBook ? (
        <ReaderView
          book={activeBook}
          settings={settings}
          savedWords={savedWords}
          highlights={activeHighlights}
          onBack={() => {
            setActiveBook(null)
            setStats(loadReadingStats())
          }}
          onUpdateBookProgress={handleUpdateBookProgress}
          onUpdateSettings={handleUpdateSettings}
          onSaveWord={handleSaveWord}
          onRemoveSavedWord={handleRemoveSavedWord}
          onAddHighlight={handleAddHighlight}
          onDeleteHighlight={handleDeleteHighlight}
          onOpenFullSettings={() => {
            setActiveBook(null)
            setStats(loadReadingStats())
            setActiveTab('settings')
          }}
          onToast={showToast}
        />
      ) : (
        <>
          <main className="min-h-full">
            {activeTab === 'library' && (
              <LibraryView
                books={books}
                importing={importing}
                importError={importError}
                targetCefr={settings.targetCefr}
                savedWordCount={savedWords.length}
                stats={stats}
                onOpenBook={handleOpenBook}
                onImportFiles={handleImportFiles}
                onDeleteBook={handleDeleteBook}
                onClearError={() => setImportError(null)}
                onOpenVocab={() => setActiveTab('vocab')}
              />
            )}

            {activeTab === 'vocab' && (
              <VocabView
                words={savedWords}
                onToggleMastered={handleToggleMastered}
                onDeleteWord={handleRemoveSavedWord}
                onToast={showToast}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsPage
                settings={settings}
                savedWords={savedWords}
                onChange={handleUpdateSettings}
              />
            )}
          </main>

          <BottomNav
            activeTab={activeTab}
            onSelect={(tab) => {
              setActiveTab(tab)
              if (tab === 'library') setStats(loadReadingStats())
            }}
            savedWordCount={savedWords.filter((w) => !w.mastered).length}
          />
        </>
      )}

      {/* Floating Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-toast-in fixed bottom-[calc(88px+var(--safe-bottom))] left-1/2 z-[60] -translate-x-1/2 whitespace-nowrap rounded-full bg-[#1e1c19]/92 px-4 py-2 text-[12.5px] font-semibold text-white shadow-lg backdrop-blur-md"
        >
          {toast}
        </div>
      )}
    </div>
  )
}

export default App
