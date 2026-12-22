import { useState } from 'react'
import {
  CheckCircle2,
  Cpu,
  Download,
  Minus,
  Plus,
  Sparkles,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react'
import type {
  AIProvider,
  CefrLevel,
  DictionaryMode,
  ReaderFont,
  ReaderSettings,
  ReaderTheme,
  SavedWord,
} from '../types'
import { testAIConnection } from '../lib/contextDictionary'
import { loadReadingStats, updateDailyGoal } from '../lib/readingStats'
import { clearDefinitionCache } from '../lib/storage'

const THEMES: Array<{ id: ReaderTheme; label: string; bg: string; ink: string }> = [
  { id: 'paper', label: 'Paper', bg: '#faf7f2', ink: '#221f1a' },
  { id: 'sepia', label: 'Sepia', bg: '#f1e6d2', ink: '#382c1e' },
  { id: 'mist', label: 'Mist', bg: '#eef2f3', ink: '#1e272b' },
  { id: 'night', label: 'Night', bg: '#17191c', ink: '#dfd9cf' },
  { id: 'oled', label: 'OLED', bg: '#000000', ink: '#d8d3c9' },
]

const FONTS: Array<{ id: ReaderFont; label: string; sample: string }> = [
  { id: 'literata', label: 'Literata', sample: 'reader-font-literata' },
  { id: 'lora', label: 'Lora', sample: 'reader-font-lora' },
  { id: 'inter', label: 'Sans', sample: 'reader-font-inter' },
  { id: 'dyslexic', label: 'Easy', sample: 'reader-font-dyslexic' },
]

const LEVELS: Array<{ id: CefrLevel; label: string; note: string }> = [
  { id: 'A1', label: 'A1', note: 'Very easy' },
  { id: 'A2', label: 'A2', note: 'Simple' },
  { id: 'B1', label: 'B1', note: 'Clear · Default' },
  { id: 'B2', label: 'B2', note: 'Detailed' },
  { id: 'C1', label: 'C1', note: 'Advanced' },
  { id: 'C2', label: 'C2', note: 'Mastery' },
]

const PROVIDER_DEFAULTS: Record<AIProvider, { label: string; model: string; placeholder: string; needsKey: boolean }> = {
  gemini: {
    label: 'Google Gemini',
    model: 'gemini-2.0-flash',
    placeholder: 'AIza...',
    needsKey: true,
  },
  openai: {
    label: 'OpenAI',
    model: 'gpt-4o-mini',
    placeholder: 'sk-...',
    needsKey: true,
  },
  groq: {
    label: 'Groq (Fast)',
    model: 'llama-3.1-8b-instant',
    placeholder: 'gsk_...',
    needsKey: true,
  },
  anthropic: {
    label: 'Anthropic Claude',
    model: 'claude-3-5-haiku-latest',
    placeholder: 'sk-ant-...',
    needsKey: true,
  },
  custom: {
    label: 'Custom / Ollama',
    model: 'llama3.2',
    placeholder: 'Optional API key',
    needsKey: false,
  },
}

interface ReaderSettingsSheetProps {
  settings: ReaderSettings
  onChange: (next: ReaderSettings) => void
  onClose: () => void
  onOpenFullSettings: () => void
}

export function ReaderSettingsSheet({
  settings,
  onChange,
  onClose,
  onOpenFullSettings,
}: ReaderSettingsSheetProps) {
  const patch = (partial: Partial<ReaderSettings>) => onChange({ ...settings, ...partial })

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <button
        type="button"
        onClick={onClose}
        aria-label="Close appearance settings"
        className="animate-fade-in absolute inset-0 bg-black/30 backdrop-blur-[1.5px]"
      />
      <div className="animate-sheet-up relative z-10 w-full max-w-lg rounded-t-[28px] border border-[var(--sheet-border)] bg-[var(--sheet-bg)] text-[var(--sheet-ink)] shadow-2xl sm:rounded-[28px]">
        <div className="flex justify-center pt-2.5 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-current opacity-15" />
        </div>
        <div className="flex items-center justify-between border-b border-[var(--sheet-border)] px-5 pt-2.5 pb-3">
          <h2 className="text-[16px] font-bold">Reading Comfort</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--sheet-soft)] text-[var(--sheet-muted)]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto px-5 py-4 space-y-5 pb-safe">
          {/* Theme */}
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--sheet-muted)]">
              Page Theme
            </p>
            <div className="grid grid-cols-5 gap-2">
              {THEMES.map((t) => {
                const active = settings.theme === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => patch({ theme: t.id })}
                    style={{ backgroundColor: t.bg, color: t.ink }}
                    className={`flex flex-col items-center justify-center rounded-2xl border py-2.5 text-[11.5px] font-semibold transition ${
                      active
                        ? 'border-[var(--sheet-accent)] ring-2 ring-[var(--sheet-accent)]/35'
                        : 'border-black/15'
                    }`}
                  >
                    <span className="font-['Literata',Georgia,serif] text-[16px]">Aa</span>
                    <span className="mt-0.5 text-[10px] opacity-80">{t.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Font */}
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--sheet-muted)]">
              Typeface
            </p>
            <div className="grid grid-cols-4 gap-2">
              {FONTS.map((f) => {
                const active = settings.font === f.id
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => patch({ font: f.id })}
                    className={`rounded-xl border py-2.5 text-center text-[13px] font-semibold transition ${f.sample} ${
                      active
                        ? 'border-[var(--sheet-accent)] bg-[var(--sheet-accent-soft)] text-[var(--sheet-accent)]'
                        : 'border-[var(--sheet-border)] bg-[var(--sheet-card)] text-[var(--sheet-ink)]'
                    }`}
                  >
                    {f.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Size & Line Spacing */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-[var(--sheet-border)] bg-[var(--sheet-card)] p-3">
              <p className="mb-2 text-[11px] font-semibold text-[var(--sheet-muted)]">Text Size</p>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => patch({ fontSize: Math.max(14, settings.fontSize - 1) })}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--sheet-soft)] text-[var(--sheet-ink)] active:scale-90"
                  aria-label="Decrease font size"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="text-[15px] font-bold tabular-nums">{settings.fontSize}</span>
                <button
                  type="button"
                  onClick={() => patch({ fontSize: Math.min(28, settings.fontSize + 1) })}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--sheet-soft)] text-[var(--sheet-ink)] active:scale-90"
                  aria-label="Increase font size"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--sheet-border)] bg-[var(--sheet-card)] p-3">
              <p className="mb-2 text-[11px] font-semibold text-[var(--sheet-muted)]">Line Spacing</p>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    patch({
                      lineHeight: Math.max(1.4, Number((settings.lineHeight - 0.1).toFixed(2))),
                    })
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--sheet-soft)] text-[var(--sheet-ink)] active:scale-90"
                  aria-label="Decrease line spacing"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="text-[15px] font-bold tabular-nums">
                  {settings.lineHeight.toFixed(1)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    patch({
                      lineHeight: Math.min(2.1, Number((settings.lineHeight + 0.1).toFixed(2))),
                    })
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--sheet-soft)] text-[var(--sheet-ink)] active:scale-90"
                  aria-label="Increase line spacing"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Reading mode */}
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--sheet-muted)]">
              Navigation Mode
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[var(--sheet-soft)] p-1">
              {([
                { id: 'scroll', label: 'Continuous Scroll' },
                { id: 'paginated', label: 'Swipe Pages' },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => patch({ readingMode: m.id })}
                  className={`rounded-xl py-2 text-[13px] font-semibold transition ${
                    settings.readingMode === m.id
                      ? 'bg-[var(--sheet-card)] text-[var(--sheet-accent)] shadow-sm'
                      : 'text-[var(--sheet-muted)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Default CEFR */}
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--sheet-muted)]">
              Default Meaning Level
            </p>
            <div className="grid grid-cols-3 gap-2">
              {LEVELS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => patch({ targetCefr: l.id })}
                  className={`rounded-xl border py-2 text-center transition ${
                    settings.targetCefr === l.id
                      ? 'border-[var(--sheet-accent)] bg-[var(--sheet-accent-soft)] text-[var(--sheet-accent)]'
                      : 'border-[var(--sheet-border)] bg-[var(--sheet-card)] text-[var(--sheet-ink)]'
                  }`}
                >
                  <div className="text-[13px] font-bold">{l.label}</div>
                  <div className="text-[10px] opacity-75">{l.note}</div>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenFullSettings()
            }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--sheet-border)] bg-[var(--sheet-accent-soft)] py-3 text-[13.5px] font-semibold text-[var(--sheet-accent)]"
          >
            <Sparkles className="h-4 w-4" />
            Configure Context Dictionary & AI
          </button>
        </div>
      </div>
    </div>
  )
}

interface SettingsPageProps {
  settings: ReaderSettings
  savedWords: SavedWord[]
  onChange: (next: ReaderSettings) => void
  onBack?: () => void
}

export function SettingsPage({ settings, savedWords, onChange, onBack }: SettingsPageProps) {
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [cacheCleared, setCacheCleared] = useState(false)
  const [dailyGoal, setDailyGoal] = useState(() => loadReadingStats().dailyGoalMinutes)

  const patch = (partial: Partial<ReaderSettings>) => onChange({ ...settings, ...partial })
  const patchAI = (partial: Partial<ReaderSettings['aiConfig']>) =>
    onChange({ ...settings, aiConfig: { ...settings.aiConfig, ...partial } })

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    const res = await testAIConnection(settings.aiConfig)
    setTestResult(res)
    setTesting(false)
  }

  const handleClearCache = async () => {
    await clearDefinitionCache()
    setCacheCleared(true)
    setTimeout(() => setCacheCleared(false), 1800)
  }

  const handleExportVocab = () => {
    const csvRows = [
      ['Word', 'CEFR', 'Part of Speech', 'Meaning', 'Synonyms', 'Book Sentence', 'Book'].join(','),
      ...savedWords.map((w) =>
        [
          w.word,
          w.cefrLevel,
          w.partOfSpeech,
          w.meaning,
          w.simpleSynonyms.join('; '),
          w.sentence,
          w.bookTitle,
        ]
          .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
          .join(','),
      ),
    ]
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `pagesense-vocabulary-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const modes: Array<{
    id: DictionaryMode
    title: string
    desc: string
    icon: typeof Sparkles
  }> = [
    {
      id: 'smart',
      title: 'Smart Free + Context',
      desc: 'Easy A1–B1 plain English combining Simple Wiktionary & Dictionary API (uses AI if a key is added).',
      icon: Cpu,
    },
    {
      id: 'ai',
      title: 'AI Context First',
      desc: 'Always explains words directly using your configured AI provider for the richest sentence-level nuance.',
      icon: Sparkles,
    },
    {
      id: 'offline',
      title: 'Offline Only',
      desc: 'Zero internet requests. Uses built-in context dictionary for tricky words and cached lookups.',
      icon: WifiOff,
    },
  ]

  const providerMeta = PROVIDER_DEFAULTS[settings.aiConfig.provider]

  return (
    <div className="mx-auto max-w-lg px-4 pt-safe pb-28 space-y-5">
      <div className="flex items-center justify-between pt-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
            Preferences
          </p>
          <h1 className="font-['Literata',Georgia,serif] text-[26px] font-bold tracking-tight">
            Settings
          </h1>
        </div>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="rounded-full bg-[var(--surface-muted)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--ink)]"
          >
            Done
          </button>
        )}
      </div>

      {/* Default CEFR */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs space-y-3">
        <div>
          <h2 className="text-[15px] font-bold">Vocabulary Simplicity (CEFR)</h2>
          <p className="text-[12.5px] text-[var(--ink-muted)]">
            Choose how simple word definitions should be when you tap a word.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {LEVELS.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => patch({ targetCefr: l.id })}
              className={`rounded-2xl border py-2.5 text-center transition ${
                settings.targetCefr === l.id
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--app-bg)] text-[var(--ink)]'
              }`}
            >
              <div className="text-[14px] font-bold">{l.label}</div>
              <div className="text-[10.5px] opacity-80">{l.note}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Dictionary engine */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs space-y-3">
        <div>
          <h2 className="text-[15px] font-bold">Context Dictionary Mode</h2>
          <p className="text-[12.5px] text-[var(--ink-muted)]">
            Works out of the box with zero setup. Add an optional AI key for deep contextual explanations.
          </p>
        </div>
        <div className="space-y-2">
          {modes.map((m) => {
            const Icon = m.icon
            const active = settings.dictionaryMode === m.id
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => patch({ dictionaryMode: m.id })}
                className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/70'
                    : 'border-[var(--border)] bg-[var(--app-bg)]/60 hover:bg-[var(--app-bg)]'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    active ? 'bg-[var(--accent)] text-white' : 'bg-white text-[var(--ink-muted)]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-semibold">{m.title}</div>
                  <div className="mt-0.5 text-[12px] leading-snug text-[var(--ink-muted)]">
                    {m.desc}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* Optional AI Provider */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold">Optional AI Provider</h2>
            <p className="text-[12.5px] text-[var(--ink-muted)]">
              Stored only inside your browser’s local storage — never sent to us.
            </p>
          </div>
          {settings.aiConfig.apiKey.trim() && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#dff3ea] px-2.5 py-0.5 text-[10.5px] font-bold text-[#1c5c42]">
              <CheckCircle2 className="h-3 w-3" /> Active
            </span>
          )}
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[11.5px] font-semibold text-[var(--ink-muted)]">
              Provider
            </label>
            <select
              value={settings.aiConfig.provider}
              onChange={(e) => {
                const nextProvider = e.target.value as AIProvider
                patchAI({
                  provider: nextProvider,
                  model: PROVIDER_DEFAULTS[nextProvider].model,
                })
                setTestResult(null)
              }}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--app-bg)] px-3 py-2.5 text-[14px] outline-none focus:border-[var(--accent)]"
            >
              {(Object.keys(PROVIDER_DEFAULTS) as AIProvider[]).map((p) => (
                <option key={p} value={p}>
                  {PROVIDER_DEFAULTS[p].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11.5px] font-semibold text-[var(--ink-muted)]">
              API Key {!providerMeta.needsKey && '(Optional)'}
            </label>
            <input
              type="password"
              value={settings.aiConfig.apiKey}
              onChange={(e) => patchAI({ apiKey: e.target.value })}
              placeholder={providerMeta.placeholder}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--app-bg)] px-3 py-2.5 text-[14px] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-[var(--ink-muted)]">
                Model
              </label>
              <input
                type="text"
                value={settings.aiConfig.model}
                onChange={(e) => patchAI({ model: e.target.value })}
                placeholder={providerMeta.model}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--app-bg)] px-3 py-2.5 text-[13.5px] outline-none focus:border-[var(--accent)]"
              />
            </div>

            {settings.aiConfig.provider === 'custom' && (
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-[var(--ink-muted)]">
                  Base URL
                </label>
                <input
                  type="url"
                  value={settings.aiConfig.baseUrl ?? ''}
                  onChange={(e) => patchAI({ baseUrl: e.target.value })}
                  placeholder="http://localhost:11434/v1"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--app-bg)] px-3 py-2.5 text-[13.5px] outline-none focus:border-[var(--accent)]"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={testing || (providerMeta.needsKey && !settings.aiConfig.apiKey.trim())}
            onClick={handleTest}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-2.5 text-[13.5px] font-semibold text-white transition active:scale-[0.98] disabled:opacity-50"
          >
            {testing ? 'Testing…' : 'Test Connection'}
          </button>

          {testResult && (
            <p
              className={`rounded-xl px-3 py-2 text-[12.5px] font-medium ${
                testResult.ok
                  ? 'bg-[#dff3ea] text-[#1c5c42]'
                  : 'bg-red-50 text-red-700'
              }`}
            >
              {testResult.message}
            </p>
          )}
        </div>
      </section>

      {/* Reading helpers */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs space-y-3">
        <h2 className="text-[15px] font-bold">Reading Helpers</h2>
        <div className="py-1">
          <div className="mb-2 flex items-center justify-between text-[13.5px]">
            <span className="font-medium">Daily reading goal</span>
            <span className="font-bold text-[var(--accent)] tabular-nums">{dailyGoal} min</span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {[5, 10, 15, 20, 30].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setDailyGoal(m)
                  updateDailyGoal(m)
                }}
                className={`rounded-xl py-1.5 text-[12px] font-semibold transition ${
                  dailyGoal === m
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--app-bg)] text-[var(--ink-muted)]'
                }`}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>
        <label className="flex items-center justify-between gap-3 py-1">
          <div>
            <div className="text-[14px] font-medium">Show tap-a-word hint</div>
            <div className="text-[12px] text-[var(--ink-muted)]">
              Gentle pill at the top when opening a book
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.showTapHint}
            onChange={(e) => patch({ showTapHint: e.target.checked })}
            className="h-5 w-5 accent-[var(--accent)]"
          />
        </label>
        <label className="flex items-center justify-between gap-3 py-1">
          <div>
            <div className="text-[14px] font-medium">Underline saved words</div>
            <div className="text-[12px] text-[var(--ink-muted)]">
              Soft dotted underline on words in your vocabulary list
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.highlightActiveSentence}
            onChange={(e) => patch({ highlightActiveSentence: e.target.checked })}
            className="h-5 w-5 accent-[var(--accent)]"
          />
        </label>
      </section>

      {/* Data actions */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs space-y-2.5">
        <h2 className="text-[15px] font-bold">Your Data</h2>
        <button
          type="button"
          disabled={savedWords.length === 0}
          onClick={handleExportVocab}
          className="flex w-full items-center justify-between rounded-2xl bg-[var(--app-bg)] px-4 py-3 text-[13.5px] font-semibold transition hover:bg-[var(--surface-muted)] disabled:opacity-50"
        >
          <span className="flex items-center gap-2.5">
            <Download className="h-4 w-4 text-[var(--accent)]" />
            Export saved words as CSV
          </span>
          <span className="text-[12px] text-[var(--ink-muted)]">{savedWords.length} words</span>
        </button>

        <button
          type="button"
          onClick={handleClearCache}
          className="flex w-full items-center justify-between rounded-2xl bg-[var(--app-bg)] px-4 py-3 text-[13.5px] font-semibold transition hover:bg-[var(--surface-muted)]"
        >
          <span className="flex items-center gap-2.5">
            <Trash2 className="h-4 w-4 text-[#857c70]" />
            {cacheCleared ? 'Definition cache cleared!' : 'Clear cached definitions'}
          </span>
        </button>
      </section>
    </div>
  )
}
