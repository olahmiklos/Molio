// Demó v2.11b – gyűjtő v2.11 6., 8., 9., 11. pont. Tiszta, tesztelhető függvények (a felület és a store-ok ezekre épülnek).
// – 6. pont: általánosító öntanulás (hangzáskulcs a rossz alakból, ismétlésszámláló: 1. javítás = javaslat, 2. egyező javítás = automatikus szabály,
//   visszajavításkor felfüggesztés; rendelői szintű alapszótár-jelöltek CSV-ben);
// – 8. pont: felismerőtől független szakszólista (CSV, JSON) és szolgáltató-összevető csomag (a meglévő ZIP-exportra építve);
// – 9. pont: kezeléstípusonként elvárt adatok, az új adatmezők felismerése (fogszín, csatornák száma, munkahossz, varrat, érzéstelenítés,
//   töltőanyag, utasítás), egy soros „Hiányzik:” jelzés (nem blokkol);
// – 11. pont: több szabad közlés – érzéstelenítés részletei, diagnózis, szövődmény / rendkívüli esemény, a páciens tájékoztatása / beleegyezése.
// A felismerő (Whisper) beállításai és szakszó-szövege nem változnak: minden a felismerő UTÁNI láncon történik.
import { takesShade } from './v223'
import { zipSync, strToU8, type Zippable } from 'fflate'
import { norm } from './dates'
import { wordNumber } from './v210'
import { soundKey } from './dict/sound'
import type { DB, Item, StatusDef, TreatmentType, Synonym } from './types'
import type { PersonalRule } from './dict/pipeline'
import { dictNeakRows, isV06New, type BaseRow } from './dict/base'
import type { SetItem, SetRun } from './labSet'

/* =====================================================================
 * 6. pont: általánosító öntanulás
 * ===================================================================== */
/** eldöntött: automatikus szabály 2 egyező javítás után */
export const LEARN_AUTO_AFTER = 2
export type LearnStage = 'javaslat' | 'auto' | 'felfuggesztve'
export const STAGE_LABEL: Record<LearnStage, string> = { javaslat: 'javaslat (1×)', auto: 'automatikus', felfuggesztve: 'felfüggesztve' }
/** a szabály állapota: a régi (v2.11a előtti), kézzel felvett, betanításból vagy központból jött szabály automatikus */
export const stageOf = (r: Pick<PersonalRule, 'stage'>): LearnStage => r.stage || 'auto'
/** a rossz alak hangzáskulcsa – csak egyszavas, szám nélküli, legalább 4 betűs alaknál (különben nincs általánosítás) */
export function ruleKey(from: string): string | undefined {
  const f = norm(from).trim()
  if (!f || /\s/.test(f) || /\d/.test(f) || f.replace(/[^a-z]/g, '').length < 4) return undefined
  return soundKey(f)
}
/**
 * a javítás hatása a szabályra: új javítás → javaslat (1×); ugyanaz a javítás másodszor → automatikus; eltérő javítás → újra javaslat (ütközés);
 * felfüggesztett szabály újbóli egyező javítása → újra javaslat (újra kell erősíteni).
 */
export function learnUpdate(ex: Pick<PersonalRule, 'to' | 'stage' | 'count'> | undefined, to: string): { count: number; stage: LearnStage; conflict: string | null } {
  if (!ex) return { count: 1, stage: 'javaslat', conflict: null }
  if (norm(ex.to).trim() !== norm(to).trim()) return { count: 1, stage: 'javaslat', conflict: ex.to }
  if (ex.stage === 'felfuggesztve') return { count: 1, stage: 'javaslat', conflict: null }
  const count = (ex.count || (ex.stage ? 1 : LEARN_AUTO_AFTER)) + 1
  return { count, stage: count >= LEARN_AUTO_AFTER ? 'auto' : 'javaslat', conflict: null }
}
/** B-052: a „Nem ezt mondtam” értesítés szövege a tanult szabályok állapota szerint (1. javítás = javaslat, 2. egyező javítás = automatikus) */
export function learnedToast(l: { sug: number; auto: number }): string {
  const out: string[] = []
  if (l.sug) out.push(`${l.sug} javítást megjegyeztem – legközelebb felajánlom a javítást; a második egyező javítás után magától javítom.`)
  if (l.auto) out.push(`${l.auto} javítást megtanultam – legközelebb magától javítom.`)
  return out.map(x => ' ' + x).join('')
}
/** visszajavítás: az automatikus szabály felfüggesztődik (a javaslat-szabály nem változik) */
export function suspendRule(r: PersonalRule): boolean {
  if (stageOf(r) !== 'auto') return false
  r.stage = 'felfuggesztve'; return true
}
/** a hangzás szerinti általánosítás: a szóalak hangzáskulcsa egyezik a szabály rossz alakjáéval (és nem a helyes alak maga) */
export function generalHit(word: string, r: Pick<PersonalRule, 'from' | 'to' | 'key'>): boolean {
  const key = r.key || ruleKey(r.from)
  if (!key || word.length < 4 || /\d/.test(word)) return false
  const w = norm(word)
  if (w === norm(r.to).trim() || w === norm(r.from).trim()) return false
  return soundKey(w) === key
}

/* ---------- 6. pont 3.: rendelői szintű alapszótár-jelöltek ---------- */
export interface LearnBatch { branch?: string; device?: string; at?: string; rules?: { from?: string; to?: string; cat?: string; scope?: string; count?: number; stage?: string }[] }
export interface LearnCandidate { from: string; to: string; cat: string; users: number; corrections: number; source: 'központi' | 'eszköz'; key: string }
/**
 * a jelöltek: ugyanaz a javítás (rossz alak → helyes alak) több felhasználónál (a demóban: eszköznél) a központi naplóból;
 * ha a központi napló nem érhető el, csak az eszközön belül (legalább 2 egyező javítás).
 */
