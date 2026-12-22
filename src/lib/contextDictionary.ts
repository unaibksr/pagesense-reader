import type {
  AIProviderConfig,
  CefrLevel,
  SenseItem,
  WordContextRequest,
  WordDefinitionResult,
} from '../types'
import {
  INFLECTION_TO_OFFLINE,
  OFFLINE_LEXICON,
  type OfflineEntry,
  type OfflineSense,
} from './offlineLexicon'
import {
  isUnhelpfulDefinition,
  looksHardToRead,
  simplifySynonyms,
  toEasyEnglish,
} from './plainEnglish'
import { fetchSimpleWiktionary } from './simpleWiktionary'
import { getCachedDefinition, putCachedDefinition } from './storage'

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
  'from', 'as', 'is', 'was', 'are', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
  'do', 'does', 'did', 'it', 'its', 'this', 'that', 'these', 'those', 'he', 'she', 'they',
  'we', 'you', 'i', 'me', 'him', 'her', 'them', 'us', 'my', 'your', 'his', 'our', 'their',
  'not', 'no', 'so', 'if', 'then', 'than', 'when', 'where', 'while', 'which', 'who', 'what',
  'how', 'very', 'just', 'into', 'out', 'up', 'down', 'over', 'under', 'also', 'can', 'will',
  'would', 'could', 'should', 'may', 'might', 'must', 'about', 'there', 'here', 'some', 'any',
])

const A1_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'good', 'bad', 'big', 'small', 'hot', 'cold', 'new',
  'old', 'day', 'night', 'time', 'year', 'way', 'man', 'woman', 'child', 'hand', 'eye', 'head',
  'house', 'home', 'room', 'door', 'water', 'food', 'book', 'name', 'work', 'life', 'world',
  'go', 'come', 'see', 'look', 'say', 'tell', 'know', 'think', 'want', 'need', 'make', 'take',
  'give', 'get', 'find', 'keep', 'put', 'use', 'sit', 'stand', 'walk', 'run', 'eat', 'drink',
  'sleep', 'read', 'write', 'open', 'close', 'warm', 'cool', 'soft', 'hard', 'long', 'short',
  'light', 'dark', 'well', 'fine', 'kind', 'bank', 'wind', 'watch', 'tree', 'river', 'flower',
  'dog', 'cat', 'bird', 'fish', 'rain', 'snow', 'sun', 'moon', 'star', 'sky', 'fire', 'air',
  'money', 'pay', 'buy', 'love', 'like', 'help', 'live', 'leave', 'move', 'play', 'wait', 'stop',
  'start', 'turn', 'blue', 'red', 'green', 'white', 'black', 'happy', 'sad', 'quiet', 'loud',
  'fast', 'slow', 'near', 'far', 'early', 'late', 'note', 'rest', 'draw', 'rose', 'spring',
])

function hashString(input: string): string {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(36)
}

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z]{2,}/g) ?? []).filter((w) => !STOP_WORDS.has(w))
}

function lightStem(word: string): string {
  if (word.length <= 3) return word
  if (word.endsWith('ies') && word.length > 4) return word.slice(0, -3) + 'y'
  if (word.endsWith('ing') && word.length > 5) return word.slice(0, -3)
  if (word.endsWith('ed') && word.length > 4) return word.slice(0, -2)
  if (word.endsWith('es') && word.length > 4) return word.slice(0, -2)
  if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3) return word.slice(0, -1)
  return word
}

function candidateLemmas(word: string): string[] {
  const w = word.toLowerCase().trim()
  const out: string[] = [w]
  if (INFLECTION_TO_OFFLINE[w]) out.push(INFLECTION_TO_OFFLINE[w])
  if (w.endsWith('ies') && w.length > 4) out.push(w.slice(0, -3) + 'y')
  if (w.endsWith('ing') && w.length > 5) {
    const stem = w.slice(0, -3)
    out.push(stem, stem + 'e')
    if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
      out.push(stem.slice(0, -1))
    }
  }
  if (w.endsWith('ed') && w.length > 4) {
    const stem = w.slice(0, -2)
    out.push(stem, stem + 'e')
    if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
      out.push(stem.slice(0, -1))
    }
  }
  if (w.endsWith('ied') && w.length > 4) out.push(w.slice(0, -3) + 'y')
  if (w.endsWith('es') && w.length > 4) out.push(w.slice(0, -2))
  if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) out.push(w.slice(0, -1))
  if (w.endsWith('ly') && w.length > 4) out.push(w.slice(0, -2))
  if (w.endsWith('er') && w.length > 4) out.push(w.slice(0, -2), w.slice(0, -1))
  if (w.endsWith('est') && w.length > 5) out.push(w.slice(0, -3), w.slice(0, -2))
  return Array.from(new Set(out))
}

