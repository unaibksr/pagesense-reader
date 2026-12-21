import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import {
  DEFAULT_SETTINGS,
  type BookChapter,
  type BookHighlight,
  type BookMeta,
  type ReaderSettings,
  type SavedWord,
  type TocItem,
  type WordDefinitionResult,
} from '../types'

interface StoredBookContent {
  id: string
  chapters?: BookChapter[]
  toc?: TocItem[]
  pdfData?: ArrayBuffer
}

interface CachedDefinition {
  key: string
  result: WordDefinitionResult
}

interface PageSenseDB extends DBSchema {
  books: {
    key: string
    value: BookMeta
  }
  bookContents: {
    key: string
    value: StoredBookContent
  }
  savedWords: {
    key: string
    value: SavedWord
  }
  highlights: {
    key: string
    value: BookHighlight
  }
  definitionCache: {
    key: string
    value: CachedDefinition
  }
}

const DB_NAME = 'pagesense-reader-db'
const DB_VERSION = 1
const SETTINGS_KEY = 'pagesense-settings-v1'

let dbPromise: Promise<IDBPDatabase<PageSenseDB>> | null = null

function getDB(): Promise<IDBPDatabase<PageSenseDB>> {
  if (!dbPromise) {
    dbPromise = openDB<PageSenseDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('books')) {
          db.createObjectStore('books', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('bookContents')) {
          db.createObjectStore('bookContents', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('savedWords')) {
          db.createObjectStore('savedWords', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('highlights')) {
          db.createObjectStore('highlights', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('definitionCache')) {
          db.createObjectStore('definitionCache', { keyPath: 'key' })
        }
      },
    })
  }
  return dbPromise
}

// --- Settings (localStorage for instant synchronous boot) ---
export function loadSettings(): ReaderSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return DEFAULT_SETTINGS
    const parsed = JSON.parse(raw) as Partial<ReaderSettings>
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      aiConfig: {
        ...DEFAULT_SETTINGS.aiConfig,
        ...(parsed.aiConfig ?? {}),
      },
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveSettings(settings: ReaderSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // ignore storage quota errors
  }
}

// --- Books ---
export async function getAllBooks(): Promise<BookMeta[]> {
  const db = await getDB()
  const books = await db.getAll('books')
  return books.sort((a, b) => (b.lastOpenedAt || b.addedAt) - (a.lastOpenedAt || a.addedAt))
}

export async function saveBook(
  meta: BookMeta,
  content: Omit<StoredBookContent, 'id'>,
): Promise<void> {
  const db = await getDB()
  const tx = db.transaction(['books', 'bookContents'], 'readwrite')
  await Promise.all([
    tx.objectStore('books').put(meta),
    tx.objectStore('bookContents').put({ id: meta.id, ...content }),
    tx.done,
  ])
}

export async function updateBookMeta(meta: BookMeta): Promise<void> {
  const db = await getDB()
  await db.put('books', meta)
}

export async function getBookContent(id: string): Promise<StoredBookContent | undefined> {
  const db = await getDB()
  return db.get('bookContents', id)
}

export async function deleteBook(id: string): Promise<void> {
  const db = await getDB()
  const tx = db.transaction(['books', 'bookContents', 'highlights'], 'readwrite')
  await tx.objectStore('books').delete(id)
  await tx.objectStore('bookContents').delete(id)
  const allHighlights = await tx.objectStore('highlights').getAll()
  for (const h of allHighlights) {
    if (h.bookId === id) {
      await tx.objectStore('highlights').delete(h.id)
    }
  }
  await tx.done
}

// --- Saved Vocabulary ---
export async function getAllSavedWords(): Promise<SavedWord[]> {
  const db = await getDB()
  const words = await db.getAll('savedWords')
  return words.sort((a, b) => b.savedAt - a.savedAt)
}

export async function saveWord(word: SavedWord): Promise<void> {
  const db = await getDB()
  await db.put('savedWords', word)
}

export async function deleteSavedWord(id: string): Promise<void> {
  const db = await getDB()
  await db.delete('savedWords', id)
}

// --- Highlights ---
export async function getBookHighlights(bookId: string): Promise<BookHighlight[]> {
  const db = await getDB()
  const all = await db.getAll('highlights')
  return all.filter((h) => h.bookId === bookId).sort((a, b) => b.createdAt - a.createdAt)
}

export async function saveHighlight(highlight: BookHighlight): Promise<void> {
  const db = await getDB()
  await db.put('highlights', highlight)
}

export async function deleteHighlight(id: string): Promise<void> {
  const db = await getDB()
  await db.delete('highlights', id)
}

// --- Definition Cache ---
export async function getCachedDefinition(key: string): Promise<WordDefinitionResult | undefined> {
  try {
    const db = await getDB()
    const item = await db.get('definitionCache', key)
    return item?.result
  } catch {
    return undefined
  }
}

export async function putCachedDefinition(
  key: string,
  result: WordDefinitionResult,
): Promise<void> {
  try {
    const db = await getDB()
    await db.put('definitionCache', { key, result })
  } catch {
    // ignore
  }
}

export async function clearDefinitionCache(): Promise<void> {
  const db = await getDB()
  await db.clear('definitionCache')
}
