import { useMemo, useState } from 'react'
import { Bookmark, List, Search, Trash2, X } from 'lucide-react'
import type { BookChapter, BookHighlight, TocItem } from '../types'

interface TocDrawerProps {
  title: string
  format: 'epub' | 'pdf' | 'txt'
  toc: TocItem[]
  chapters: BookChapter[]
  currentUnit: number // 0-based for epub/txt, 1-based for pdf
  totalUnits: number
  highlights: BookHighlight[]
  onSelectUnit: (unit: number) => void
  onDeleteHighlight: (id: string) => void
  onClose: () => void
}

type DrawerTab = 'toc' | 'search' | 'highlights'

export function TocDrawer({
  title,
  format,
  toc,
  chapters,
  currentUnit,
  totalUnits,
  highlights,
  onSelectUnit,
  onDeleteHighlight,
  onClose,
}: TocDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>('toc')
  const [query, setQuery] = useState('')

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q || q.length < 2 || format === 'pdf') return []
    const results: Array<{ chapterIndex: number; chapterTitle: string; snippet: string }> = []
    chapters.forEach((ch, idx) => {
      const lower = ch.plainText.toLowerCase()
      let pos = lower.indexOf(q)
      let perChapter = 0
      while (pos !== -1 && perChapter < 3 && results.length < 30) {
        const start = Math.max(0, pos - 42)
        const end = Math.min(ch.plainText.length, pos + q.length + 52)
        const prefix = start > 0 ? '…' : ''
        const suffix = end < ch.plainText.length ? '…' : ''
        results.push({
          chapterIndex: idx,
          chapterTitle: ch.title,
          snippet: `${prefix}${ch.plainText.slice(start, end)}${suffix}`,
        })
        perChapter++
        pos = lower.indexOf(q, pos + q.length)
      }
    })
    return results
  }, [chapters, format, query])

  const pdfPages = useMemo(() => {
    if (format !== 'pdf') return []
    return Array.from({ length: totalUnits }, (_, i) => i + 1)
  }, [format, totalUnits])

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <button
        type="button"
        onClick={onClose}
        aria-label="Close contents"
        className="animate-fade-in absolute inset-0 bg-black/35 backdrop-blur-[1.5px]"
      />
      <div className="animate-slide-in-right relative z-10 flex h-full w-full max-w-sm flex-col border-l border-[var(--sheet-border)] bg-[var(--sheet-bg)] text-[var(--sheet-ink)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--sheet-border)] px-4 pt-safe pb-3">
          <div className="min-w-0 pr-2">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--sheet-muted)]">
              Contents
            </p>
            <h2 className="truncate font-['Literata',Georgia,serif] text-[16px] font-semibold">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--sheet-soft)] text-[var(--sheet-muted)] hover:opacity-80"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[var(--sheet-border)] px-2 pt-1.5">
          {[
            { id: 'toc' as const, label: format === 'pdf' ? 'Pages' : 'Chapters', icon: List },
            { id: 'search' as const, label: 'Search', icon: Search },
            { id: 'highlights' as const, label: `Marks (${highlights.length})`, icon: Bookmark },
          ].map((t) => {
            const Icon = t.icon
            const active = tab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 py-2.5 text-[12.5px] font-semibold transition ${
                  active
                    ? 'border-[var(--sheet-accent)] text-[var(--sheet-accent)]'
                    : 'border-transparent text-[var(--sheet-muted)] hover:text-[var(--sheet-ink)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            )
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-3 py-3 pb-safe">
          {tab === 'toc' && format !== 'pdf' && (
            <div className="space-y-1">
              {toc.map((item) => {
                const active = item.chapterIndex === currentUnit
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectUnit(item.chapterIndex)
                      onClose()
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 text-left text-[14px] transition ${
                      active
                        ? 'bg-[var(--sheet-accent-soft)] font-semibold text-[var(--sheet-accent)]'
                        : 'text-[var(--sheet-ink)] hover:bg-[var(--sheet-soft)]'
                    }`}
                  >
                    <span className="line-clamp-2 pr-2">{item.label}</span>
                    <span className="shrink-0 text-[11px] opacity-60">
                      {item.chapterIndex + 1}
                    </span>
                  </button>
                )
              })}
            </div>
          )}

          {tab === 'toc' && format === 'pdf' && (
            <div className="grid grid-cols-4 gap-2">
              {pdfPages.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    onSelectUnit(p)
                    onClose()
                  }}
                  className={`flex h-12 items-center justify-center rounded-xl text-[14px] font-semibold transition ${
                    p === currentUnit
                      ? 'bg-[#2d5a4c] text-white shadow-sm'
                      : 'border border-[var(--sheet-border)] bg-[var(--sheet-card)] text-[var(--sheet-ink)] hover:bg-[var(--sheet-soft)]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          )}

          {tab === 'search' && (
            <div className="space-y-3">
              {format === 'pdf' ? (
                <p className="rounded-2xl bg-white p-4 text-[13px] text-[#6c655c]">
                  Full-text search is available for EPUB and text books. For PDFs, use the Pages grid to jump directly to any page.
                </p>
              ) : (
                <>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#857c70]" />
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search words or phrases..."
                      autoFocus
                      className="w-full rounded-xl border border-[var(--sheet-border)] bg-[var(--sheet-card)] py-2.5 pl-9 pr-3 text-[14px] text-[var(--sheet-ink)] outline-none focus:border-[var(--sheet-accent)]"
                    />
                  </div>
                  {query.trim().length >= 2 && searchResults.length === 0 && (
                    <p className="py-6 text-center text-[13px] text-[#857c70]">
                      No matches found for “{query}”.
                    </p>
                  )}
                  <div className="space-y-2">
                    {searchResults.map((res, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          onSelectUnit(res.chapterIndex)
                          onClose()
                        }}
                        className="w-full rounded-xl border border-[var(--sheet-border)] bg-[var(--sheet-card)] p-3 text-left transition hover:bg-[var(--sheet-soft)]"
                      >
                        <p className="text-[11px] font-semibold text-[var(--sheet-accent)]">
                          {res.chapterTitle}
                        </p>
                        <p className="mt-1 text-[13px] leading-snug text-[var(--sheet-ink)] opacity-90">
                          {res.snippet}
                        </p>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'highlights' && (
            <div className="space-y-2.5">
              {highlights.length === 0 ? (
                <div className="rounded-2xl bg-[var(--sheet-card)] p-6 text-center text-[13px] text-[var(--sheet-muted)]">
                  Tap any word while reading and press <strong>Mark</strong> to save a highlight here.
                </div>
              ) : (
                highlights.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-2xl border border-[var(--sheet-border)] bg-[var(--sheet-card)] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectUnit(h.unitIndex)
                          onClose()
                        }}
                        className="flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-['Literata',Georgia,serif] text-[15px] font-bold text-[var(--sheet-ink)]">
                            {h.word}
                          </span>
                          <span className="rounded-full bg-[#fcf0d8] px-2 py-0.5 text-[10px] font-bold text-[#875310]">
                            {h.cefrLevel}
                          </span>
                          <span className="text-[10.5px] text-[var(--sheet-muted)]">
                            {format === 'pdf' ? `Page ${h.unitIndex}` : `Ch. ${h.unitIndex + 1}`}
                          </span>
                        </div>
                        <p className="mt-1 text-[13px] text-[var(--sheet-ink)] opacity-90">{h.meaning}</p>
                        {h.sentence && (
                          <p className="mt-1.5 border-l-2 border-[#c98a2e]/60 pl-2 text-[12px] italic text-[var(--sheet-muted)]">
                            “{h.sentence}”
                          </p>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteHighlight(h.id)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#857c70] hover:bg-red-50 hover:text-red-600"
                        aria-label="Delete highlight"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