function estimateCefr(word: string, definitionLength = 0): CefrLevel {
  const w = word.toLowerCase()
  if (A1_WORDS.has(w)) return 'A1'
  if (w.length <= 5 && definitionLength < 65) return 'A2'
  if (w.length <= 7) return 'B1'
  if (w.length <= 10) return 'B2'
  if (w.length <= 13) return 'C1'
  return 'C2'
}

export function simplifyDefinition(raw: string, targetLevel: CefrLevel, partOfSpeech?: string): string {
  return toEasyEnglish(raw, targetLevel, partOfSpeech)
}

/**
 * Infers likely parts of speech from the surrounding words in the sentence.
 */
function inferLikelyPos(cleanWord: string, sentence: string): Record<string, number> {
  const boost: Record<string, number> = {
    noun: 0,
    verb: 0,
    adjective: 0,
    adverb: 0,
  }
  const tokens = sentence.toLowerCase().match(/[a-z'’]+/g) ?? []
  const idx = tokens.findIndex((t) => t.replace(/['’]s$/, '') === cleanWord)
  const prev = idx > 0 ? tokens[idx - 1] : ''
  const next = idx >= 0 && idx < tokens.length - 1 ? tokens[idx + 1] : ''

  // Morphological hints
  if (cleanWord.endsWith('ly') && cleanWord.length > 4) boost.adverb += 4
  if (cleanWord.endsWith('ing')) boost.verb += 2.2
  if (cleanWord.endsWith('ed')) boost.verb += 2.4
  if (cleanWord.endsWith('tion') || cleanWord.endsWith('ment') || cleanWord.endsWith('ness')) {
    boost.noun += 3
  }
  if (cleanWord.endsWith('ful') || cleanWord.endsWith('ous') || cleanWord.endsWith('ive')) {
    boost.adjective += 3
  }

  // Previous word syntax hints
  if (['the', 'a', 'an', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that', 'these', 'those', 'some', 'any', 'no', 'every'].includes(prev)) {
    boost.noun += 2.5
    boost.adjective += 1.2
  }
  if (['to', 'will', 'would', 'can', 'could', 'shall', 'should', 'may', 'might', 'must', 'did', 'does', 'do', 'not', "didn't", "couldn't", "wouldn't"].includes(prev)) {
    boost.verb += 3.0
  }
  if (['i', 'you', 'he', 'she', 'it', 'we', 'they'].includes(prev)) {
    boost.verb += 2.6
  }
  if (['very', 'so', 'quite', 'too', 'rather', 'pretty', 'really', 'is', 'was', 'are', 'were', 'felt', 'feels', 'looked', 'looks', 'seemed', 'became'].includes(prev)) {
    boost.adjective += 2.4
    boost.adverb += 1.0
  }
  if (['in', 'on', 'at', 'by', 'along', 'across', 'from', 'into', 'toward', 'towards', 'through', 'near', 'beside', 'under', 'over', 'of'].includes(prev)) {
    boost.noun += 1.6
  }

  // Next word syntax hints
  if (['of', 'was', 'were', 'is', 'are', 'had', 'has'].includes(next)) {
    boost.noun += 1.3
  }
  if (['up', 'out', 'down', 'away', 'back', 'him', 'her', 'them', 'it', 'me', 'us'].includes(next)) {
    boost.verb += 1.6
  }

  return boost
}

function scoreOfflineSense(
  sense: OfflineSense,
  sentenceTokens: Set<string>,
  sentenceLower: string,
  posBoost: Record<string, number>,
): number {
  let score = posBoost[sense.pos] ?? 0
  for (const cue of sense.cues) {
    if (cue.includes(' ')) {
      if (sentenceLower.includes(cue)) score += 4.5
    } else if (sentenceTokens.has(cue) || sentenceTokens.has(lightStem(cue))) {
      score += 3.2
    }
  }
  return score
}

function buildOfflineResult(
  rawWord: string,
  entry: OfflineEntry,
  sentence: string,
  targetLevel: CefrLevel,
): WordDefinitionResult {
  const sentenceLower = sentence.toLowerCase()
  const rawTokens = sentenceLower.match(/[a-z]{2,}/g) ?? []
  const sentenceTokens = new Set<string>()
  for (const t of rawTokens) {
    sentenceTokens.add(t)
    sentenceTokens.add(lightStem(t))
  }
  const posBoost = inferLikelyPos(rawWord.toLowerCase(), sentence)

  const ranked = entry.senses
    .map((sense) => ({
      sense,
      score: scoreOfflineSense(sense, sentenceTokens, sentenceLower, posBoost),
    }))
    .sort((a, b) => b.score - a.score)

  const winner = ranked[0].sense
  const chosenMeaning =
    targetLevel === 'A1' && winner.simpleA1
      ? winner.simpleA1
      : targetLevel === 'A1' || targetLevel === 'A2' || targetLevel === 'B1'
        ? toEasyEnglish(winner.meaning, targetLevel, winner.pos)
        : winner.meaning

  const otherMeanings: SenseItem[] = ranked.slice(1).map(({ sense, score }) => ({
    partOfSpeech: sense.pos,
    definition: sense.meaning,
    simpleDefinition:
      targetLevel === 'A1' && sense.simpleA1
        ? sense.simpleA1
        : toEasyEnglish(sense.meaning, targetLevel, sense.pos),
    example: sense.example,
    synonyms: simplifySynonyms(sense.synonyms, rawWord),
    cefrLevel: sense.cefr,
    score,
  }))

  return {
    word: rawWord,
    lemma: entry.lemma,
    phonetic: entry.phonetic,
    partOfSpeech: winner.pos,
    cefrLevel: winner.cefr,
    meaning: chosenMeaning,
    simpleSynonyms: simplifySynonyms(winner.synonyms, rawWord),
    exampleInContext: winner.example,
    whyHere: winner.whyHere,
    source: 'offline',
    sourceLabel: ranked[0].score > 2 ? 'Context Match' : 'Offline Dictionary',
    otherMeanings,
    fetchedAt: Date.now(),
  }
}

function findOfflineEntry(cleanWord: string): OfflineEntry | undefined {
  const direct = OFFLINE_LEXICON[cleanWord]
  if (direct) return direct
  const mapped = INFLECTION_TO_OFFLINE[cleanWord]
  if (mapped && OFFLINE_LEXICON[mapped]) return OFFLINE_LEXICON[mapped]
  return undefined
}

// --- Free Dictionary API response types ---
interface FreeDictEntry {
  word: string
  phonetic?: string
  phonetics?: Array<{ text?: string; audio?: string }>
  meanings: Array<{
    partOfSpeech: string
    definitions: Array<{
      definition: string
      example?: string
      synonyms?: string[]
    }>
    synonyms?: string[]
  }>
}

async function fetchFreeDictionary(word: string): Promise<FreeDictEntry[] | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 5500)
  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
      { signal: controller.signal },
    )
    if (!res.ok) return null
    const data = (await res.json()) as FreeDictEntry[]
    return Array.isArray(data) && data.length > 0 ? data : null
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

async function fetchDatamuseSynonyms(word: string): Promise<string[]> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 3200)
  try {
    const res = await fetch(
      `https://api.datamuse.com/words?rel_syn=${encodeURIComponent(word)}&max=6`,
      { signal: controller.signal },
    )
    if (!res.ok) return []
    const data = (await res.json()) as Array<{ word?: string }>
    return data.map((d) => d.word ?? '').filter(Boolean)
  } catch {
    return []
  } finally {
    clearTimeout(timeout)
  }
}

async function lookupViaSimpleWiktionary(
  req: WordContextRequest,
): Promise<WordDefinitionResult | null> {
  const candidates = candidateLemmas(req.cleanWord)
  const entry = await fetchSimpleWiktionary(candidates)
  if (!entry || !entry.senses.length) return null

  const posBoost = inferLikelyPos(req.cleanWord, req.sentence)
  const ctxStems = new Set(tokenize(req.sentence).map(lightStem))
  ctxStems.delete(lightStem(req.cleanWord))
  ctxStems.delete(lightStem(entry.word.toLowerCase()))

  const scored: SenseItem[] = entry.senses.map((s, idx) => {
    const defStems = tokenize(`${s.definition} ${s.example ?? ''}`).map(lightStem)
    let overlap = 0
    const seen = new Set<string>()
    for (const st of defStems) {
      if (ctxStems.has(st) && !seen.has(st)) {
        seen.add(st)
        overlap += 3.0
      }
    }
    const posScore = posBoost[s.partOfSpeech] ?? 0
    const commonBoost = Math.max(0, 2.0 - idx * 0.4)
    const exBoost = s.example ? 0.5 : 0
    const unhelpfulPenalty = isUnhelpfulDefinition(s.definition, entry.word) ? -5.0 : 0

    const simpleDef = simplifyDefinition(s.definition, req.targetLevel, s.partOfSpeech)
    return {
      partOfSpeech: s.partOfSpeech,
      definition: s.definition,
      simpleDefinition: simpleDef,
      example: s.example,
      synonyms: [],
      cefrLevel: estimateCefr(entry.word, s.definition.length),
      score: overlap + posScore + commonBoost + exBoost + unhelpfulPenalty,
    }
  })

  scored.sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
  const best = scored[0]
  if (isUnhelpfulDefinition(best.simpleDefinition, entry.word)) return null

  const easySyns = simplifySynonyms(entry.synonyms, entry.word)
  const otherMeanings: SenseItem[] = []
  const seen = new Set([best.simpleDefinition.toLowerCase()])
  for (const s of scored.slice(1)) {
    const key = s.simpleDefinition.toLowerCase()
    if (!seen.has(key) && !isUnhelpfulDefinition(s.simpleDefinition, entry.word)) {
      seen.add(key)
      otherMeanings.push(s)
    }
    if (otherMeanings.length >= 4) break
  }

  return {
    word: req.word,
    lemma: entry.word.toLowerCase(),
    phonetic: entry.phonetic,
    partOfSpeech: best.partOfSpeech,
    cefrLevel: best.cefrLevel,
    meaning: best.simpleDefinition,
    originalDefinition: best.definition !== best.simpleDefinition ? best.definition : undefined,
    simpleSynonyms: easySyns,
    exampleInContext:
      best.example || `In this sentence, "${req.word}" means: ${best.simpleDefinition.toLowerCase()}`,
    whyHere:
      (best.score ?? 0) >= 4.0
        ? `Matched as a ${best.partOfSpeech} using easy English for your sentence.`
        : `Simple English ${best.partOfSpeech} meaning for this sentence.`,
    source: 'context-api',
    sourceLabel: 'Simple English',
    otherMeanings,
    fetchedAt: Date.now(),
  }
}

async function lookupViaFreeApi(req: WordContextRequest): Promise<WordDefinitionResult | null> {
  const candidates = candidateLemmas(req.cleanWord)
  let entries: FreeDictEntry[] | null = null
  let matchedWord = req.cleanWord

  for (const cand of candidates.slice(0, 4)) {
    const data = await fetchFreeDictionary(cand)
    if (data) {
      entries = data
      matchedWord = cand
      break
    }
  }
  if (!entries) return null

  const firstEntry = entries[0]
  const phonetic =
    firstEntry.phonetic || firstEntry.phonetics?.find((p) => p.text)?.text || undefined

  const posBoost = inferLikelyPos(req.cleanWord, req.sentence)
  const ctxStems = new Set(tokenize(req.sentence).map(lightStem))
  ctxStems.delete(lightStem(req.cleanWord))
  ctxStems.delete(lightStem(matchedWord))

  const allSenses: SenseItem[] = []
  for (const entry of entries) {
    for (const m of entry.meanings) {
      const pos = m.partOfSpeech.toLowerCase()
      const baseSynonyms = m.synonyms ?? []
      m.definitions.forEach((d, defIdx) => {
        const rawDef = d.definition
        const defStems = tokenize(
          `${rawDef} ${d.example ?? ''} ${(d.synonyms ?? []).join(' ')}`,
        ).map(lightStem)

        // Score lexical overlap with context sentence (Lesk-inspired)
        let overlap = 0
        const seen = new Set<string>()
        for (const s of defStems) {
          if (ctxStems.has(s) && !seen.has(s)) {
            seen.add(s)
            overlap += 3.0
          }
        }

        // Slight preference for first (more common) definitions & matching POS
        const commonnessBoost = Math.max(0, 2.2 - defIdx * 0.45)
        const pBoost = posBoost[pos] ?? 0
        const exampleBoost = d.example ? 0.35 : 0
        const totalScore = overlap + commonnessBoost + pBoost + exampleBoost

        const mergedSyns = simplifySynonyms(
          [...(d.synonyms ?? []), ...baseSynonyms],
          matchedWord,
        )
        const simple = simplifyDefinition(rawDef, req.targetLevel, pos)
        const unhelpfulPenalty = isUnhelpfulDefinition(rawDef, matchedWord) ? -6.0 : 0

        allSenses.push({
          partOfSpeech: pos,
          definition: rawDef,
          simpleDefinition: simple,
          example: d.example,
          synonyms: mergedSyns,
          cefrLevel: estimateCefr(matchedWord, rawDef.length),
          score: totalScore + unhelpfulPenalty,
        })
      })
    }
  }

  if (!allSenses.length) return null

  allSenses.sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
  const best = allSenses[0]

  // If no simple synonyms were returned, fetch friendly synonyms from Datamuse
  let easySynonyms = best.synonyms ?? []
  if (easySynonyms.length === 0) {
    const dm = await fetchDatamuseSynonyms(matchedWord)
    easySynonyms = simplifySynonyms(dm, matchedWord)
  }
  const finalMeaning = simplifyDefinition(best.definition, req.targetLevel, best.partOfSpeech)

  // Deduplicate other meanings by similar simple text
  const seenText = new Set<string>([best.simpleDefinition.toLowerCase()])
  const otherMeanings: SenseItem[] = []
  for (const s of allSenses.slice(1)) {
    const key = s.simpleDefinition.toLowerCase()
    if (!seenText.has(key)) {
      seenText.add(key)
      otherMeanings.push(s)
    }
    if (otherMeanings.length >= 4) break
  }

  const matchedCtx = (best.score ?? 0) >= 4.2
  const whyHere = matchedCtx
    ? `Matched as a ${best.partOfSpeech} based on the surrounding words in your sentence.`
    : `Best everyday ${best.partOfSpeech} meaning for this sentence.`

  return {
    word: req.word,
    lemma: matchedWord,
    phonetic,
    partOfSpeech: best.partOfSpeech,
    cefrLevel: best.cefrLevel,
    meaning: finalMeaning,
    originalDefinition: best.definition !== finalMeaning ? best.definition : undefined,
    simpleSynonyms: easySynonyms,
    exampleInContext: best.example || `In this sentence, "${req.word}" means: ${finalMeaning.toLowerCase()}`,
    whyHere,
    source: 'context-api',
    sourceLabel: 'Context Match',
    otherMeanings,
    fetchedAt: Date.now(),
  }
}

function findMatchingCue(sentence: string, definition: string, targetWord: string): string | undefined {
  const targetStem = lightStem(targetWord.toLowerCase())
  const ctxWords = (sentence.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter(
    (w) => !STOP_WORDS.has(w) && lightStem(w) !== targetStem,
  )
  const defStems = new Set(tokenize(definition).map(lightStem))
  for (const w of ctxWords) {
    if (defStems.has(lightStem(w))) return w
  }
  return undefined
}

async function lookupViaMergedFreeSources(
  req: WordContextRequest,
): Promise<WordDefinitionResult | null> {
  // Fetch Simple English Wiktionary (written in easy A1–B1 English) and Free Dictionary API
  // in parallel so we always get the clearest meaning PLUS phonetic, synonyms, and real example.
  const [simpleRes, freeRes] = await Promise.allSettled([
    lookupViaSimpleWiktionary(req),
    lookupViaFreeApi(req),
  ])

  const simple = simpleRes.status === 'fulfilled' ? simpleRes.value : null
  const free = freeRes.status === 'fulfilled' ? freeRes.value : null

  if (!simple && !free) return null
  if (simple && !free) return simple
  if (free && !simple) return free

  // Both succeeded — pick the clearest, easiest, most helpful primary meaning for A1–B1
  const s = simple!
  const f = free!
  const isLearnerLevel =
    req.targetLevel === 'A1' || req.targetLevel === 'A2' || req.targetLevel === 'B1'

  const qualityScore = (res: WordDefinitionResult, isSimpleWiki: boolean): number => {
    let q = isSimpleWiki ? 2.5 : 1.0
    const text = res.meaning.trim()
    const wc = text.split(/\s+/).length
    // Ideal clear learner meaning length: 4–24 words
    if (wc >= 4 && wc <= 24) q += 2.0
    else if (wc < 3) q -= 3.0
    else if (wc > 30) q -= 1.0
    if (isUnhelpfulDefinition(text, res.lemma || req.cleanWord)) q -= 8.0
    if (isLearnerLevel && looksHardToRead(text)) q -= 3.2
    const hasRealExample =
      Boolean(res.exampleInContext) &&
      !res.exampleInContext.toLowerCase().startsWith('in this sentence,')
    if (hasRealExample) q += 1.4
    if (findMatchingCue(req.sentence, text, req.cleanWord)) q += 2.5
    if (res.partOfSpeech === f.partOfSpeech && res.partOfSpeech === s.partOfSpeech) q += 0.5
    return q
  }

  const primary = qualityScore(s, true) >= qualityScore(f, false) ? s : f
  const secondary = primary === s ? f : s

  // Enrich with phonetic, simple synonyms, and real example from whichever source has the best
  const mergedPhonetic = primary.phonetic || secondary.phonetic
  let mergedSynonyms = simplifySynonyms(
    [...primary.simpleSynonyms, ...secondary.simpleSynonyms],
    primary.lemma || req.cleanWord,
  )
  if (mergedSynonyms.length === 0) {
    const dm = await fetchDatamuseSynonyms(primary.lemma || req.cleanWord)
    mergedSynonyms = simplifySynonyms(dm, primary.lemma || req.cleanWord)
  }

  const isPlaceholderExample = (ex?: string) =>
    !ex || ex.toLowerCase().startsWith('in this sentence,') || ex.length < 10

  const bestExample = !isPlaceholderExample(primary.exampleInContext)
    ? primary.exampleInContext
    : !isPlaceholderExample(secondary.exampleInContext)
      ? secondary.exampleInContext
      : `In this sentence, "${req.word}" means: ${primary.meaning.toLowerCase()}`

  // Combine distinct alternate meanings from both sources (all simplified)
  const seenDefs = new Set<string>([primary.meaning.toLowerCase()])
  const mergedOthers: SenseItem[] = []
  const candidates: SenseItem[] = [
    ...primary.otherMeanings,
    {
      partOfSpeech: secondary.partOfSpeech,
      definition: secondary.originalDefinition || secondary.meaning,
      simpleDefinition: secondary.meaning,
      example: isPlaceholderExample(secondary.exampleInContext) ? undefined : secondary.exampleInContext,
      synonyms: secondary.simpleSynonyms,
      cefrLevel: secondary.cefrLevel,
    },
    ...secondary.otherMeanings,
  ]
  for (const item of candidates) {
    const key = item.simpleDefinition.toLowerCase().trim()
    if (!key || seenDefs.has(key)) continue
    if (isUnhelpfulDefinition(item.simpleDefinition, primary.lemma || req.cleanWord)) continue
    seenDefs.add(key)
    mergedOthers.push(item)
    if (mergedOthers.length >= 4) break
  }

  const cue = findMatchingCue(req.sentence, primary.meaning, req.cleanWord)
  const whyHere = cue
    ? `Matched as a ${primary.partOfSpeech} here (clue: "${cue}" in your sentence), explained in simple ${req.targetLevel} English.`
    : `Clear ${req.targetLevel} ${primary.partOfSpeech} meaning written in easy, everyday English.`

  return {
    ...primary,
    phonetic: mergedPhonetic,
    simpleSynonyms: mergedSynonyms,
    exampleInContext: bestExample,
    whyHere,
    otherMeanings: mergedOthers,
    sourceLabel: primary === s ? 'Simple English' : 'Context Match',
  }
}

// --- Optional AI Provider Integration (user-supplied API key stored locally) ---
function buildAIPrompt(req: WordContextRequest): string {
  const levelGuide: Record<CefrLevel, string> = {
    A1: 'Use ONLY very basic A1 beginner words (the 1000 most common English words). Max 12 words in the meaning. Zero idioms or hard words.',
    A2: 'Use ONLY simple everyday A2 words (Oxford 3000 A1–A2). Max 16 words in the meaning. Short, natural, friendly wording.',
    B1: 'Use clear, easy-to-understand B1 English (Oxford 3000 / Longman Defining Vocabulary). Standard learner-dictionary style: short sentences, everyday words, zero academic/C1/C2 jargon.',
    B2: 'Use clear, natural B2 English that explains the exact nuance without academic or obscure words.',
    C1: 'Use fluent, nuanced C1 English covering subtle tone, register, or figurative connotation used in this sentence.',
    C2: 'Use precise, sophisticated C2 native-level English capturing fine literary nuance, register, and exact semantic shade.',
  }
  const extraRule =
    req.targetLevel === 'C1' || req.targetLevel === 'C2'
      ? 'Capture exact contextual nuance, tone, and register clearly for an advanced reader.'
      : `IMPORTANT: Write like a great learner's dictionary (Oxford/Longman). Explain the meaning using EASY, everyday words that a ${req.targetLevel} learner already knows. Give a direct, concrete meaning — do NOT repeat the target word or its root in the meaning. Never use hard words like "pertaining", "characterized", "utilize", "commence", "receptacle", "diminish", "exhibiting", or "subsequent".`
  return `You are a friendly English reading teacher helping a learner understand a word EXACTLY as it is used in a book sentence.

Target vocabulary level for your explanation: ${req.targetLevel} — ${levelGuide[req.targetLevel]}
${extraRule}

Word tapped: "${req.word}"
Sentence from book: "${req.sentence}"
${req.bookTitle ? `Book title: "${req.bookTitle}"` : ''}

Respond with ONLY valid JSON (no markdown fences) matching this exact schema:
{
  "lemma": "base dictionary form of the word",
  "phonetic": "/IPA/",
  "partOfSpeech": "noun|verb|adjective|adverb|preposition|conjunction|pronoun",
  "cefrLevel": "A1|A2|B1|B2|C1|C2",
  "meaning": "Meaning of this word IN THIS EXACT SENTENCE written strictly at ${req.targetLevel} vocabulary level.",
  "simpleSynonyms": ["up to 3 fitting synonyms at or below ${req.targetLevel} level"],
  "exampleInContext": "One fresh example sentence using the word with this exact same meaning.",
  "whyHere": "One short sentence explaining why it has this meaning here (citing a nearby clue).",
  "otherMeanings": [
    { "partOfSpeech": "noun|verb|...", "simpleDefinition": "a brief different meaning", "cefrLevel": "A1|A2|B1|B2|C1|C2" }
  ]
}`
}

function parseAIJson(rawText: string): Partial<WordDefinitionResult> | null {
  try {
    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim()
    const match = cleaned.match(/\{[\s\S]*\}/)
    if (!match) return null
    return JSON.parse(match[0]) as Partial<WordDefinitionResult>
  } catch {
    return null
  }
}

async function callAIProvider(
  config: AIProviderConfig,
  prompt: string,
): Promise<string> {
  const apiKey = config.apiKey.trim()
  const model = config.model.trim()

  if (config.provider === 'gemini') {
    const usedModel = model || 'gemini-2.0-flash'
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(usedModel)}:generateContent?key=${encodeURIComponent(apiKey)}`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
      }),
    })
    if (!res.ok) throw new Error(`Gemini error (${res.status})`)
    const data = await res.json()
    return data?.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
  }

  if (config.provider === 'anthropic') {
    const usedModel = model || 'claude-3-5-haiku-latest'
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: usedModel,
        max_tokens: 450,
        messages: [{ role: 'user', content: prompt }],
      }),
    })
    if (!res.ok) throw new Error(`Anthropic error (${res.status})`)
    const data = await res.json()
    return data?.content?.[0]?.text ?? ''
  }

  // OpenAI, Groq, or custom OpenAI-compatible
  const defaultBase =
    config.provider === 'groq'
      ? 'https://api.groq.com/openai/v1'
      : config.provider === 'openai'
        ? 'https://api.openai.com/v1'
        : (config.baseUrl || 'http://localhost:11434/v1')
  const baseUrl = (config.baseUrl?.trim() || defaultBase).replace(/\/+$/, '')
  const usedModel =
    model ||
    (config.provider === 'groq'
      ? 'llama-3.1-8b-instant'
      : config.provider === 'openai'
        ? 'gpt-4o-mini'
        : 'llama3.2')

  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: usedModel,
      temperature: 0.2,
      messages: [{ role: 'user', content: prompt }],
    }),
  })
  if (!res.ok) throw new Error(`AI provider error (${res.status})`)
  const data = await res.json()
  return data?.choices?.[0]?.message?.content ?? ''
}

async function lookupViaAI(req: WordContextRequest): Promise<WordDefinitionResult | null> {
  if (!req.aiConfig.apiKey.trim() && req.aiConfig.provider !== 'custom') return null
  try {
    const raw = await callAIProvider(req.aiConfig, buildAIPrompt(req))
    const parsed = parseAIJson(raw)
    if (!parsed?.meaning) return null

    const validLevel: CefrLevel =
      parsed.cefrLevel === 'A1' ||
      parsed.cefrLevel === 'A2' ||
      parsed.cefrLevel === 'B1' ||
      parsed.cefrLevel === 'B2' ||
      parsed.cefrLevel === 'C1' ||
      parsed.cefrLevel === 'C2'
        ? parsed.cefrLevel
        : req.targetLevel

    const otherMeanings: SenseItem[] = Array.isArray(parsed.otherMeanings)
      ? parsed.otherMeanings
          .filter((m) => m && m.simpleDefinition)
          .slice(0, 3)
          .map((m) => ({
            partOfSpeech: m.partOfSpeech || 'noun',
            definition: m.simpleDefinition,
            simpleDefinition: m.simpleDefinition,
            cefrLevel: m.cefrLevel || 'B1',
          }))
      : []

    return {
      word: req.word,
      lemma: parsed.lemma || req.cleanWord,
      phonetic: parsed.phonetic,
      partOfSpeech: parsed.partOfSpeech || 'word',
      cefrLevel: validLevel,
      meaning: parsed.meaning,
      simpleSynonyms: Array.isArray(parsed.simpleSynonyms)
        ? parsed.simpleSynonyms.slice(0, 4)
        : [],
      exampleInContext: parsed.exampleInContext || req.sentence,
      whyHere: parsed.whyHere,
      source: 'ai',
      sourceLabel: `AI Context (${req.targetLevel})`,
      otherMeanings,
      fetchedAt: Date.now(),
    }
  } catch {
    return null
  }
}

export async function testAIConnection(config: AIProviderConfig): Promise<{ ok: boolean; message: string }> {
  try {
    const text = await callAIProvider(
      config,
      'Reply with valid JSON: {"ok": true, "message": "Connected"}',
    )
    if (text) return { ok: true, message: 'Connected successfully!' }
    return { ok: false, message: 'Empty response from provider.' }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Connection failed.' }
  }
}

// --- Public main lookup function ---
export async function lookupWordInContext(req: WordContextRequest): Promise<WordDefinitionResult> {
  const cleanWord = req.cleanWord.toLowerCase().trim()
  const sentenceHash = hashString(req.sentence.toLowerCase().trim().slice(0, 220))
  const modeTag =
    req.dictionaryMode === 'ai' || (req.dictionaryMode === 'smart' && req.aiConfig.apiKey.trim())
      ? `ai:${req.aiConfig.provider}`
      : req.dictionaryMode
  const cacheKey = `v6|${cleanWord}|${sentenceHash}|${req.targetLevel}|${modeTag}`

  const cached = await getCachedDefinition(cacheKey)
  if (cached) return cached

  let result: WordDefinitionResult | null = null

  // 1. Try AI provider when enabled & configured
  if (
    req.dictionaryMode === 'ai' ||
    (req.dictionaryMode === 'smart' &&
      (req.aiConfig.apiKey.trim().length > 0 || req.aiConfig.provider === 'custom'))
  ) {
    result = await lookupViaAI({ ...req, cleanWord })
  }

  // 2. If offline-only mode, check offline curated lexicon directly
  const offlineEntry = findOfflineEntry(cleanWord)
  if (!result && req.dictionaryMode === 'offline') {
    if (offlineEntry) {
      result = buildOfflineResult(req.word, offlineEntry, req.sentence, req.targetLevel)
    }
  }

  const wantsAdvanced = req.targetLevel === 'C1' || req.targetLevel === 'C2'

  // For C1/C2, prefer the full nuanced dictionary definition when online so users
  // actually get richer precision at higher levels.
  if (!result && req.dictionaryMode !== 'offline' && wantsAdvanced) {
    result = await lookupViaFreeApi({ ...req, cleanWord })
  }

  // 3. In smart mode (or AI fallback), prioritize strong offline curated match,
  //    then merge Simple English Wiktionary (easy A1–B1 Basic English) + Free Dictionary API
  //    so we always pick the clearest meaning and enrich it with IPA, synonyms, and a real example.
  if (!result && offlineEntry) {
    const offlineGuess = buildOfflineResult(req.word, offlineEntry, req.sentence, req.targetLevel)
    if (offlineGuess.sourceLabel === 'Context Match' || offlineEntry.senses.length === 1) {
      result = offlineGuess
    }
  }

  if (!result && req.dictionaryMode !== 'offline' && !wantsAdvanced) {
    result = await lookupViaMergedFreeSources({ ...req, cleanWord })
  }

  if (!result && req.dictionaryMode !== 'offline') {
    result = await lookupViaFreeApi({ ...req, cleanWord })
  }

  // 4. Fallback to offline lexicon (even single-sense literary words)
  if (!result && offlineEntry) {
    result = buildOfflineResult(req.word, offlineEntry, req.sentence, req.targetLevel)
  }

  // 5. Final graceful fallback
  if (!result) {
    const lemma = candidateLemmas(cleanWord).pop() ?? cleanWord
    result = {
      word: req.word,
      lemma,
      partOfSpeech: 'word',
      cefrLevel: estimateCefr(cleanWord),
      meaning:
        req.dictionaryMode === 'offline'
          ? 'This word is not in the small offline list yet. Switch Dictionary Mode to "Smart Free" or add an AI key in Settings for full contextual meanings.'
          : `We couldn't reach the online dictionary for "${req.word}" right now. Check your connection or try adding an AI key in Settings for richer context meanings.`,
      simpleSynonyms: [],
      exampleInContext: req.sentence,
      whyHere: 'Tip: You can tap any highlighted word in the sentence to compare meanings.',
      source: 'fallback',
      sourceLabel: 'Offline',
      otherMeanings: [],
      fetchedAt: Date.now(),
    }
  }

  if (result.source !== 'fallback') {
    await putCachedDefinition(cacheKey, result)
  }
  return result
}

export function speakWord(word: string, rate = 0.88): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try {
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(word)
    utter.lang = 'en-US'
    utter.rate = rate
    window.speechSynthesis.speak(utter)
  } catch {
    // ignore speech errors
  }
}

export function stopSpeaking(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    // ignore
  }
}

/**
 * Returns true when a word is a good candidate for the "Smart Lens" helper:
 * either a multi-meaning word in our offline context lexicon OR a longer/less-common word.
 */
export function isLensWord(cleanWord: string): boolean {
  const w = cleanWord.toLowerCase()
  if (w.length < 3 || STOP_WORDS.has(w) || A1_WORDS.has(w)) return false
  if (w in OFFLINE_LEXICON || w in INFLECTION_TO_OFFLINE) return true
  if (w.length >= 9) return true
  return false
}
