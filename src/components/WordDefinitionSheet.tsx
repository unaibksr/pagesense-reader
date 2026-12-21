import { useState } from 'react'
import {
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Highlighter,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react'
import type { BookHighlight, CefrLevel, WordDefinitionResult } from '../types'
import { speakWord } from '../lib/contextDictionary'

interface WordDefinitionSheetProps {
  word: string
  sentence: string
  loading: boolean
  definition: WordDefinitionResult | null
  targetLevel: CefrLevel
  isSaved: boolean
  existingHighlightColor?: BookHighlight['color']
  onChangeLevel: (level: CefrLevel) => void
  onLookupSynonym?: (synonym: string) => void
  onSaveWord: () => void
  onHighlightWord: (color: BookHighlight['color']) => void
  onRemoveHighlight?: () => void
  onClose: () => void
}

const CEFR_STYLES: Record<CefrLevel, { bg: string; text: string; desc: string }> = {
  A1: { bg: 'bg-[#dff3ea]', text: 'text-[#1c5c42]', desc: 'Beginner' },
  A2: { bg: 'bg-[#dfeff4]', text: 'text-[#1a556a]', desc: 'Elementary' },
  B1: { bg: 'bg-[#fcf0d8]', text: 'text-[#875310]', desc: 'Intermediate' },
  B2: { bg: 'bg-[#ebe7f6]', text: 'text-[#4c3a7d]', desc: 'Upper-Int.' },
  C1: { bg: 'bg-[#f8e6ee]', text: 'text-[#7e2d52]', desc: 'Advanced' },
  C2: { bg: 'bg-[#e6eaef]', text: 'text-[#28384a]', desc: 'Mastery' },
}

const HL_COLORS: Array<{ id: BookHighlight['color']; swatch: string; label: string }> = [
  { id: 'amber', swatch: '#f0b94b', label: 'Amber' },
  { id: 'sage', swatch: '#5aa684', label: 'Sage' },
  { id: 'sky', swatch: '#5ba2d6', label: 'Sky' },
  { id: 'rose', swatch: '#dc7385', label: 'Rose' },
]

const LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

function renderHighlightedSentence(sentence: string, target: string) {
  if (!sentence) return null
  const clean = target.replace(/^['’\-]+|['’\-]+$/g, '')
  if (!clean) return sentence
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const regex = new RegExp(`(\\b${escaped}\\b)`, 'gi')
  const parts = sentence.split(regex)
  return parts.map((part, idx) =>
    part.toLowerCase() === clean.toLowerCase() ? (
      <mark
        key={idx}
        className="rounded bg-[#f7d894]/80 px-1 py-0.5 font-semibold text-[#1e1c19]"
      >
        {part}
      </mark>
    ) : (
      <span key={idx}>{part}</span>
    ),
  )
}

export function WordDefinitionSheet({
  word,
  sentence,
  loading,
  definition,
  targetLevel,
  isSaved,
  existingHighlightColor,
  onChangeLevel,
  onLookupSynonym,
  onSaveWord,
  onHighlightWord,
  onRemoveHighlight,
  onClose,
}: WordDefinitionSheetProps) {
  const [showOthers, setShowOthers] = useState(false)
  const [showColors, setShowColors] = useState(false)
  const [copied, setCopied] = useState(false)

  const handleCopy = () => {
    if (!definition) return
    const text = `${definition.word} (${definition.partOfSpeech}, ${definition.cefrLevel}): ${definition.meaning}\nExample: ${definition.exampleInContext}`
    navigator.clipboard?.writeText(text).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const badge = definition ? CEFR_STYLES[definition.cefrLevel] : CEFR_STYLES[targetLevel]

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Meaning of ${word}`}
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close word definition"
        onClick={onClose}
        className="animate-fade-in absolute inset-0 bg-black/38 backdrop-blur-[1.5px]"
      />

      {/* Theme-aware Sheet */}
      <div className="animate-sheet-up relative z-10 flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border border-[var(--sheet-border)] bg-[var(--sheet-bg)] text-[var(--sheet-ink)] shadow-2xl sm:rounded-[28px]">
        {/* Drag handle */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-current opacity-15" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--sheet-border)] px-5 pt-2.5 pb-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-['Literata',Georgia,serif] text-[25px] font-bold leading-tight tracking-tight text-[var(--sheet-ink)]">
                {definition?.word || word}
              </h2>
              <button
                type="button"
                onClick={() => speakWord(definition?.lemma || word)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--sheet-soft)] text-[var(--sheet-accent)] transition hover:opacity-85 active:scale-90"
                title="Listen to pronunciation"
                aria-label="Pronounce word"
              >
                <Volume2 className="h-4 w-4" />
              </button>
              {definition && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.bg} ${badge.text}`}
                  title="Estimated word difficulty"
                >
                  {definition.cefrLevel} · {badge.desc}
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px] text-[var(--sheet-muted)]">
              {definition?.phonetic && (
                <span className="font-mono text-[12px]">{definition.phonetic}</span>
              )}
              {definition?.partOfSpeech && (
                <span className="italic font-medium text-[var(--sheet-ink)] opacity-80">
                  {definition.partOfSpeech}
                </span>
              )}
              {definition?.lemma &&
                definition.lemma.toLowerCase() !== word.toLowerCase() && (
                  <span className="text-[11.5px]">(from “{definition.lemma}”)</span>
                )}
              {definition && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                    definition.source === 'ai'
                      ? 'bg-[var(--sheet-accent-soft)] text-[var(--sheet-accent)]'
                      : 'bg-[var(--sheet-soft)] text-[var(--sheet-muted)]'
                  }`}
                >
                  {definition.source === 'ai' && <Sparkles className="h-3 w-3" />}
                  {definition.sourceLabel}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--sheet-soft)] text-[var(--sheet-muted)] transition hover:opacity-80 active:scale-90"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto px-5 py-4 space-y-4">
          {/* Context sentence from book + Listen button */}
          {sentence && (
            <div className="rounded-2xl bg-[var(--sheet-soft)] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[var(--sheet-ink)]">
              <div className="mb-1 flex items-center justify-between gap-2">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--sheet-muted)]">
                  In your sentence
                </p>
                <button
                  type="button"
                  onClick={() => speakWord(sentence, 0.92)}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--sheet-card)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--sheet-accent)] transition hover:opacity-85 active:scale-95"
                >
                  <Volume2 className="h-3 w-3" />
                  Read aloud
                </button>
              </div>
              <p className="font-['Literata',Georgia,serif] italic opacity-90">
                “{renderHighlightedSentence(sentence, word)}”
              </p>
            </div>
          )}

          {/* Level selector (A1–C2) */}
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[11.5px] font-semibold text-[var(--sheet-muted)]">
              Explain at level
            </span>
            <div className="grid grid-cols-6 rounded-full bg-[var(--sheet-soft)] p-0.5">
              {LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onChangeLevel(lvl)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all ${
                    targetLevel === lvl
                      ? 'bg-[var(--sheet-card)] text-[var(--sheet-accent)] shadow-sm'
                      : 'text-[var(--sheet-muted)] hover:text-[var(--sheet-ink)]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Meaning body */}
          {loading ? (
            <div className="space-y-3 rounded-2xl border border-[var(--sheet-border)] bg-[var(--sheet-card)] p-4">
              <div className="h-3 w-28 rounded bg-[var(--sheet-soft)] animate-pulse-soft" />
              <div className="h-5 w-full rounded bg-[var(--sheet-soft)] animate-pulse-soft" />
              <div className="h-5 w-4/5 rounded bg-[var(--sheet-soft)] animate-pulse-soft" />
              <div className="mt-2 h-3.5 w-3/5 rounded bg-[var(--sheet-soft)] animate-pulse-soft" />
            </div>
          ) : definition ? (
            <>
              <div className="rounded-2xl border border-[var(--sheet-border)] bg-[var(--sheet-card)] p-4 shadow-xs">
                <p className="mb-1 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--sheet-accent)]">
                  <span>Meaning here</span>
                  <span className="font-semibold normal-case tracking-normal text-[var(--sheet-muted)]">
                    Explained at {targetLevel} level
                  </span>
                </p>
                <p className="text-[16.5px] font-medium leading-[1.52] text-[var(--sheet-ink)]">
                  {definition.meaning}
                </p>
                {definition.whyHere && (
                  <p className="mt-2.5 flex items-start gap-1.5 text-[12.5px] leading-snug text-[var(--sheet-muted)]">
                    <span className="mt-0.5 text-[#c98a2e]">•</span>
                    <span>{definition.whyHere}</span>
                  </p>
                )}
              </div>

              {/* Simple Synonyms (interactive!) */}
              {definition.simpleSynonyms.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--sheet-muted)]">
                    Easy similar words <span className="normal-case opacity-70">(tap to explore)</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {definition.simpleSynonyms.map((syn) => (
                      <button
                        key={syn}
                        type="button"
                        onClick={() => {
                          if (onLookupSynonym && !syn.includes(' ')) {
                            onLookupSynonym(syn)
                          } else {
                            speakWord(syn)
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--sheet-border)] bg-[var(--sheet-card)] px-3 py-1 text-[13px] font-medium text-[var(--sheet-accent)] transition hover:bg-[var(--sheet-accent-soft)] active:scale-95"
                      >
                        {syn}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Fresh Example */}
              {definition.exampleInContext &&
                definition.exampleInContext.trim().toLowerCase() !== sentence.trim().toLowerCase() && (
                  <div className="rounded-2xl bg-[var(--sheet-accent-soft)] px-4 py-3">
                    <div className="mb-1 flex items-center justify-between">
                      <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--sheet-accent)]">
                        Easy example
                      </p>
                      <button
                        type="button"
                        onClick={() => speakWord(definition.exampleInContext, 0.92)}
                        className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--sheet-accent)] hover:bg-black/5"
                        aria-label="Hear example sentence"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="text-[14px] leading-relaxed text-[var(--sheet-ink)]">
                      {definition.exampleInContext}
                    </p>
                  </div>
                )}

              {/* Other meanings (collapsible) */}
              {definition.otherMeanings.length > 0 && (
                <div className="overflow-hidden rounded-2xl border border-[var(--sheet-border)] bg-[var(--sheet-card)]">
                  <button
                    type="button"
                    onClick={() => setShowOthers((v) => !v)}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[12.5px] font-semibold text-[var(--sheet-muted)] hover:opacity-85"
                  >
                    <span>Other meanings ({definition.otherMeanings.length})</span>
                    {showOthers ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>
                  {showOthers && (
                    <div className="divide-y divide-[var(--sheet-border)] border-t border-[var(--sheet-border)] px-4">
                      {definition.otherMeanings.map((sense, i) => (
                        <div key={i} className="py-2.5 text-[13px]">
                          <div className="flex items-center gap-2">
                            <span className="italic font-medium text-[var(--sheet-muted)]">
                              {sense.partOfSpeech}
                            </span>
                            <span className="rounded bg-[var(--sheet-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--sheet-muted)]">
                              {sense.cefrLevel}
                            </span>
                          </div>
                          <p className="mt-1 leading-snug text-[var(--sheet-ink)] opacity-90">
                            {sense.simpleDefinition}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Highlight color chooser (always immediately visible above action bar) */}
        {showColors && definition && !loading && (
          <div className="flex items-center justify-between gap-2 border-t border-[var(--sheet-border)] bg-[var(--sheet-soft)] px-5 py-2.5">
            <div className="flex items-center gap-2.5">
              <span className="text-[11.5px] font-semibold text-[var(--sheet-muted)]">Color</span>
              {HL_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onHighlightWord(c.id)
                    setShowColors(false)
                  }}
                  style={{ backgroundColor: c.swatch }}
                  className={`flex h-7 w-7 items-center justify-center rounded-full transition active:scale-90 ${
                    existingHighlightColor === c.id
                      ? 'ring-2 ring-offset-2 ring-[var(--sheet-ink)]'
                      : ''
                  }`}
                  aria-label={`Highlight ${c.label}`}
                  title={c.label}
                >
                  {existingHighlightColor === c.id && (
                    <Check className="h-3.5 w-3.5 text-white" />
                  )}
                </button>
              ))}
            </div>
            {existingHighlightColor && onRemoveHighlight && (
              <button
                type="button"
                onClick={() => {
                  onRemoveHighlight()
                  setShowColors(false)
                }}
                className="rounded-full bg-[var(--sheet-card)] px-3 py-1 text-[11.5px] font-semibold text-[var(--sheet-muted)] hover:text-red-500"
              >
                Clear
              </button>
            )}
          </div>
        )}

        {/* Action bar */}
        <div className="flex items-center gap-2 border-t border-[var(--sheet-border)] bg-[var(--sheet-bg)] px-4 pt-3 pb-safe">
          <button
            type="button"
            disabled={!definition || loading}
            onClick={onSaveWord}
            className={`flex flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-[13.5px] font-semibold transition active:scale-[0.98] disabled:opacity-50 ${
              isSaved
                ? 'bg-[var(--sheet-accent-soft)] text-[var(--sheet-accent)]'
                : 'bg-[#2d5a4c] text-white shadow-sm hover:bg-[#24493e]'
            }`}
          >
            {isSaved ? (
              <>
                <BookmarkCheck className="h-4 w-4" />
                Saved
              </>
            ) : (
              <>
                <Bookmark className="h-4 w-4" />
                Save word
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!definition || loading}
            onClick={() => setShowColors((v) => !v)}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-2xl border px-3.5 text-[13px] font-semibold transition active:scale-95 disabled:opacity-50 ${
              existingHighlightColor || showColors
                ? 'border-[#d69c39] bg-[#c98a2e] text-white'
                : 'border-[var(--sheet-border)] bg-[var(--sheet-card)] text-[var(--sheet-ink)]'
            }`}
            title="Highlight color"
          >
            <Highlighter
              className={`h-4 w-4 ${
                existingHighlightColor || showColors ? 'text-white' : 'text-[#c98a2e]'
              }`}
            />
            <span>Mark</span>
          </button>

          <button
            type="button"
            disabled={!definition || loading}
            onClick={handleCopy}
            className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--sheet-border)] bg-[var(--sheet-card)] text-[var(--sheet-ink)] transition active:scale-95 disabled:opacity-50"
            title="Copy definition"
            aria-label="Copy definition"
          >
            {copied ? (
              <Check className="h-4 w-4 text-[var(--sheet-accent)]" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