export function learnCandidates(batches: LearnBatch[] | null, local: PersonalRule[], minUsers = 2): LearnCandidate[] {
  const k = (a: string, b: string) => `${norm(a).trim()}→${norm(b).trim()}`
  const out: LearnCandidate[] = []
  if (batches && batches.length) {
    const g = new Map<string, { from: string; to: string; cat: string; devs: Set<string>; n: number }>()
    batches.forEach(b => (b.rules || []).forEach(r => {
      if (!r?.from || !r?.to) return
      const key = k(r.from, r.to), e = g.get(key) || { from: r.from, to: r.to, cat: r.cat || 'egyéb', devs: new Set<string>(), n: 0 }
      e.devs.add(b.device || 'ismeretlen'); e.n++; g.set(key, e)
    }))
    g.forEach(e => { if (e.devs.size >= minUsers) out.push({ from: e.from, to: e.to, cat: e.cat, users: e.devs.size, corrections: e.n, source: 'központi', key: ruleKey(e.from) || '' }) })
  } else {
    local.filter(r => r.source === 'javitas' && (r.count || 0) >= LEARN_AUTO_AFTER).forEach(r => out.push({ from: r.from, to: r.to, cat: r.cat || 'egyéb', users: 1, corrections: r.count || 0, source: 'eszköz', key: r.key || ruleKey(r.from) || '' }))
  }
  return out.sort((a, b) => b.users - a.users || b.corrections - a.corrections || a.from.localeCompare(b.from))
}
const csvCell = (v: unknown) => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
const csv = (rows: unknown[][]) => '﻿' + rows.map(r => r.map(csvCell).join(';')).join('\n')
export function candidatesCsv(list: LearnCandidate[], version: string): string {
  return csv([['hallott alak', 'helyes alak', 'kategória', 'felhasználók (eszközök)', 'javítások', 'forrás', 'hangzáskulcs', 'fogorvosi döntés (felvétel / elvetés)', 'verzió'],
    ...list.map(c => [c.from, c.to, c.cat, c.users, c.corrections, c.source, c.key, '', version])])
}

/* =====================================================================
 * 8. pont: felismerőtől független szakszólista és szolgáltató-összevető csomag
 * ===================================================================== */
export type TermCat = 'fogszám-minta' | 'művelet' | 'anyag' | 'felszín' | 'állapot' | 'egyéb'
export interface Term { term: string; cat: TermCat; weight: number; misheard: string[]; source: string[] }
const BASE_CAT: Record<string, TermCat> = { 'Fogszám': 'fogszám-minta', 'Művelet': 'művelet', 'Anyag': 'anyag', 'Felszín': 'felszín', 'Fogállapot': 'állapot' }
const TOOTH_WORDS = ['egyes', 'kettes', 'hármas', 'négyes', 'ötös', 'hatos', 'hetes', 'nyolcas']
const TENS_HU = ['tizen', 'huszon', 'harminc', 'negyven']
const UNITS_HU = ['egy', 'kettő', 'három', 'négy', 'öt', 'hat', 'hét', 'nyolc']
const SURF = ['meziális', 'disztális', 'okkluzális', 'incizális', 'vesztibuláris', 'bukkális', 'labiális', 'linguális', 'palatinális']
export interface TermCtx { items: Item[]; types: TreatmentType[]; statusDict: StatusDef[]; base: BaseRow[]; personal: PersonalRule[]; synonyms: Synonym[]; corpus: string[] }
/** a kulcsszóból olvasható kifejezés (csillag nélkül) */
const kwTerm = (k: string) => k.replace(/\*$/, '').trim()
/**
 * a szakszólista: kifejezés, kategória, súly (előfordulás a tesztkészlet / lefedettségi mondatokban + a tanult szabályok használata, legalább 1),
 * ismert félrehallott alakok (alapszótár „Hangfelismerési tévesztés” sorai, szinonimák, tanult javítások). Semleges formátum.
 */
