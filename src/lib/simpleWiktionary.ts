/**
 * Simple English Wiktionary fetcher & parser.
 * Simple English Wiktionary (simple.wiktionary.org) is written specifically in
 * Basic / Simple English (~A1–B2), making it far easier to understand than
 * standard academic dictionary glosses — with zero API key required.
 */

export interface SimpleWikiSense {
  partOfSpeech: string
  definition: string
  example?: string
}

export interface SimpleWikiEntry {
  word: string
  phonetic?: string
  synonyms: string[]
  senses: SimpleWikiSense[]
}

const VALID_POS = new Set([
  'noun',
  'verb',
  'adjective',
  'adverb',
  'preposition',
  'conjunction',
  'pronoun',
  'interjection',
  'determiner',
  'article',
])

const SKIP_SECTIONS = new Set([
  'pronunciation',
  'etymology',
  'origin',
  'word parts',
  'homophones',
  'translations',
  'derived terms',
  'related words',
  'related terms',
  'see also',
  'antonyms',
  'anagrams',
  'references',
  'usage notes',
  'coordinate terms',
  'hyponyms',
  'hypernyms',
])

function cleanLine(raw: string): string {
  return raw
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/\([^)]*(?:countable|uncountable|transitive|intransitive|US|UK|AU|NZ|CA|plural|singular|informal|slang|figurative|literally|rare|archaic|dated|obsolete|usually|especially|formal|literary|Brit|Amer|grammar|computing|medicine|biology|chemistry|physics|math|music|law|sport|sports)[^)]*\)/gi, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\b(?:countable|uncountable|transitive|intransitive)\b/gi, '')
    .replace(/^\s*[-*•#:\d.]+\s*/, '')
    .replace(/^[,;:\-–—\s]+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function splitDefAndExample(line: string, targetWord: string): { def: string; example?: string } {
  const cleaned = cleanLine(line)
  if (!cleaned) return { def: '' }

  // Split into sentences
  const sentences = cleaned
    .split(/(?<=[.!?])\s+(?=[A-Z"“'])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4)

  if (sentences.length === 0) return { def: cleaned }

  const def = sentences[0]
  // Second sentence is usually an example sentence in Simple Wiktionary
  const maybeEx = sentences.slice(1).find((s) => {
    const lower = s.toLowerCase()
    const w = targetWord.toLowerCase()
    return (
      s.length >= 10 &&
      s.length <= 180 &&
      (lower.includes(w) || lower.includes(w.slice(0, Math.max(4, w.length - 1)))) &&
      !lower.startsWith('see ') &&
      !lower.startsWith('compare ')
    )
  })

  return { def, example: maybeEx }
}

function extractIpa(sectionText: string): string | undefined {
  const m = sectionText.match(/\/[^/\n]{2,32}\//)
  return m ? m[0] : undefined
}

function extractSynonyms(sectionText: string): string[] {
  const tokens = sectionText
    .replace(/==+[^=]+==+/g, '')
    .split(/[\n,;•·]+/)
    .map((t) =>
      t
        .replace(/\([^)]*\)/g, '')
        .replace(/^\s*[-*]\s*/, '')
        .trim()
        .toLowerCase(),
    )
    .filter((t) => t.length >= 2 && t.length <= 18 && /^[a-z][a-z\s'-]*$/.test(t))
  return Array.from(new Set(tokens)).slice(0, 6)
}

function looksLikeDefinition(text: string): boolean {
  if (!text || text.length < 8) return false
  const lower = text.toLowerCase().trim()
  // Skip IPA lines, hyphenation lines, plural/tense stub redirects, and bare cross-references
  if (
    lower.includes('ipa (key)') ||
    lower.includes('hyphenation:') ||
    lower.startsWith('enpr:') ||
    lower.startsWith('audio ') ||
    lower.startsWith('see ') ||
    lower.startsWith('see also') ||
    lower.startsWith('compare ') ||
    lower.startsWith('compare with') ||
    /^(plural|simple past|past tense|past participle|present participle|third-person|comparative|superlative|alternative (?:spelling|form)|variant|misspelling|eye dialect|clipping|abbreviation|acronym|initialism|diminutive|contraction|inflection|gerund|dated form|obsolete form|archaic form|synonym|antonym) of\b/.test(lower)
  ) {
    return false
  }
  return /[a-z]{2,}/i.test(text)
}

export function parseSimpleWiktionaryExtract(title: string, extract: string): SimpleWikiEntry | null {
  if (!extract || !extract.trim()) return null

  const lines = extract.split('\n')
  let currentPos = ''
  let currentSub = ''
  let phonetic: string | undefined
  const synonyms: string[] = []
  const senses: SimpleWikiSense[] = []

  let subBuffer: string[] = []
  const flushSub = () => {
    const joined = subBuffer.join('\n')
    if (currentSub === 'pronunciation' && !phonetic) {
      phonetic = extractIpa(joined)
    } else if (currentSub === 'synonyms') {
      synonyms.push(...extractSynonyms(joined))
    }
    subBuffer = []
  }

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (!trimmed) continue

    const headingMatch = trimmed.match(/^(={2,4})\s*([^=]+?)\s*\1$/)
    if (headingMatch) {
      flushSub()
      const level = headingMatch[1].length
      const heading = headingMatch[2].trim().toLowerCase()

      if (VALID_POS.has(heading)) {
        currentPos = heading
        currentSub = ''
      } else if (SKIP_SECTIONS.has(heading) || heading === 'synonyms') {
        currentSub = heading
      } else if (level === 2) {
        currentPos = ''
        currentSub = heading
      } else {
        currentSub = heading
      }
      continue
    }

    if (currentSub === 'pronunciation' || currentSub === 'synonyms') {
      subBuffer.push(trimmed)
      continue
    }

    if (currentPos && !currentSub) {
      const { def, example } = splitDefAndExample(trimmed, title)
      if (!looksLikeDefinition(def)) continue
      // Avoid adding standalone example lines as definitions
      const wLower = title.toLowerCase()
      const startsLikeExample =
        /^(he|she|they|we|i|you|their|his|her|our|my|your|it)\s+\w+/i.test(def) ||
        /^"/.test(def) ||
        (def.toLowerCase().includes(wLower) &&
          /[.!?]$/.test(def) &&
          !/^(a|an|the|to|someone|something|one|used)\b/i.test(def))
      if (startsLikeExample && senses.length > 0 && senses[senses.length - 1].partOfSpeech === currentPos) {
        if (!senses[senses.length - 1].example && def.length >= 10 && def.length <= 165) {
          senses[senses.length - 1].example = def
        }
        continue
      }
      senses.push({
        partOfSpeech: currentPos,
        definition: def,
        example,
      })
    }
  }
  flushSub()

  if (!senses.length) return null

  return {
    word: title,
    phonetic,
    synonyms: Array.from(new Set(synonyms)).slice(0, 6),
    senses,
  }
}

/**
 * Queries Simple English Wiktionary for candidate word forms in ONE single batched request.
 */
export async function fetchSimpleWiktionary(candidates: string[]): Promise<SimpleWikiEntry | null> {
  const unique = Array.from(
    new Set(candidates.map((c) => c.toLowerCase().trim()).filter((c) => c.length >= 2)),
  ).slice(0, 4)
  if (!unique.length) return null

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 5000)

  try {
    const titles = unique.join('|')
    const url =
      `https://simple.wiktionary.org/w/api.php?action=query&prop=extracts&explaintext=1` +
      `&redirects=1&format=json&origin=*&titles=${encodeURIComponent(titles)}`
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) return null

    const contentType = res.headers.get('content-type') ?? ''
    if (!contentType.includes('json')) return null

    const json = (await res.json()) as {
      query?: { pages?: Record<string, { title?: string; extract?: string; missing?: string }> }
    }
    const pages = Object.values(json.query?.pages ?? {})
    if (!pages.length) return null

    // Prefer exact match of the first candidate that actually has parsed senses
    for (const cand of unique) {
      const page = pages.find(
        (p) => !('missing' in p) && p.title?.toLowerCase() === cand && p.extract,
      )
      if (page?.extract && page.title) {
        const parsed = parseSimpleWiktionaryExtract(page.title, page.extract)
        if (parsed) return parsed
      }
    }

    // Fallback to any returned valid page
    for (const page of pages) {
      if (!('missing' in page) && page.extract && page.title) {
        const parsed = parseSimpleWiktionaryExtract(page.title, page.extract)
        if (parsed) return parsed
      }
    }

    return null
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}
