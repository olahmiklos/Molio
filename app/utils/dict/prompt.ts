// A Whisper szakszó-listája (initial_prompt, spec v2.3, 7. pont): automatikusan áll elő, prioritás szerint; ha túl hosszú, az alapszótár ritkább elemei maradnak ki.
import { BASE_ROWS, dictNeakRows, isV06New } from './base'
import type { Item, TreatmentType } from '../types'

export interface PromptCtx {
  /** az előjegyzett tételek típusai (legnagyobb prioritás) */
  plannedTypes: string[]
  types: TreatmentType[]
  items: Item[]
  learned: string[]
  max?: number
  /** v2.4 12. pont C2: a szakszó-szöveg formája – rövid, természetes mondatok (alap), a régi vesszős lista, vagy nincs szakszó-szöveg */
  style?: PromptStyle
  /** v2.4 15. pont: a személyes rövidítések nevei */
  macros?: string[]
  /** v2.6 2. pont: az alkalom tervezett fogai, a kezelési csomag anyagai és az előző alkalom „következő lépése” (alkalmi szakszó-szöveg) */
  plannedTeeth?: number[]
  plannedMats?: string[]
  nextSteps?: string[]
}
export type PromptStyle = 'mondat' | 'lista' | 'fog' | 'nincs'
export const PROMPT_STYLES: Record<PromptStyle, string> = { mondat: 'rövid mondatos (alap)', lista: 'vesszős lista (v2.3)', fog: 'csak fogszám-minták (rövid)', nincs: 'nincs szakszó-szöveg' }
const TENW = ['', 'tizen', 'huszon', 'harminc', 'negyven', 'ötven', 'hatvan', 'hetven', 'nyolcvan']
const UNW = ['', 'egy', 'kettő', 'három', 'négy', 'öt', 'hat', 'hét', 'nyolc']
const SUF = ['', 'es', 'es', 'as', 'es', 'ös', 'os', 'es', 'as']
/** egy FDI-fogszám kimondott alakja: 36 → „harminchat (36-os)” */
export function toothSpoken(n: number): string { const t = Math.floor(n / 10), u = n % 10; return `${TENW[t]}${UNW[u]} (${n}-${SUF[u]})` }
/** v2.6 2. pont: az alkalomra szabott rész – a tervezett kezelés, fog, a csomag anyagai, az előző alkalom következő lépése (személynév és betegadat nélkül) */
export function contextPrompt(c: PromptCtx): string {
  const out: string[] = []
  const names = c.plannedTypes.map(id => c.types.find(x => x.id === id)?.name.split(',')[0]!.replace(/\s*\(.*?\)/g, '')).filter(Boolean) as string[]
  const teeth = (c.plannedTeeth || []).slice(0, 4)
  if (names.length) out.push(`Ma tervezett: ${names.slice(0, 3).map(low).join(', ')}${teeth.length ? ' – ' + teeth.map(toothSpoken).join(', ') + ' fog' : ''}.`)
  else if (teeth.length) out.push(`Fog ${teeth.map(toothSpoken).join(', ')}.`)
  const mats = [...new Set((c.plannedMats || []).map(plain).map(m => m.split(' ').slice(0, 2).join(' ')).filter(Boolean))].slice(0, 6)
  if (mats.length) out.push(`Anyagok: ${mats.map(low).join(', ')}.`)
  ;(c.nextSteps || []).slice(0, 2).forEach(n => out.push(`Következő lépés: ${n.split(':')[0]!.trim()}.`))
  return out.join(' ')
}
const plain = (s: string) => s.replace(/\s*\([^)]*\)/g, '').replace(/\s+\d[\d,.]*\s*(%|mm|ml|g)?.*$/i, '').trim()
export function buildPrompt(c: PromptCtx): string {
  if (c.style === 'nincs') return ''
  if (c.style === 'fog') return ['Fogorvosi kezelés diktálása. Fogszámok FDI szerint: huszonhat (26-os), negyvenhét (47-es), jobb alsó hetes.', contextPrompt(c)].filter(Boolean).join(' ').slice(0, c.max ?? 420)
  if (c.style !== 'lista') return buildSentencePrompt(c)
  const max = c.max ?? 520
  const out: string[] = [], seen = new Set<string>()
  const add = (w: string) => { const t = w.trim(); const k = t.toLowerCase(); if (t && !seen.has(k)) { seen.add(k); out.push(t) } }
  c.plannedTypes.forEach(id => { const t = c.types.find(x => x.id === id); if (t) { add(t.name.split(',')[0]!); t.mats.forEach(m => add(plain(c.items.find(i => i.id === m.item)?.name || ''))) } })
  c.learned.forEach(add)
  c.items.forEach(i => add(plain(i.name).split(' ').slice(0, 3).join(' ')))
  c.types.forEach(t => add(t.name.split(',')[0]!))
  ;['MO', 'MOD', 'DO', 'okkluzális', 'meziális', 'disztális', 'vesztibuláris', 'linguális', 'kofferdam', 'guttapercha'].forEach(add)
  // v2.26a 6. pont 3b: a v0.6 új sorai közül csak a díjlistán is szereplő NEAK-sor (a BNO-sorok nem)
  const kw06 = dictNeakRows(c.types.map(t => t.name))
  BASE_ROWS.filter(r => !isV06New(r) || kw06.has(r.id)).filter(r => ['Művelet', 'Anyag', 'Fogállapot', 'Felszín'].includes(r.cat)).forEach(r => add(r.official.replace(/ – .*$/, '')))
  const head = 'Fogászati kezelés diktálása. Fogszámok FDI szerint, pl. 36-os, 25-ös. Előforduló kifejezések: '
  let body = ''
  for (const w of out) { if ((head + body + w + '.').length > max) break; body += (body ? ', ' : '') + w }
  return head + body + '.'
}

