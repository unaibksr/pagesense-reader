import { useRef, useState } from 'react'
import {
  BookOpen,
  FilePlus2,
  Flame,
  Loader2,
  MoreVertical,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import type { BookFormat, BookMeta, CefrLevel } from '../types'
import { getLast7Days, type ReadingStats } from '../lib/readingStats'

interface LibraryViewProps {
  books: BookMeta[]
  importing: boolean
  importError: string | null
  targetCefr: CefrLevel
  savedWordCount: number
  stats: ReadingStats
  onOpenBook: (book: BookMeta) => void
  onImportFiles: (files: FileList | File[]) => void
  onDeleteBook: (id: string) => void
  onClearError: () => void
  onOpenVocab: () => void
}

type FilterKey = 'all' | BookFormat

export function LibraryView({
  books,
  importing,
  importError,
  targetCefr,
  savedWordCount,
  stats,
  onOpenBook,
  onImportFiles,
  onDeleteBook,
  onClearError,
  onOpenVocab,
}: LibraryViewProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [filter, setFilter] = useState<FilterKey>('all')
  const [dragOver, setDragOver] = useState(false)
  const [menuBookId, setMenuBookId] = useState<string | null>(null)

  const continueBook = books[0]
  const filteredBooks = books.filter((b) => filter === 'all' || b.format === filter)

  const formatLabel = (fmt: BookFormat) => fmt.toUpperCase()
  const progressText = (b: BookMeta) => {
    const pct = Math.round((b.progressRatio || 0) * 100)
    if (b.format === 'pdf') {
      return `p. ${Math.max(1, b.progressUnit)} / ${b.totalUnits}`
    }
    return pct > 0 ? `${pct}% read` : `${b.totalUnits} ch.`
  }

  return (
    <div
      className="relative mx-auto min-h-full max-w-lg px-4 pt-safe pb-28"
      onDragOver={(e) => {
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragOver(false)
        if (e.dataTransfer.files?.length) {
          onImportFiles(e.dataTransfer.files)
        }
      }}
    >
      {/* Hidden file picker */}
      <input
        ref={inputRef}
        type="file"
        accept=".epub,.pdf,.txt,.md,application/epub+zip,application/pdf,text/plain"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            onImportFiles(e.target.files)
            e.target.value = ''
          }
        }}
      />

      {/* Drag overlay */}
      {dragOver && (
        <div className="fixed inset-4 z-50 flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[var(--accent)] bg-[#faf7f2]/95 text-center backdrop-blur-sm">
          <Upload className="h-10 w-10 text-[var(--accent)]" />
          <p className="mt-3 text-[17px] font-bold text-[var(--ink)]">
            Drop your EPUB, PDF, or TXT file
          </p>
          <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
            We’ll open it locally on your device
          </p>
        </div>
      )}

      {/* Header */}
      <header className="flex items-center justify-between pt-2 pb-4">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
            <BookOpen className="h-3.5 w-3.5" />
            PageSense
          </div>
          <h1 className="font-['Literata',Georgia,serif] text-[27px] font-bold tracking-tight text-[var(--ink)]">
            Your Library
          </h1>
        </div>
        <button
          type="button"
          disabled={importing}
          onClick={() => inputRef.current?.click()}
          className="flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#24493e] active:scale-95 disabled:opacity-60"
        >
          {importing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <FilePlus2 className="h-4 w-4" />
          )}
          Import
        </button>
      </header>

      {/* Import Error */}
      {importError && (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-800">
          <span>{importError}</span>
          <button
            type="button"
            onClick={onClearError}
            className="text-[12px] font-bold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Continue Reading Hero */}
      {continueBook && (
        <section className="mb-5">
          <button
            type="button"
            onClick={() => onOpenBook(continueBook)}
            className="group relative flex w-full items-center gap-4 overflow-hidden rounded-[26px] border border-[var(--border)] bg-[var(--surface)] p-3.5 text-left shadow-sm transition hover:shadow-md active:scale-[0.99]"
          >
            <div className="relative h-[108px] w-[76px] shrink-0 overflow-hidden rounded-2xl shadow-md">
              {continueBook.coverUrl ? (
                <img
                  src={continueBook.coverUrl}
                  alt={continueBook.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[var(--accent)] text-white">
                  <BookOpen className="h-6 w-6" />
                </div>
              )}
              <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[9px] font-bold text-white backdrop-blur-sm">
                {formatLabel(continueBook.format)}
              </span>
            </div>

            <div className="min-w-0 flex-1 py-0.5">
              <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[var(--accent)]">
                <Sparkles className="h-3 w-3" />
                {continueBook.progressRatio > 0 ? 'Continue reading' : 'Start reading'}
              </div>
              <h2 className="mt-1 line-clamp-2 font-['Literata',Georgia,serif] text-[18px] font-bold leading-snug text-[var(--ink)]">
                {continueBook.title}
              </h2>
              <p className="mt-0.5 truncate text-[12.5px] text-[var(--ink-muted)]">
                {continueBook.author}
              </p>

              <div className="mt-3 flex items-center gap-2.5">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-muted)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all"
                    style={{ width: `${Math.max(4, Math.round(continueBook.progressRatio * 100))}%` }}
                  />
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-[var(--ink-muted)]">
                  {progressText(continueBook)}
                </span>
              </div>
            </div>
          </button>
        </section>
      )}

      {/* Quick context pill stats + Today's Goal & Streak */}
      <div className="mb-3 grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Context Level
          </p>
          <p className="mt-0.5 text-[15px] font-bold text-[var(--ink)]">
            {targetCefr}{' '}
            <span className="text-[12px] font-normal text-[var(--ink-muted)]">easy English</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenVocab}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-left transition active:scale-[0.98]"
        >
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Saved Words
          </p>
          <p className="mt-0.5 text-[15px] font-bold text-[var(--accent)]">
            {savedWordCount}{' '}
            <span className="text-[12px] font-normal text-[var(--ink-muted)]">to review</span>
          </p>
        </button>
      </div>

      {/* Daily Reading Streak & Mini 7-Day Activity */}
      {(() => {
        const todayMins = Math.round(stats.todaySeconds / 60)
        const goalPct = Math.min(100, Math.round((todayMins / Math.max(1, stats.dailyGoalMinutes)) * 100))
        const days = getLast7Days(stats)
        const maxMin = Math.max(stats.dailyGoalMinutes, ...days.map((d) => d.minutes), 1)
        return (
          <div className="mb-5 flex items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#b87718]">
                <Flame className="h-3.5 w-3.5" />
                {stats.streakDays > 0 ? `${stats.streakDays}-day streak` : 'Daily reading goal'}
              </div>
              <p className="mt-0.5 text-[13.5px] font-semibold text-[var(--ink)] tabular-nums">
                {todayMins} / {stats.dailyGoalMinutes} min today
                <span className="ml-1.5 text-[12px] font-normal text-[var(--ink-muted)]">
                  · {stats.todayWordsLookedUp} {stats.todayWordsLookedUp === 1 ? 'word' : 'words'}
                </span>
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-muted)]">
                <div
                  className="h-full rounded-full bg-[#c98a2e] transition-all"
                  style={{ width: `${Math.max(todayMins > 0 ? 8 : 0, goalPct)}%` }}
                />
              </div>
            </div>

            <div className="flex h-12 items-end gap-1.5 shrink-0" aria-label="Last 7 days activity">
              {days.map((d, i) => {
                const hPct = d.minutes > 0 ? Math.max(18, Math.round((d.minutes / maxMin) * 100)) : 10
                const isToday = i === days.length - 1
                return (
                  <div key={d.key} className="flex flex-col items-center gap-1">
                    <div className="flex h-8 w-2 items-end rounded-full bg-[var(--surface-muted)] overflow-hidden">
                      <div
                        className={`w-full rounded-full transition-all ${
                          d.minutes > 0
                            ? isToday
                              ? 'bg-[#c98a2e]'
                              : 'bg-[var(--accent)]'
                            : 'bg-transparent'
                        }`}
                        style={{ height: `${hPct}%` }}
                      />
                    </div>
                    <span
                      className={`text-[9px] font-semibold ${
                        isToday ? 'text-[var(--ink)]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {d.label}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })()}

      {/* Filter pills */}
      <div className="mb-3.5 flex items-center justify-between">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {([
            { id: 'all', label: 'All' },
            { id: 'epub', label: 'EPUB' },
            { id: 'pdf', label: 'PDF' },
            { id: 'txt', label: 'TXT' },
          ] as Array<{ id: FilterKey; label: string }>).map((tab) => {
            const active = filter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition ${
                  active
                    ? 'bg-[var(--ink)] text-white'
                    : 'bg-[var(--surface-muted)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
        <span className="text-[12px] font-medium text-[var(--ink-muted)]">
          {filteredBooks.length} {filteredBooks.length === 1 ? 'book' : 'books'}
        </span>
      </div>

      {/* Book Grid */}
      {filteredBooks.length > 0 ? (
        <div className="grid grid-cols-2 gap-3.5">
          {filteredBooks.map((book) => {
            const pct = Math.round((book.progressRatio || 0) * 100)
            const menuOpen = menuBookId === book.id
            return (
              <div
                key={book.id}
                className="relative flex flex-col overflow-hidden rounded-[22px] border border-[var(--border)] bg-[var(--surface)] shadow-xs transition hover:shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => onOpenBook(book)}
                  className="flex flex-1 flex-col text-left active:opacity-90"
                >
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-[var(--surface-muted)]">
                    {book.coverUrl ? (
                      <img
                        src={book.coverUrl}
                        alt={book.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-[var(--accent)] text-white">
                        <BookOpen className="h-8 w-8" />
                      </div>
                    )}
                    <span className="absolute left-2.5 top-2.5 rounded-full bg-black/60 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-white backdrop-blur-sm">
                      {formatLabel(book.format)}
                    </span>
                    {book.isSample && (
                      <span className="absolute right-11 top-2.5 rounded-full bg-[#fcf1dd]/95 px-2 py-0.5 text-[9.5px] font-bold text-[#875310] shadow-xs">
                        Sample
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-3">
                    <h3 className="line-clamp-2 font-['Literata',Georgia,serif] text-[14px] font-bold leading-snug text-[var(--ink)]">
                      {book.title}
                    </h3>
                    <p className="mt-0.5 truncate text-[11.5px] text-[var(--ink-muted)]">
                      {book.author}
                    </p>
                    <div className="mt-auto pt-2.5 flex items-center gap-2">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--surface-muted)]">
                        <div
                          className="h-full rounded-full bg-[var(--accent)]"
                          style={{ width: `${pct > 0 ? Math.max(5, pct) : 0}%` }}
                        />
                      </div>
                      <span className="text-[10.5px] font-semibold text-[var(--ink-muted)] tabular-nums">
                        {progressText(book)}
                      </span>
                    </div>
                  </div>
                </button>

                {/* Options button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setMenuBookId(menuOpen ? null : book.id)
                  }}
                  aria-label={`Options for ${book.title}`}
                  className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/65"
                >
                  <MoreVertical className="h-3.5 w-3.5" />
                </button>

                {menuOpen && (
                  <>
                    <button
                      type="button"
                      aria-label="Dismiss menu"
                      onClick={() => setMenuBookId(null)}
                      className="fixed inset-0 z-20"
                    />
                    <div className="absolute right-2 top-10 z-30 w-36 overflow-hidden rounded-xl border border-black/[0.08] bg-white shadow-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuBookId(null)
                          onDeleteBook(book.id)
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-[12.5px] font-semibold text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove book
                      </button>
                    </div>
                  </>
                )}
              </div>
            )
          })}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)]/70 p-8 text-center">
          <Upload className="mx-auto h-8 w-8 text-[var(--ink-muted)]" />
          <p className="mt-2.5 text-[14px] font-semibold text-[var(--ink)]">
            No {filter === 'all' ? '' : filter.toUpperCase() + ' '}books yet
          </p>
          <p className="mt-1 text-[12.5px] text-[var(--ink-muted)]">
            Import an EPUB, PDF, or text file to start reading with instant contextual meanings.
          </p>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 text-[13px] font-semibold text-white"
          >
            <FilePlus2 className="h-4 w-4" />
            Choose File
          </button>
        </div>
      )}

      {/* Subtle import drop banner */}
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--ink)]/18 bg-[var(--surface)]/60 py-3.5 text-[13px] font-medium text-[var(--ink-muted)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
      >
        <Upload className="h-4 w-4" />
        Tap to add EPUB, PDF, TXT, or Markdown
      </button>
    </div>
  )
}
