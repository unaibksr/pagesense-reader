import { useMemo, useState } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  RotateCw,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  Volume2,
} from 'lucide-react'
import type { CefrLevel, SavedWord } from '../types'
import { speakWord } from '../lib/contextDictionary'

interface VocabViewProps {
  words: SavedWord[]
  onToggleMastered: (word: SavedWord) => void
  onDeleteWord: (id: string) => void
  onToast?: (msg: string) => void
}

const CEFR_BADGE: Record<CefrLevel, string> = {
  A1: 'bg-[#dff3ea] text-[#1c5c42]',
  A2: 'bg-[#dfeff4] text-[#1a556a]',
  B1: 'bg-[#fcf0d8] text-[#875310]',
  B2: 'bg-[#ebe7f6] text-[#4c3a7d]',
  C1: 'bg-[#f8e6ee] text-[#7e2d52]',
  C2: 'bg-[#e6eaef] text-[#28384a]',
}

const FALLBACK_DISTRACTORS = [
  'A place where you keep or borrow money.',
  'To jump suddenly upward or forward.',
  'Moving air outside that blows leaves.',
  'A short written message on paper.',
  'Simple and clear, without decoration.',
  'Able to wait calmly without getting angry.',
  'The hard outer skin of a tree.',
  'A drop of water from your eye when crying.',
]

interface QuizQuestion {
  target: SavedWord
  options: Array<{ text: string; correct: boolean }>
}

function buildQuizDeck(words: SavedWord[]): QuizQuestion[] {
  const shuffled = [...words].sort(() => Math.random() - 0.5).slice(0, 8)
  return shuffled.map((target) => {
    const distractors: string[] = []
    const otherMeanings = words
      .filter((w) => w.id !== target.id && w.meaning.toLowerCase() !== target.meaning.toLowerCase())
      .map((w) => w.meaning)
      .sort(() => Math.random() - 0.5)

    for (const m of otherMeanings) {
      if (!distractors.includes(m)) distractors.push(m)
      if (distractors.length >= 3) break
    }
    for (const fb of [...FALLBACK_DISTRACTORS].sort(() => Math.random() - 0.5)) {
      if (distractors.length >= 3) break
      if (fb.toLowerCase() !== target.meaning.toLowerCase() && !distractors.includes(fb)) {
        distractors.push(fb)
      }
    }

    const options = [
      { text: target.meaning, correct: true },
      ...distractors.map((text) => ({ text, correct: false })),
    ].sort(() => Math.random() - 0.5)

    return { target, options }
  })
}

function maskWordInSentence(sentence: string, word: string): string {
  if (!sentence) return '_____'
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return sentence.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), '_____')
}

