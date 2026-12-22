export type BookFormat = 'epub' | 'pdf' | 'txt'

export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'

export type ReaderTheme = 'paper' | 'sepia' | 'mist' | 'night' | 'oled'

export type ReaderFont = 'literata' | 'lora' | 'inter' | 'dyslexic' | 'system'

export type ReadingMode = 'scroll' | 'paginated'

export type DictionaryMode = 'smart' | 'ai' | 'offline'

export type AIProvider = 'gemini' | 'openai' | 'anthropic' | 'groq' | 'custom'

export interface TocItem {
  id: string
  label: string
  chapterIndex: number
  href?: string
  pageNumber?: number
}

export interface BookChapter {
  id: string
  title: string
  html: string
  plainText: string
  href?: string
}

export interface BookMeta {
  id: string
  title: string
  author: string
  format: BookFormat
  coverUrl?: string
  addedAt: number
  lastOpenedAt: number
  totalUnits: number // chapter count for EPUB/TXT, page count for PDF
  progressUnit: number // current chapterIndex (0-based) or PDF pageNumber (1-based)
  progressRatio: number // 0..1 overall reading progress
  scrollPercent?: number // 0..1 within current chapter
  pageWithinChapter?: number
  isSample?: boolean
  fileSize?: number
  language?: string
  description?: string
}

export interface BookHighlight {
  id: string
  bookId: string
  unitIndex: number // chapter index or PDF page number (1-based)
  word: string
  sentence: string
  meaning: string
  cefrLevel: CefrLevel
  color: 'amber' | 'sage' | 'sky' | 'rose'
  createdAt: number
}

export interface WordContextRequest {
  word: string
  cleanWord: string
  sentence: string
  paragraph?: string
  bookTitle?: string
  targetLevel: CefrLevel
  dictionaryMode: DictionaryMode
  aiConfig: AIProviderConfig
}

export interface SenseItem {
  partOfSpeech: string
  definition: string
  simpleDefinition: string
  example?: string
  synonyms?: string[]
  cefrLevel: CefrLevel
  score?: number
}

export interface WordDefinitionResult {
  word: string
  lemma?: string
  phonetic?: string
  partOfSpeech: string
  cefrLevel: CefrLevel
  meaning: string // Easy-to-understand contextual meaning (default B1, A1–B1 plain English)
  originalDefinition?: string // Raw dictionary gloss if different
  simpleSynonyms: string[]
  exampleInContext: string // Fresh easy example matching this sense
  whyHere?: string // Short helpful note explaining how context shapes this meaning
  source: 'ai' | 'context-api' | 'offline' | 'fallback'
  sourceLabel: string
  otherMeanings: SenseItem[]
  fetchedAt: number
}

export interface SavedWord {
  id: string
  word: string
  lemma?: string
  phonetic?: string
  partOfSpeech: string
  cefrLevel: CefrLevel
  meaning: string
  simpleSynonyms: string[]
  exampleInContext: string
  whyHere?: string
  sentence: string // Exact sentence from the book
  bookId: string
  bookTitle: string
  unitIndex: number
  savedAt: number
  mastered: boolean
  reviewCount: number
}

export interface AIProviderConfig {
  provider: AIProvider
  apiKey: string
  model: string
  baseUrl?: string
}

export interface ReaderSettings {
  theme: ReaderTheme
  font: ReaderFont
  fontSize: number // px: 14..28
  lineHeight: number // 1.4..2.1
  marginX: number // px: 14..44
  readingMode: ReadingMode
  targetCefr: CefrLevel
  dictionaryMode: DictionaryMode
  showTapHint: boolean
  highlightActiveSentence: boolean
  aiConfig: AIProviderConfig
}

export const DEFAULT_AI_CONFIG: AIProviderConfig = {
  provider: 'gemini',
  apiKey: '',
  model: 'gemini-2.0-flash',
  baseUrl: '',
}

export const DEFAULT_SETTINGS: ReaderSettings = {
  theme: 'paper',
  font: 'literata',
  fontSize: 19,
  lineHeight: 1.72,
  marginX: 20,
  readingMode: 'scroll',
  targetCefr: 'B1',
  dictionaryMode: 'smart',
  showTapHint: true,
  highlightActiveSentence: true,
  aiConfig: DEFAULT_AI_CONFIG,
}