const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
/** v2.4 12. pont C2: rövid, természetes magyar mondatok a diktálás stílusában (a Whisper a vesszős felsorolást hajlamos utánozni – a B-009 egyik kódgyanúja) */
export function buildSentencePrompt(c: PromptCtx): string {
  const max = c.max ?? 420
  // v2.6 1. pont 4.: a minta-mondatok ne hasonlítsanak a betanító szöveghez (más fogszámok, más mennyiségek)
  const out: string[] = ['Fogorvosi kezelés diktálása.', 'Fog huszonhat, a 26-os fogon meziális és okkluzális kompozit tömés.', 'Érzéstelenítés egy ampullával, kérek három tampont.']
  const seen = new Set<string>()
  const add = (s: string) => { const k = s.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(s) } }
  // v2.6 2. pont: az alkalmi rész az általános mellé, közvetlenül a bevezető után (így a hosszkorlát a ritkább általános mondatokat vágja le)
  const ctx = contextPrompt(c)
  if (ctx) out.splice(1, 0, ctx)
  else c.plannedTypes.forEach(id => { const t = c.types.find(x => x.id === id); if (t) add(`Ma ${low(t.name.split(',')[0]!.replace(/\s*\(.*?\)/g, ''))} készül.`) })
  ;(c.macros || []).slice(0, 4).forEach(m => add(`${m.charAt(0).toUpperCase() + m.slice(1)}.`))
  c.learned.slice(0, 6).forEach(w => add(`${w.charAt(0).toUpperCase() + w.slice(1)}.`))
  ;['A bal alsó hetesen gyökérkezelés guttapercha csúccsal.', 'Fogkő-eltávolítás után polírozás polírpasztával.', 'A 14-es fogon MOD tömés kofferdammal.'].forEach(add)
  let txt = ''
  for (const s of out) { if ((txt + ' ' + s).trim().length > max) break; txt = (txt + ' ' + s).trim() }
  return txt
}

/** a demóban használt modellek (a Worker alapértelmezései; a modellek kiválasztása a Cloudflare Workers AI kínálatából, kulcs nélkül) */
export const WHISPER_MODEL = '@cf/openai/whisper-large-v3-turbo'
export const LLM_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast'
export const AI_MODEL_LABEL = `Cloudflare Workers AI – ${LLM_MODEL}`