export function termList(c: TermCtx): Term[] {
  const m = new Map<string, Term>()
  const add = (term: string, cat: TermCat, source: string, misheard: string[] = []) => {
    const t = term.trim(); if (!t || t.length < 2) return
    const key = norm(t)
    const e = m.get(key) || { term: t, cat, weight: 0, misheard: [], source: [] }
    if (!e.source.includes(source)) e.source.push(source)
    misheard.forEach(x => { if (x && norm(x) !== key && !e.misheard.some(y => norm(y) === norm(x))) e.misheard.push(x) })
    m.set(key, e)
  }
  // fogszám-minták: FDI számok szóval és kvadráns + pozíció
  for (let q = 1; q <= 4; q++) for (let p = 1; p <= 8; p++) add(`${TENS_HU[q - 1]}${UNITS_HU[p - 1]}`, 'fogszám-minta', 'fogszám')
  for (const side of ['jobb felső', 'bal felső', 'jobb alsó', 'bal alsó']) TOOTH_WORDS.forEach(w => add(`${side} ${w}`, 'fogszám-minta', 'fogszám'))
  SURF.forEach(s => add(s, 'felszín', 'felszín'))
  c.types.forEach(t => { add(t.name.split(/[,(]/)[0]!.trim(), 'művelet', 'kezeléstípus'); t.kw.forEach(k => add(kwTerm(k), 'művelet', 'kezeléstípus')) })
  c.items.forEach(i => { add(i.name.split(/[,(]/)[0]!.trim(), 'anyag', 'anyagtörzs'); (i.kw || []).filter(k => !/^\d/.test(k)).forEach(k => add(kwTerm(k), 'anyag', 'anyagtörzs')) })
  c.statusDict.forEach(d => { add(d.name, 'állapot', 'állapot'); d.kw.forEach(k => add(kwTerm(k), 'állapot', 'állapot')) })
  // v2.26a 6. pont 3b: a v0.6 új sorai közül csak a díjlistán is szereplő NEAK-sor szakszó (a BNO-sorok a kódtáblában vannak)
  const kw06 = dictNeakRows(c.types.map(t => t.name))
  c.base.forEach(r => {
    if (/[[\]]/.test(r.official)) return
    if (isV06New(r) && !kw06.has(r.id)) return
    if (r.cat === 'Hangfelismerési tévesztés') { add(r.official, 'egyéb', 'alapszótár', r.forms); return }
    const cat = BASE_CAT[r.cat]; if (!cat) return
    add(r.official, cat, 'alapszótár', r.forms.filter(f => !/[[\]]/.test(f) && norm(f) !== norm(r.official)))
  })
  // ismert félrehallott alakok: szinonimák és a tanult javítások a helyes alakhoz
  const attach = (to: string, from: string, src: string) => {
    const key = norm(to).trim(), e = m.get(key)
    if (e) { if (!e.misheard.some(y => norm(y) === norm(from))) e.misheard.push(from); if (!e.source.includes(src)) e.source.push(src) }
    else add(to, 'egyéb', src, [from])
  }
  c.synonyms.forEach(s => attach(s.to, s.from, 'szinonima'))
  c.personal.filter(r => r.active && stageOf(r) !== 'felfuggesztve').forEach(r => attach(r.to, r.from, 'tanult javítás'))
  // súly: előfordulás a mondatokban (ékezet nélkül, szótő-egyezés) + a tanult szabály használata
  const corpus = c.corpus.map(t => ' ' + norm(t).replace(/[^a-z0-9]+/g, ' ') + ' ')
  m.forEach(e => {
    const k = norm(e.term).replace(/[^a-z0-9]+/g, ' ').trim()
    const n = k.length >= 3 ? corpus.reduce((a, t) => a + (t.split(' ' + k).length - 1), 0) : 0
    const uses = c.personal.filter(r => norm(r.to).trim() === norm(e.term).trim()).reduce((a, r) => a + (r.uses || 0), 0)
    e.weight = 1 + n + uses
  })
  return [...m.values()].sort((a, b) => a.cat.localeCompare(b.cat) || b.weight - a.weight || a.term.localeCompare(b.term))
}
export function termsCsv(list: Term[]): string {
  return csv([['kifejezés', 'kategória', 'súly', 'ismert félrehallott alakok', 'forrás'], ...list.map(t => [t.term, t.cat, t.weight, t.misheard.join(' | '), t.source.join(', ')])])
}
export function termsJson(list: Term[], version: string): string {
  return JSON.stringify({ format: 'molio-szakszolista', formatVersion: 1, version, exportedAt: new Date().toISOString(), note: 'Felismerőtől független kifejezéslista; a szolgáltató-specifikus átalakítás az átálláskor készül.', terms: list }, null, 1)
}
/**
 * szolgáltató-összevető csomag (a tesztkészlet ZIP-exportjára építve): tesztkeszlet.json (a meglévő formátum, visszatölthető) + hang/*.wav,
 * továbbá elvart.csv (tétel, hang van-e, elvárt szöveg, elvárt adatok), szakszolista.json és OLVASSEL.txt. Valós betegadat nem kerülhet bele.
 */
export function providerBundle(items: SetItem[], runs: SetRun[], audio: Record<string, Uint8Array>, version: string, terms: Term[]): Uint8Array {
  const bundle = { format: 'molio-tesztkeszlet', formatVersion: 1, exportedAt: new Date().toISOString(), version, items, runs }
  const files: Record<string, Uint8Array> = {
    'tesztkeszlet.json': strToU8(JSON.stringify(bundle, null, 1)),
    'elvart.csv': strToU8(csv([['azonosító', 'hang', 'hangfájl', 'elvárt szöveg', 'elvárt fogszám', 'elvárt felszín', 'elvárt művelet', 'elvárt anyag', 'elvárt mennyiség', 'elvárt állapot', 'címkék', 'elvárt összefoglaló-sor'],
      ...items.map(i => [i.id, audio[i.id] ? 'van' : 'nincs (szöveges tétel)', audio[i.id] ? `hang/${i.id}.wav` : '', i.ref, ...(['fogszám', 'felszín', 'művelet', 'anyag', 'mennyiség', 'állapot'] as const).map(k => ((i.expected as unknown as Record<string, string[]>)[k] || []).join(', ')), i.tags.join(', '), i.sumExp ? `${i.sumExp.section}: ${i.sumExp.text}` : ''])])),
    'szakszolista.json': strToU8(termsJson(terms, version)),
    'OLVASSEL.txt': strToU8(['Molio – szolgáltató-összevető csomag', `Verzió: ${version}`, '',
      'A hangfelvételes tételek: hang/<azonosító>.wav + elvárt szöveg (elvart.csv). A szöveges tételek: csak elvárt szöveg és elvárt adatok.',
      'Mérés: minden szolgáltató ugyanazt a hangot kapja; az átiratot a Molio értelmezője dolgozza fel, és az elvárt adatokkal vetjük össze.',
      'A szakszolista.json felismerőtől független; a szolgáltató-specifikus kifejezéslista az átálláskor ebből készül.',
      'Valós felvételből hang csak hozzájárulással és betegadat nélkül kerülhet a csomagba (a demó készlete kitalált Cooldent-diktálás).'].join('\n')),
  }
  for (const i of items) { const a = audio[i.id]; if (a) files[`hang/${i.id}.wav`] = a }
  const z: Zippable = {}
  for (const [k, v] of Object.entries(files)) z[k] = [v, { level: k.endsWith('.wav') ? 0 : 6 }]
  return zipSync(z)
}

/* =====================================================================
 * 9. pont: teljességi ellenőrzés
 * ===================================================================== */
export type ReqField = 'fog' | 'felszin' | 'anyag' | 'fogszin' | 'erz' | 'csatorna' | 'munkahossz' | 'toltoanyag' | 'varrat' | 'utasitas'
export const REQ_LABEL: Record<ReqField, string> = { fog: 'fog', felszin: 'felszín', anyag: 'anyag', fogszin: 'fogszín', erz: 'érzéstelenítés', csatorna: 'csatornák száma', munkahossz: 'munkahossz', toltoanyag: 'töltőanyag', varrat: 'varrat', utasitas: 'utasítás a páciensnek' }
export const REQ_FIELDS = Object.keys(REQ_LABEL) as ReqField[]
/** az első kör (fogorvosi átnézésre): kezeléstípusonként elvárt adatok */
export const REQUIRED_DEFAULT: Record<string, ReqField[]> = {
  tomes: ['fog', 'felszin', 'anyag', 'fogszin', 'erz'],
  gyoker: ['fog', 'csatorna', 'munkahossz', 'toltoanyag', 'erz'],
  huzas: ['fog', 'erz', 'varrat', 'utasitas'],
  fogko: ['utasitas'],
  korona: ['fog', 'fogszin', 'erz'],
  hid: ['fog', 'fogszin'],
  rtg: ['fog'],
}
/** törzsadat-pótlás a meglévő böngészőadatokhoz: az elvárt adatok listája, ha a kezeléstípusnál még nincs (a szerkesztett lista megmarad) */
export function ensureV211b(db: DB): DB {
  db.types.forEach(t => { if (t.required === undefined && REQUIRED_DEFAULT[t.id]) t.required = [...REQUIRED_DEFAULT[t.id]!] })
  return db
}
/** a felismert részletek (fogonként vagy az egész kezelésre) */
export interface Details { fogszin?: string; erz?: boolean; erzMod?: string; csatorna?: number; /** v2.25 (B-144): a kimondott gyökerek / csatornák (MB, ML, D) */ csatornak?: string[]; munkahossz?: number[]; varrat?: boolean; toltoanyag?: string; utasitas?: boolean }
export interface DetailFacts { byTooth: Record<number, Details>; all: Details }
/** a mondat fogszámai (a hívó értelmezője adja; a munkahossz „21 mm” száma nem fogszám) */
export type TeethOf = (sentence: string) => number[]
const sentences = (text: string) => String(text || '').split(/(?<=[.!?;])\s+|\n+/).map(s => s.trim()).filter(Boolean)
const numOf = (w: string): number | null => (/^\d+([.,]\d+)?$/.test(w) ? Number(w.replace(',', '.')) : wordNumber(w))
/** szám + mm / milliméter: „21 mm”, „huszonegy milliméter”, „21,5 mm”, „huszonegy egész öt milliméter” */
const MM_RE = /(\d+(?:[.,]\d+)?|[a-z]+(?:\s+egesz\s+[a-z]+)?)\s*(?:mm|millimeter\w*|milli)(?![a-z])/g
export const SHADE_RE = /(?<![\p{L}\d])([A-Da-d])\s?-?\s?([1-4](?:[.,]5)?)(?:-?[a-záéíóöőúüű]{1,3})?(?![\d])/u
const CANAL: [RegExp, string][] = [[/^me[sz]i[a-z]*bu[ck]/, 'MB'], [/^me[sz]i[a-z]*(?:ling|lingv)/, 'ML'], [/^me[sz]i[a-z]*palat/, 'MP'], [/^di[sz]{1,2}t[a-z]*bu[ck]/, 'DB'], [/^di[sz]{1,2}t[a-z]*(?:ling|lingv)/, 'DL'], [/^me[sz]i/, 'M'], [/^di[sz]{1,2}t/, 'D'], [/^palat/, 'P'], [/^bu[ck]/, 'B'], [/^ling/, 'L']]
/** v2.25 (B-144): a felsorolt gyökér- / csatornanevek („meziobukkális, meziolingvális és disztális gyökér” → MB, ML, D); a tömés felszíne nem */
export function canalNames(n: string): string[] {
  const out: string[] = []
  for (const m of n.matchAll(/((?:(?:me[sz]i|di[sz]{1,2}t|bu[ck]|palat|ling)[a-z-]*(?:\s+(?:bu[ck]|ling|palat)[a-z]*)?(?:\s*(?:,|es|valamint|illetve)\s*|\s+))+)(?:gyoker(?!kez|tom)|csatorn)/g)) {
    m[1]!.replace(/(me[sz]io?|di[sz]{1,2}to?)[\s-]+(?=bu[ck]|ling|palat)/g, '$1').match(/[a-z]{4,}/g)?.forEach(w => { const c = CANAL.find(([re]) => re.test(w))?.[1]; if (c && !out.includes(c)) out.push(c) })
  }
  return out
}
/** a mondat részletei (fogszám nélkül) */
export function sentenceDetails(sentence: string): Details {
  const n = norm(sentence), d: Details = {}
  // fogszín: „A2”, „A2-es szín”; kisbetűvel csak „szín” környezetben (az „a 3” névelő ne legyen fogszín)
  const sh = sentence.match(SHADE_RE)
  if (sh && (/[A-D]/.test(sh[1]!) || /szin/.test(n))) d.fogszin = (sh[1]!.toUpperCase() + sh[2]!.replace('.', ','))
  // érzéstelenítés ténye és módja
  if (/(erzestelenit\w*\s+nelkul|nem\s+(kellett\s+|volt\s+)?erzestelenit|erzestelenites\s+nem\s+(kellett|volt))/.test(n)) d.erz = false
  else if (/(erzestelenit|infiltraci|vezeteses|anesztez|ampull|artikain|articain|ubistesin|septanest|lidokain|lidocain|mepivakain|intraligamentaris|feluleti\s+erz)/.test(n)) {
    d.erz = true
    const mod = /vezeteses|mandibular/.test(n) ? 'vezetéses' : /infiltraci/.test(n) ? 'infiltrációs' : /intraligamentaris/.test(n) ? 'intraligamentáris' : /feluleti/.test(n) ? 'felületi' : ''
    if (mod) d.erzMod = mod
  }
  // csatornák száma: „három csatorna”, „3 csatornás”, „csatornák száma három”
  const toks = n.split(/[^a-z0-9.,]+/).filter(Boolean)
  toks.forEach((w, i) => {
    if (/^csatorna/.test(toks[i + 1] || '') && numOf(w) !== null && numOf(w)! <= 6) d.csatorna = numOf(w)!
    if (/^csatorna/.test(w) && /^szama/.test(toks[i + 1] || '') && numOf(toks[i + 2] || '') !== null) d.csatorna = numOf(toks[i + 2]!)!
  })
  const cn = canalNames(n); if (cn.length) { d.csatornak = cn; if (d.csatorna === undefined && cn.length > 1) d.csatorna = cn.length }
  // munkahossz (mm): a „munkahossz” szó mellett; mértékegységgel vagy anélkül
  if (/munkahossz/.test(n)) {
    const l: number[] = []
    for (const m of n.matchAll(MM_RE)) {
      const parts = m[1]!.split(/\s+egesz\s+/)
      const a = numOf(parts[0]!), b = parts[1] ? numOf(parts[1]) : null
      if (a !== null && a >= 10 && a <= 35) l.push(b !== null ? Number(`${a}.${b}`) : a)
    }
    if (!l.length) { const after = n.split('munkahossz')[1] || ''; after.split(/[^a-z0-9.,]+/).forEach(w => { const v = numOf(w); if (v !== null && v >= 10 && v <= 35) l.push(v) }) }
    if (l.length) d.munkahossz = l
  }
  // varrat: igen / nem
  if (/(varrat\w*\s+nelkul|nem\s+(kellett\s+)?varr|varrat\w*\s+nem\s+(kellett|volt)|nincs\s+varrat)/.test(n)) d.varrat = false
  else if (/(varrat|varrtam|varrtuk|varras|oltes|oltest|olteses|sebzar)/.test(n)) d.varrat = true
  // gyökértöltő anyag
  const tm = n.match(/(guttapercha|gutta|ah\s*plus|sealer|szeler|kalcium-?hidroxid|mta|gyokertolto\s*\w*|bioceramia|bioceramic\w*)/)
  if (tm) d.toltoanyag = tm[1]!
  return d
}
/** a teljes diktálás részletei fogonként: a fogszámos mondat fogjaihoz, a fogszám nélküli mondat az előző mondat fogjához, ha nincs ilyen, az egészhez */
export function detailFacts(text: string, teethOf: TeethOf, shadeTo?: Record<number, number[]>, ownShades?: (sentence: string) => Record<number, string>): DetailFacts {
  const byTooth: Record<number, Details> = {}, all: Details = {}
  let last: number[] = []
  const merge = (a: Details, b: Details) => { Object.entries(b).forEach(([k, v]) => { if (k === 'munkahossz') a.munkahossz = [...(a.munkahossz || []), ...(v as number[])]; else (a as Record<string, unknown>)[k] = v }) }
  for (const [i, s] of sentences(text).entries()) {
    const d = sentenceDetails(s)
    // a munkahossz száma („21 mm”) nem fogszám
    const teeth = teethOf(norm(s).replace(MM_RE, ' '))
    if (teeth.length) last = teeth
    // B-083: a fogszám nélküli fogszín a fogszínt igénylő tételhez (shadePlan), nem a legutóbb említett (pl. státusz-) foghoz
    if (d.fogszin && shadeTo?.[i]) { const sh = d.fogszin; delete d.fogszin; shadeTo[i]!.forEach(t => merge(byTooth[t] || (byTooth[t] = {}), { fogszin: sh })) }
    // v2.22 (B-114): egy mondatban több fogszín – mindegyik a saját fogáé
    const own = d.fogszin && ownShades ? Object.entries(ownShades(s)) : []
    if (own.length) { delete d.fogszin; own.forEach(([t, sh]) => merge(byTooth[Number(t)] || (byTooth[Number(t)] = {}), { fogszin: sh })) }
    if (!Object.keys(d).length) continue
    const target = teeth.length ? teeth : last
    if (target.length) target.forEach(t => merge(byTooth[t] || (byTooth[t] = {}), d))
    else merge(all, d)
  }
  return { byTooth, all }
}
export interface ReqItem { tooth: number | null; typeId: string; surfaces: string[] }
export interface ReqCtx {
  types: TreatmentType[]
  /** a bejelölt anyagsorok (azonosító, csoport) */
  mats: { id: string; group: string }[]
  /** a tartalmi szűrő tanács-mondatai (utasítás a páciensnek) */
  advice: string[]
  /** a kezelésben szereplő további kezeléstípusok (pl. vezetéses érzéstelenítés, sebvarrás) */
  doneTypes: string[]
  /** a némított (rendszeresen elvetett) kezeléstípus–adat párok: „tomes:fogszin” */
  muted?: string[]
  /** az ebben a kezelésben „nem releváns”-nak jelölt hiányok: „36:tomes:fogszin” */
  dismissed?: string[]
}
export interface Missing { key: string; tooth: number | null; typeId: string; field: ReqField; label: string }
const FILL_GROUP = /tomoanyag/
/** egy adat megvan-e */
function hasField(f: ReqField, it: ReqItem, d: Details, c: ReqCtx): boolean {
  const matIds = c.mats.map(m => m.id)
  switch (f) {
    case 'fog': return !!it.tooth
    case 'felszin': return it.surfaces.length > 0
    case 'anyag': return c.mats.some(m => FILL_GROUP.test(norm(m.group)) && !['bond', 'sav'].includes(m.id))
    case 'fogszin': return !!d.fogszin
    case 'erz': return d.erz !== undefined || c.doneTypes.includes('vezeteses') || c.mats.some(m => /erzestelenit/.test(norm(m.group)))
    case 'csatorna': return d.csatorna !== undefined
    case 'munkahossz': return !!d.munkahossz?.length
    case 'toltoanyag': return !!d.toltoanyag || matIds.includes('gutta')
    case 'varrat': return d.varrat !== undefined || c.doneTypes.includes('varras') || matIds.includes('varrat')
    case 'utasitas': return d.utasitas === true || c.advice.length > 0
  }
}
/** a hiányzó elvárt adatok (kezelési tételenként); a fogonkénti részlet elsőbbséget élvez, az egész kezelésre szóló is érvényes */
export function missingData(items: ReqItem[], facts: DetailFacts, c: ReqCtx): Missing[] {
  const out: Missing[] = [], seen = new Set<string>()
  for (const it of items) {
    const t = c.types.find(x => x.id === it.typeId)
    const req = (t?.required ?? REQUIRED_DEFAULT[it.typeId] ?? [])
    const d: Details = { ...facts.all, ...(it.tooth ? facts.byTooth[it.tooth] || {} : {}) }
    for (const f of req) {
      if ((c.muted || []).includes(`${it.typeId}:${f}`)) continue
      const key = `${it.tooth ?? '-'}:${it.typeId}:${f}`
      if (seen.has(key) || (c.dismissed || []).includes(key) || hasField(f, it, d, c)) continue
      seen.add(key)
      out.push({ key, tooth: it.tooth, typeId: it.typeId, field: f, label: REQ_LABEL[f] + (it.tooth ? ` (${it.tooth})` : '') })
    }
  }
  return out
}
/**
 * B-047: a fogszámos (diktált vagy a „Hiányzik:” sorból pótolt) fogszín az Elvégzett kezelés sorára kerül („…, fogszín A2.”) – tételenként a fogszín:
 * fogonként egyszer, elsősorban a fogszínt elváró kezelési tételhez. Ha ugyanez a fogszín szabad közlésként (Megjegyzés, pl. „Fogszín A2.”) már
 * szerepel az összefoglalóban, nem kerül kétszer.
 */
export function doneShades(done: Pick<ReqItem, 'tooth' | 'typeId'>[], facts: DetailFacts, freeTexts: string[], types: TreatmentType[]): (string | undefined)[] {
  const shown = new Set(freeTexts.map(t => sentenceDetails(t).fogszin).filter(Boolean))
  const wants = (typeId: string) => (types.find(t => t.id === typeId)?.required ?? REQUIRED_DEFAULT[typeId] ?? []).includes('fogszin')
  const out: (string | undefined)[] = done.map(() => undefined), used = new Set<number>()
  for (const strict of [true, false]) {
    done.forEach((d, i) => {
      // v2.23 (B-119): a foghúzásnak, gyökérkezelésnek … nincs fogszíne
      if (!d.tooth || used.has(d.tooth) || !(wants(d.typeId) || (!strict && takesShade(d.typeId, types)))) return
      const sh = facts.byTooth[d.tooth]?.fogszin
      if (!sh || shown.has(sh)) return
      out[i] = sh; used.add(d.tooth)
    })
  }
  return out
}
/* ---------- B-083: a diktált fogszín a kezelés fogszínt igénylő tételéhez ---------- */
/** a kezeléstípus elvárja-e a fogszínt (tömés, korona, híd …) */
export const wantsShade = (typeId: string, types: Pick<TreatmentType, 'id' | 'required'>[]) => ((types.find(t => t.id === typeId)?.required ?? REQUIRED_DEFAULT[typeId] ?? []) as string[]).includes('fogszin')
export interface ShadeAsk { key: string; shade: string; sentence: string; cands: number[] }
/**
 * B-083: a fogszám nélküli fogszín-mondat („A2-es fogszín.”) célja: a legutóbb említett, fogszínt igénylő tétel foga – akkor is, ha közben
 * státusz-mondat hangzott el („47-es fog szuvas.”). Ha nem volt ilyen említés, és csak egy fogszínt igénylő tétel van: az. Több jelöltnél
 * egy koppintásos visszakérdezés (a válaszig a fogszín egyik foghoz sem kerül). want: a fogszínt igénylő tételek fogai; ans: kulcs → fog (0 = egyik sem).
 */
export function shadePlan(text: string, teethOf: TeethOf, want: number[], ans: Record<string, number> = {}): { to: Record<number, number[]>; asks: ShadeAsk[] } {
  const to: Record<number, number[]> = {}, asks: ShadeAsk[] = [], W = [...new Set(want)]
  if (!W.length) return { to, asks }
  let lastWant: number[] = []
  sentences(text).forEach((s, i) => {
    const teeth = teethOf(norm(s).replace(MM_RE, ' '))
    const here = teeth.filter(t => W.includes(t))
    if (here.length) lastWant = here
    const sh = sentenceDetails(s).fogszin
    if (!sh || teeth.length) return
    const cands = lastWant.length ? lastWant : W
    if (cands.length === 1) { to[i] = [...cands]; return }
    const key = `${sh}:${norm(s).replace(/[^a-z0-9]+/g, ' ').trim()}`
    const a = ans[key]
    if (a !== undefined && (a === 0 || cands.includes(a))) { to[i] = a ? [a] : []; return }
    to[i] = []
    asks.push({ key, shade: sh, sentence: s, cands: [...cands].sort((x, y) => x - y) })
  })
  return { to, asks }
}
/** B-083: a mondat csak a fogszínt közli („A2-es fogszín.”, „A tömés színe A2.”) – a tételhez rendelve nem kerül külön Megjegyzés sorba */
export function isShadeOnly(text: string): boolean {
  if (!sentenceDetails(text).fogszin) return false
  const rest = norm(text).replace(/(?<![a-z\d])[a-d]\s?-?\s?[1-4](?:[.,]5)?(?:-?[a-z]{1,3})?(?!\d)/g, ' ')
    .replace(/(?<![a-z])(a|az|es|is|fog|foge|fogszin\w*|szin\w*|tomes\w*|korona\w*|hid\w*|vita|kulcs\w*|lett|legyen|valasztott\w*|valasztottam|valasztottuk)(?![a-z])/g, ' ')
  return !/[a-z0-9]/.test(rest)
}
/** a kezelési sor fogszínnel: „36-os fog – Esztétikus (kompozit) tömés (O).” → „… (O), fogszín A2.” */
export const withShade = (line: string, shade?: string) => (shade ? line.replace(/\.?\s*$/, `, fogszín ${shade}.`) : line)
/** „Hiányzik: fogszín (36), munkahossz (46)”; ha minden megvan: üres (a sor nem jelenik meg) */
export const missingLine = (m: Missing[]) => (m.length ? `Hiányzik: ${[...new Set(m.map(x => x.label))].join(', ')}` : '')
/** a pótló mondat eleje (a felhasználó kiegészíti, vagy diktálja: „Fog 36, fogszín A2.”) */
export const fillPrefix = (m: Pick<Missing, 'tooth' | 'field'>) => `${m.tooth ? `Fog ${m.tooth}, ` : ''}${REQ_LABEL[m.field]} `
/** a 6. pont szerint: 2 egyező elvetés után a program az adott kezeléstípusnál nem kéri az adatot */
export const REQ_MUTE_AFTER = LEARN_AUTO_AFTER
export function noteDismiss(stats: Record<string, number>, typeId: string, field: ReqField): { count: number; muted: boolean } {
  const k = `${typeId}:${field}`; stats[k] = (stats[k] || 0) + 1
  return { count: stats[k]!, muted: stats[k]! >= REQ_MUTE_AFTER }
}

/* =====================================================================
 * 11. pont: több szabad közlés
 * ===================================================================== */
export interface DiagDef { code: string; label: string; re: RegExp }
/** az alapszótár diagnózisai (ékezet nélküli alakon); a „szuvas” fogállapot nem diagnózis, a „szuvasodás” igen */
export const DIAGNOSES: DiagDef[] = [
  { code: 'pulpitis', label: 'pulpitis', re: /(?<![a-z])pulpiti(sz|s)\w*/ },
  { code: 'periapikalis-elvaltozas', label: 'periapikális elváltozás', re: /(?<![a-z])periapi[ck]alis\s+(elvaltozas|lezio|folyamat|gyulladas|felritkulas)\w*/ },
  { code: 'szuvasodas-mely', label: 'mély szuvasodás', re: /(?<![a-z])mely\s+(szuvasodas|kariesz|caries)\w*/ },
  { code: 'szuvasodas-kozepes', label: 'közepes mélységű szuvasodás', re: /(?<![a-z])kozepes(\s+melysegu)?\s+(szuvasodas|kariesz|caries)\w*/ },
  { code: 'szuvasodas-felszines', label: 'felszínes szuvasodás', re: /(?<![a-z])(felszines|felszini|kezdodo)\s+(szuvasodas|kariesz|caries)\w*/ },
  { code: 'szuvasodas', label: 'szuvasodás', re: /(?<![a-z])(szuvasodas|kariesz|caries)\w*/ },
  { code: 'gingivitis', label: 'gingivitis', re: /(?<![a-z])gingiviti(sz|s)\w*|inygyulladas\w*/ },
  { code: 'parodontitis', label: 'parodontitis', re: /(?<![a-z])(parodontiti(sz|s)|periodontiti(sz|s))\w*/ },
  { code: 'abszcesszus', label: 'tályog (abscessus)', re: /(?<![a-z])(abszcesszus|abscessus|talyog)\w*/ },
  { code: 'gangraena', label: 'gangraena', re: /(?<![a-z])(gangraena|gangrena|fogbelelhalas|pulpanekrozis)\w*/ },
  { code: 'alveolitis', label: 'alveolitis', re: /(?<![a-z])alveoliti(sz|s)\w*/ },
  { code: 'ciszta', label: 'ciszta', re: /(?<![a-z])(ciszta|cysta)\w*/ },
  { code: 'pericoronitis', label: 'pericoronitis', re: /(?<![a-z])perikoroniti(sz|s)|pericoroniti(s|sz)\w*/ },
]
/** szövődmény / rendkívüli esemény (Megjegyzés, jelölve) */
export const EVENT_RE = /(erosen\s+verz|erosebben\s+verz|utoverz|nem\s+allt\s+el\s+a\s+verzes|rosszul\s+lett|elajult|ajulas|kollaps|allergias\s+reakci|letort\s+(a\s+)?(gyokercsucs|reszelo|tu|muszer|eszkoz)|(gyokercsucs|reszelo|tu|muszer)\s+(is\s+)?letort|beletort|perforac|perforal|arcureg\s*(megnyil|perforac|nyitott)|szovodmeny|komplikaci|rendkivuli\s+esemeny)/
/** a páciens tájékoztatása / beleegyezése */
export const INFO_RE = /(tajekoztattam|tajekoztattuk|tajekoztatva|tajekoztatast\s+kapott|felvilagositottam|felvilagositas|beleegyezett|beleegyezes|beleegyezik|hozzajarult|hozzajarulas|kockazat\w*\s+(elfogad|megert|tudomasul)|elfogadta\s+a\s+kockazat)/
export const ANESTH_RE = /(erzestelenit|infiltraci|vezeteses|anesztez|ampull|artikain|articain|ubistesin|septanest|lidokain|lidocain|mepivakain)/
export type ExtraKind = 'diag' | 'event' | 'info' | 'anesth'
/** a mondat új (11. pont) szabad közlés-fajtái – a tartalmi szűrő ezeket megtartja */
export function extraKinds(sentence: string): ExtraKind[] {
  const n = norm(sentence), out: ExtraKind[] = []
  if (DIAGNOSES.some(d => d.re.test(n))) out.push('diag')
  if (EVENT_RE.test(n)) out.push('event')
  if (INFO_RE.test(n)) out.push('info')
  if (ANESTH_RE.test(n) && !/(erzestelenit\w*\s+nelkul|nem\s+(kellett\s+)?erzestelenit)/.test(n)) out.push('anesth')
  return out
}
export interface DiagHit { tooth: number | null; code: string; label: string; src: string }
/** diagnózisok fogszámmal (a fogszám nélküli mondat az előző mondat fogjához) */
export function diagnoses(text: string, teethOf: TeethOf): DiagHit[] {
  const out: DiagHit[] = []
  let last: number[] = []
  for (const s of sentences(text)) {
    const n = norm(s), teeth = teethOf(n)
    if (teeth.length) last = teeth
    // a legszűkebb illeszkedő diagnózis (pl. „mély szuvasodás” → nem a sima „szuvasodás” is)
    const hits = DIAGNOSES.filter(d => d.re.test(n))
    const narrowed = hits.filter(h => !(h.code === 'szuvasodas' && hits.some(o => o.code.startsWith('szuvasodas-'))))
    for (const d of narrowed) {
      const tt = teeth.length ? teeth : last
      if (tt.length) tt.forEach(t => out.push({ tooth: t, code: d.code, label: d.label, src: s }))
      else out.push({ tooth: null, code: d.code, label: d.label, src: s })
    }
  }
  const seen = new Set<string>()
  return out.filter(d => { const k = `${d.tooth}:${d.code}`; return seen.has(k) ? false : (seen.add(k), true) })
}
const AREA: [RegExp, string][] = [[/jobb\s+(also|lent)/, 'jobb alsó terület'], [/bal\s+(also|lent)/, 'bal alsó terület'], [/jobb\s+(felso|fent)/, 'jobb felső terület'], [/bal\s+(felso|fent)/, 'bal felső terület'], [/also\s+frontr|alsó\s+front/, 'alsó front'], [/felso\s+frontr/, 'felső front']]
const ANESTH_MAT: [RegExp, string][] = [[/artikain|articain|ubistesin|septanest/, 'artikain'], [/lidokain|lidocain/, 'lidokain'], [/mepivakain|mepivacain|scandonest/, 'mepivakain'], [/benzokain/, 'benzokain (felületi)']]
export interface AnesthFact { type: string; teeth: number[]; area: string; ampoules: number | null; material: string; src: string; text: string }
/** az érzéstelenítés részletei: típus, fog / terület, ampullaszám, anyag – tényként, az „Elvégzett kezelés” szakaszba */
export function anesthFacts(text: string, teethOf: TeethOf): AnesthFact[] {
  const out: AnesthFact[] = []
  let last: number[] = []
  for (const s of sentences(text)) {
    const n = norm(s), teeth = teethOf(n)
    if (teeth.length) last = teeth
    if (!extraKinds(s).includes('anesth')) continue
    const type = /vezeteses|mandibular/.test(n) ? 'vezetéses' : /infiltraci/.test(n) ? 'infiltrációs' : /intraligamentaris/.test(n) ? 'intraligamentáris' : /feluleti/.test(n) ? 'felületi' : ''
    const area = AREA.find(([re]) => re.test(n))?.[1] || ''
    const toks = n.split(/[^a-z0-9.,]+/).filter(Boolean)
    let amp: number | null = null
    toks.forEach((w, i) => { if (/^ampull/.test(toks[i + 1] || '') && numOf(w) !== null) amp = numOf(w) })
    if (amp === null && /(?<![a-z])(egy|1)\s+ampull/.test(n)) amp = 1
    const mat = ANESTH_MAT.find(([re]) => re.test(n))?.[1] || ''
    if (!type && amp === null && !mat) continue
    const tt = teeth.length ? teeth : !area && (type || amp !== null) ? last : []
    const where = [tt.length ? tt.join(', ') : '', area].filter(Boolean).join(', ')
    const parts = [type ? `${type} érzéstelenítés` : 'érzéstelenítés', where ? `(${where})` : '', amp !== null ? `${String(amp).replace('.', ',')} ampulla` : '', mat].filter(Boolean)
    const txt = (parts[0]!.charAt(0).toUpperCase() + parts[0]!.slice(1)) + (parts.length > 1 ? (parts[1]!.startsWith('(') ? ' ' + parts[1] + (parts.slice(2).length ? ', ' + parts.slice(2).join(', ') : '') : ', ' + parts.slice(1).join(', ')) : '') + '.'
    out.push({ type, teeth: tt, area, ampoules: amp, material: mat, src: s, text: txt })
  }
  return out
}
/** B-046: ha az érzéstelenítéshez részletes mondat készül, az érzéstelenítés-típusú kezelési tétel sablonmondata nem jelenik meg külön */
export const isAnesthType = (t?: { id: string; name: string }) => !!t && /erzestelenit/.test(norm(t.name + ' ' + t.id))
export const dropAnesthDone = <T extends { typeId: string }>(done: T[], types: { id: string; name: string }[], anesthCount: number): T[] => anesthCount ? done.filter(d => !isAnesthType(types.find(t => t.id === d.typeId))) : done
export interface InfoFact { text: string; src: string; consent: boolean }
/** a páciens tájékoztatása / beleegyezése: külön „Tájékoztatás” sor; az aláírt digitális beleegyező nyilatkozatra hivatkozik, ha van */
export function infoFacts(text: string, signed: string[] = []): InfoFact[] {
  const out: InfoFact[] = []
  for (const s of sentences(text)) {
    if (!INFO_RE.test(norm(s))) continue
    const consent = /beleegyez|hozzajarul/.test(norm(s))
    out.push({ src: s, consent, text: s.replace(/\s+/g, ' ').trim() + (signed.length ? ` (Aláírt digitális beleegyező nyilatkozat: ${signed.join(', ')}.)` : '') })
  }
  return out
}
/** szövődmény / rendkívüli esemény mondatai */
export const eventSentences = (text: string) => sentences(text).filter(s => EVENT_RE.test(norm(s)))
/** a 11. pont szakaszai (a v26 SUMMARY_SECTIONS-ben is) */
export const SEC_DIAG = 'Diagnózis', SEC_INFO = 'Tájékoztatás'
/** a diagnózis-sor szövege: „36: pulpitis.” */
export const diagLine = (d: DiagHit) => `${d.tooth ? d.tooth + ': ' : ''}${d.label}.`