export function VocabView({ words, onToggleMastered, onDeleteWord, onToast }: VocabViewProps) {
  const [query, setQuery] = useState('')
  const [levelFilter, setLevelFilter] = useState<'ALL' | CefrLevel>('ALL')
  const [mode, setMode] = useState<'list' | 'flashcards' | 'quiz'>('list')
  const [cardIndex, setCardIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)

  // Quiz state
  const [quizDeck, setQuizDeck] = useState<QuizQuestion[]>([])
  const [quizIdx, setQuizIdx] = useState(0)
  const [pickedOption, setPickedOption] = useState<number | null>(null)
  const [score, setScore] = useState(0)
  const [quizDone, setQuizDone] = useState(false)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return words.filter((w) => {
      if (levelFilter !== 'ALL' && w.cefrLevel !== levelFilter) return false
      if (!q) return true
      return (
        w.word.toLowerCase().includes(q) ||
        w.meaning.toLowerCase().includes(q) ||
        w.bookTitle.toLowerCase().includes(q)
      )
    })
  }, [words, query, levelFilter])

  const learningWords = useMemo(() => words.filter((w) => !w.mastered), [words])
  const deck = learningWords.length ? learningWords : words
  const safeIdx = deck.length ? cardIndex % deck.length : 0
  const currentCard = deck[safeIdx]

  const startQuiz = () => {
    setQuizDeck(buildQuizDeck(deck))
    setQuizIdx(0)
    setPickedOption(null)
    setScore(0)
    setQuizDone(false)
    setMode('quiz')
  }

  // --- Flashcard mode ---
  if (mode === 'flashcards' && currentCard) {
    return (
      <div className="mx-auto flex min-h-full max-w-lg flex-col px-4 pt-safe pb-28">
        <div className="flex items-center justify-between pt-2 pb-4">
          <button
            type="button"
            onClick={() => {
              setMode('list')
              setFlipped(false)
            }}
            className="flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-[13px] font-semibold"
          >
            <ChevronLeft className="h-4 w-4" /> Back
          </button>
          <span className="text-[12.5px] font-semibold text-[var(--ink-muted)] tabular-nums">
            Card {safeIdx + 1} of {deck.length}
          </span>
          <span className="w-16" />
        </div>

        <div className="perspective-1000 my-auto py-4">
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="relative block h-[360px] w-full text-left"
            aria-label="Flip flashcard"
          >
            <div
              className={`preserve-3d relative h-full w-full transition-transform duration-500 ${
                flipped ? 'rotate-y-180' : ''
              }`}
            >
              {/* Front */}
              <div className="backface-hidden absolute inset-0 flex flex-col justify-between rounded-[30px] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-md">
                <div className="flex items-center justify-between">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${CEFR_BADGE[currentCard.cefrLevel]}`}
                  >
                    {currentCard.cefrLevel} · {currentCard.partOfSpeech}
                  </span>
                  <span
                    onClick={(e) => {
                      e.stopPropagation()
                      speakWord(currentCard.lemma || currentCard.word)
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[var(--accent)]"
                  >
                    <Volume2 className="h-4 w-4" />
                  </span>
                </div>

                <div className="text-center">
                  <h2 className="font-['Literata',Georgia,serif] text-[36px] font-bold tracking-tight text-[var(--ink)]">
                    {currentCard.word}
                  </h2>
                  {currentCard.phonetic && (
                    <p className="mt-1 font-mono text-[13px] text-[var(--ink-muted)]">
                      {currentCard.phonetic}
                    </p>
                  )}
                  {currentCard.sentence && (
                    <p className="mt-5 rounded-2xl bg-[var(--app-bg)] px-4 py-3 font-['Literata',Georgia,serif] text-[14.5px] italic leading-relaxed text-[#464038]">
                      “{currentCard.sentence}”
                    </p>
                  )}
                </div>

                <p className="flex items-center justify-center gap-1.5 text-[12px] font-medium text-[var(--ink-muted)]">
                  <RotateCw className="h-3.5 w-3.5" /> Tap card to reveal meaning
                </p>
              </div>

              {/* Back */}
              <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between rounded-[30px] border border-[var(--accent)]/25 bg-[#f2f7f5] p-6 shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                    Meaning in context
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${CEFR_BADGE[currentCard.cefrLevel]}`}
                  >
                    {currentCard.cefrLevel}
                  </span>
                </div>

                <div className="space-y-4">
                  <p className="text-[20px] font-semibold leading-snug text-[#1c2b25]">
                    {currentCard.meaning}
                  </p>
                  {currentCard.simpleSynonyms.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {currentCard.simpleSynonyms.map((s) => (
                        <span
                          key={s}
                          className="rounded-full bg-white px-3 py-1 text-[12.5px] font-medium text-[var(--accent)]"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                  {currentCard.exampleInContext && (
                    <p className="border-l-2 border-[var(--accent)]/50 pl-3 text-[13.5px] text-[#354c43]">
                      {currentCard.exampleInContext}
                    </p>
                  )}
                </div>

                <p className="text-center text-[11.5px] text-[#526c62]">
                  From {currentCard.bookTitle}
                </p>
              </div>
            </div>
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              setFlipped(false)
              setCardIndex((i) => (i - 1 + deck.length) % deck.length)
            }}
            className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
            aria-label="Previous card"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              onToggleMastered(currentCard)
              setFlipped(false)
              setCardIndex((i) => i + 1)
              onToast?.(currentCard.mastered ? 'Moved back to learning' : 'Marked as learned!')
            }}
            className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-[14px] font-semibold transition active:scale-[0.98] ${
              currentCard.mastered
                ? 'bg-[var(--surface-muted)] text-[var(--ink)]'
                : 'bg-[var(--accent)] text-white shadow-sm'
            }`}
          >
            <Check className="h-4 w-4" />
            {currentCard.mastered ? 'Learned' : 'Mark as learned'}
          </button>

          <button
            type="button"
            onClick={() => {
              setFlipped(false)
              setCardIndex((i) => (i + 1) % deck.length)
            }}
            className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
            aria-label="Next card"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    )
  }

  // --- Context Quiz Mode ---
  if (mode === 'quiz' && quizDeck.length > 0) {
    if (quizDone) {
      const pct = Math.round((score / quizDeck.length) * 100)
      return (
        <div className="mx-auto flex min-h-full max-w-lg flex-col items-center justify-center px-6 pt-safe pb-28 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#fcf1dd] text-[#b87718] shadow-sm">
            <Trophy className="h-8 w-8" />
          </div>
          <h2 className="mt-4 font-['Literata',Georgia,serif] text-[26px] font-bold">
            Quiz Complete!
          </h2>
          <p className="mt-1.5 text-[15px] text-[var(--ink-muted)]">
            You got <strong className="text-[var(--accent)]">{score} / {quizDeck.length}</strong> right ({pct}%).
          </p>
          <div className="mt-6 flex w-full max-w-xs gap-2.5">
            <button
              type="button"
              onClick={startQuiz}
              className="flex-1 rounded-2xl bg-[var(--accent)] py-3 text-[13.5px] font-semibold text-white"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => setMode('list')}
              className="flex-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-3 text-[13.5px] font-semibold"
            >
              Done
            </button>
          </div>
        </div>
      )
    }

    const q = quizDeck[quizIdx]
    const answered = pickedOption !== null

    return (
      <div className="mx-auto flex min-h-full max-w-lg flex-col px-4 pt-safe pb-28">
        <div className="flex items-center justify-between pt-2 pb-4">
          <button
            type="button"
            onClick={() => setMode('list')}
            className="flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-3 py-1.5 text-[13px] font-semibold"
          >
            <ChevronLeft className="h-4 w-4" /> Quit
          </button>
          <span className="text-[12.5px] font-semibold text-[var(--ink-muted)] tabular-nums">
            {quizIdx + 1} / {quizDeck.length} · Score {score}
          </span>
        </div>

        <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-[var(--surface-muted)]">
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-all"
            style={{ width: `${((quizIdx + (answered ? 1 : 0)) / quizDeck.length) * 100}%` }}
          />
        </div>

        <div className="rounded-[26px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${CEFR_BADGE[q.target.cefrLevel]}`}>
              {q.target.cefrLevel} · {q.target.partOfSpeech}
            </span>
            <button
              type="button"
              onClick={() => speakWord(q.target.lemma || q.target.word)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[var(--accent)]"
              aria-label="Hear word"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          </div>
          <h2 className="mt-3 font-['Literata',Georgia,serif] text-[28px] font-bold">
            {q.target.word}
          </h2>
          {q.target.sentence && (
            <p className="mt-3 rounded-2xl bg-[var(--app-bg)] px-3.5 py-2.5 font-['Literata',Georgia,serif] text-[13.5px] italic leading-relaxed text-[#464038]">
              “{answered ? q.target.sentence : maskWordInSentence(q.target.sentence, q.target.word)}”
            </p>
          )}
          <p className="mt-4 text-[12px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
            What does it mean here?
          </p>
        </div>

        <div className="mt-3.5 space-y-2.5">
          {q.options.map((opt, idx) => {
            let style =
              'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--app-bg)]'
            if (answered) {
              if (opt.correct) {
                style = 'border-[#1c5c42] bg-[#dff3ea] text-[#174b35]'
              } else if (idx === pickedOption) {
                style = 'border-red-400 bg-red-50 text-red-800'
              } else {
                style = 'border-[var(--border)] bg-[var(--surface)] opacity-50'
              }
            }
            return (
              <button
                key={idx}
                type="button"
                disabled={answered}
                onClick={() => {
                  setPickedOption(idx)
                  if (opt.correct) setScore((s) => s + 1)
                }}
                className={`w-full rounded-2xl border p-3.5 text-left text-[14px] font-medium leading-snug transition active:scale-[0.99] ${style}`}
              >
                {opt.text}
              </button>
            )
          })}
        </div>

        {answered && (
          <button
            type="button"
            onClick={() => {
              if (quizIdx + 1 >= quizDeck.length) {
                setQuizDone(true)
              } else {
                setQuizIdx((i) => i + 1)
                setPickedOption(null)
              }
            }}
            className="mt-5 w-full rounded-2xl bg-[var(--accent)] py-3.5 text-[14px] font-semibold text-white shadow-sm active:scale-[0.98]"
          >
            {quizIdx + 1 >= quizDeck.length ? 'See results' : 'Next word'}
          </button>
        )}
      </div>
    )
  }

  // --- List view ---
  return (
    <div className="mx-auto max-w-lg px-4 pt-safe pb-28 space-y-4">
      <header className="flex items-end justify-between pt-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
            Notebook
          </p>
          <h1 className="font-['Literata',Georgia,serif] text-[26px] font-bold tracking-tight">
            Saved Words
          </h1>
        </div>
        {words.length > 0 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={startQuiz}
              className="flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[12px] font-semibold text-[var(--ink)] shadow-xs active:scale-95"
            >
              <HelpCircle className="h-3.5 w-3.5 text-[#b87718]" />
              Quiz
            </button>
            <button
              type="button"
              onClick={() => {
                setCardIndex(0)
                setFlipped(false)
                setMode('flashcards')
              }}
              className="flex items-center gap-1 rounded-full bg-[var(--accent)] px-3.5 py-2 text-[12px] font-semibold text-white shadow-sm active:scale-95"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Cards
            </button>
          </div>
        )}
      </header>

      {words.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)]/80 p-8 text-center">
          <p className="font-['Literata',Georgia,serif] text-[18px] font-bold text-[var(--ink)]">
            Your word notebook is empty
          </p>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--ink-muted)]">
            While reading any EPUB or PDF, tap a word to see its meaning in context, then press{' '}
            <strong>Save word</strong> to practice it with flashcards and quizzes here.
          </p>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search saved words or meanings..."
              className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-2.5 pl-10 pr-4 text-[14px] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {(['ALL', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition ${
                  levelFilter === lvl
                    ? 'bg-[var(--ink)] text-white'
                    : 'bg-[var(--surface-muted)] text-[var(--ink-muted)]'
                }`}
              >
                {lvl === 'ALL' ? `All (${words.length})` : lvl}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {filtered.map((w) => (
              <article
                key={w.id}
                className={`rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 transition ${
                  w.mastered ? 'opacity-70' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-['Literata',Georgia,serif] text-[18px] font-bold text-[var(--ink)]">
                      {w.word}
                    </h3>
                    <button
                      type="button"
                      onClick={() => speakWord(w.lemma || w.word)}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[var(--accent)]"
                      aria-label={`Pronounce ${w.word}`}
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${CEFR_BADGE[w.cefrLevel]}`}
                    >
                      {w.cefrLevel}
                    </span>
                    <span className="text-[11.5px] italic text-[var(--ink-muted)]">
                      {w.partOfSpeech}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onToggleMastered(w)}
                      className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                        w.mastered
                          ? 'bg-[#dff3ea] text-[#1c5c42]'
                          : 'bg-[var(--app-bg)] text-[var(--ink-muted)] hover:text-[var(--accent)]'
                      }`}
                      title={w.mastered ? 'Mark as learning' : 'Mark as learned'}
                      aria-label="Toggle learned"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteWord(w.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-red-50 hover:text-red-600"
                      aria-label={`Delete ${w.word}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="mt-1.5 text-[14.5px] leading-snug text-[var(--ink)]">
                  {w.meaning}
                </p>

                {w.sentence && (
                  <p className="mt-2 border-l-2 border-[#c98a2e]/60 pl-2.5 font-['Literata',Georgia,serif] text-[12.5px] italic leading-relaxed text-[var(--ink-muted)]">
                    “{w.sentence}”
                  </p>
                )}

                <p className="mt-2 text-[11px] font-medium text-[var(--ink-muted)]">
                  {w.bookTitle}
                </p>
              </article>
            ))}

            {filtered.length === 0 && (
              <p className="py-8 text-center text-[13.5px] text-[var(--ink-muted)]">
                No matching words found.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  )
}
