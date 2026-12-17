// Demó v2.13 (2/2) – gyűjtő v2.13 1., 2., 4. és 9. pont: AI Act-megfelelés és adatvédelem a demó AI-funkcióiban.
// Tiszta, tesztelhető függvények:
// – AI-hívásnapló TARTALOM NÉLKÜL (idő, funkció, modell, felhasználó, siker/hiba, időtartam); a böngészőben tárolva, 1 évig (4. pont);
// – betegazonosító-kiszűrés az AI-hívások szövegéből (név, TAJ, születési dátum, cím, telefon, e-mail) – a betegadatot a Molio helyben teszi vissza (4. pont);
// – a szakmai összefoglaló ellenőrző szabálya: csak a diktált / rögzített tartalom, új fogszám, szám, diagnózis, kezelési javaslat, prognózis nélkül (1. és 9. pont);
// – a jóváhagyási napló (ki, mikor hagyta jóvá, mit írt át; az eredeti AI-mondat megmarad) és a mondatonkénti AI-jelölés (2. pont);
// – a betegnek szóló laikus összefoglaló záró sora és a PDF géppel olvasható jelölése (2. pont).
import { norm } from './dates'
import { numbersIn } from './v210'
import type { Patient, Surface } from './types'
import { approvalUnits, checkSurfaces } from './v214b'
import { checkLaySurfaces } from './v215'
import { dropUnsaid, unsaidClaims } from './v225'

/* ---------- 2. pont: jelölések ---------- */
export const AI_FOOTER = 'AI segítségével készült, orvos által jóváhagyva.'
/** a PDF géppel olvasható jelölése (Info szótár: Keywords / Subject) */
export const AI_PDF_META = 'AI-assisted, clinician-approved'
/** rámutatáskor a rövid tipp */
export const AI_TIP = 'AI-javaslat'
export const AI_TIP_SAVED = 'AI-javaslat, orvos által jóváhagyva'
/** a laikus szöveg végére (egyszer) a záró sor */
export function withAiFooter(text: string): string {
  const t = String(text || '').replace(/\s+$/, '')
  if (!t) return t
  return t.includes(AI_FOOTER) ? t : `${t}\n\n${AI_FOOTER}`
}

/* ---------- 4. pont: AI-hívásnapló (tartalom nélkül) ---------- */
export type AiFn = 'diktalas-atiras' | 'ai-ertelmezes' | 'osszefoglalo-mondatok' | 'szakmai-osszefoglalo'
export const AI_FN_LABEL: Record<AiFn, string> = { 'diktalas-atiras': 'diktálás (beszéd → szöveg)', 'ai-ertelmezes': 'AI-értelmezés', 'osszefoglalo-mondatok': 'összefoglaló-mondatok (szakmai + laikus)', 'szakmai-osszefoglalo': 'szakmai kezelési összefoglaló' }
/** a hiba kategóriája – szabad szöveg (és így tartalom) nem kerülhet a naplóba */
export type AiErr = 'http' | 'timeout' | 'offline' | 'parse' | 'quota' | 'limit' | 'other'
export interface AiLogEntry { at: string; fn: AiFn; model: string; user: string; ok: boolean; ms: number; err?: AiErr; status?: number }
export const AI_LOG_KEY = 'molio-ai-hivasnaplo'
export const AI_LOG_KEEP_DAYS = 365
export const AI_LOG_MAX = 2000
interface KvStore { getItem(k: string): string | null; setItem(k: string, v: string): void }
let memLog: AiLogEntry[] = []
const store = (st?: KvStore | null): KvStore | null => {
  if (st !== undefined) return st
  try { return typeof localStorage !== 'undefined' ? localStorage : null } catch { return null }
}
export function readAiLog(st?: KvStore | null): AiLogEntry[] {
  const s = store(st)
  if (!s) return memLog.slice()
  try { const v = JSON.parse(s.getItem(AI_LOG_KEY) || '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}
const FNS = new Set<AiFn>(['diktalas-atiras', 'ai-ertelmezes', 'osszefoglalo-mondatok', 'szakmai-osszefoglalo'])
const ERRS = new Set<AiErr>(['http', 'timeout', 'offline', 'parse', 'quota', 'limit', 'other'])
/** csak a megengedett mezők kerülnek be (a hívás tartalma, a diktált szöveg, a válasz és a szabad szövegű hibaüzenet soha) */
export function aiLogEntry(e: { fn: AiFn; model?: string; user?: string; ok: boolean; ms?: number; err?: AiErr; status?: number }, now = new Date()): AiLogEntry {
  const out: AiLogEntry = {
    at: now.toISOString(), fn: FNS.has(e.fn) ? e.fn : 'ai-ertelmezes',
    // a modellnév rövid azonosító (pl. „@cf/meta/llama-3.3-70b-instruct-fp8-fast”), szóköz és mondat nélkül
    model: String(e.model || '').replace(/[^\w@./:+-]/g, '').slice(0, 60),
    user: String(e.user || 'demó').slice(0, 40), ok: !!e.ok, ms: Math.max(0, Math.round(Number(e.ms) || 0)),
  }
  if (!e.ok) out.err = e.err && ERRS.has(e.err) ? e.err : 'other'
  if (typeof e.status === 'number') out.status = e.status
  return out
}
/** a napló bővítése; a megőrzési időn (1 év) túli és a felső határ fölötti bejegyzések törlődnek */
export function logAiCall(e: Parameters<typeof aiLogEntry>[0], st?: KvStore | null, now = new Date()): AiLogEntry {
  const ent = aiLogEntry(e, now)
  const cutoff = now.getTime() - AI_LOG_KEEP_DAYS * 86400000
  const list = [...readAiLog(st), ent].filter(x => new Date(x.at).getTime() >= cutoff).slice(-AI_LOG_MAX)
  const s = store(st)
  if (!s) memLog = list
  else { try { s.setItem(AI_LOG_KEY, JSON.stringify(list)) } catch { /* privát mód / betelt tároló – a napló nem blokkol */ } }
  return ent
}
/** a hibakategória a válaszból (szöveg nélkül) */
export function aiErrOf(o: { status?: number; exhausted?: boolean; limited?: boolean; aborted?: boolean; offline?: boolean; parse?: boolean }): AiErr {
  if (o.offline) return 'offline'
  if (o.aborted) return 'timeout'
  if (o.exhausted) return 'quota'
  if (o.limited) return 'limit'
  if (o.parse) return 'parse'
  if (o.status && o.status >= 400) return 'http'
  return 'other'
}

/* ---------- 4. pont: betegazonosító-kiszűrés ---------- */
export const ID_MASK = { name: '[páciens]', taj: '[TAJ]', birth: '[születési dátum]', address: '[cím]', phone: '[telefon]', email: '[e-mail]' } as const
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** egy betű minden alakja (kis / nagy, ékezettel / ékezet nélkül) */
const cls = (c: string, upperOnly = false) => {
  const n = norm(c)
  const v = upperOnly ? [c.toUpperCase(), n.toUpperCase()] : [c, c.toLowerCase(), c.toUpperCase(), n, n.toUpperCase()]
  return `[${[...new Set(v)].map(escRe).join('')}]`
}
/**
 * Névrész mintája ragozott alakkal („Kovácsnak”, „Annát”, „Annának” – a szóvégi a / e megnyúlik). A névrész nagybetűvel kezdődjön
 * (így a köznévvel egyező névrész – pl. „Nagy” – nem érinti a „nagyon” szót); a teljes nevet a hívó kis- és nagybetűtől függetlenül szűri.
 */
function wordRe(w: string): RegExp {
  const ch = [...w]
  const lastN = norm(ch[ch.length - 1] || '')
  const stretch = lastN === 'a' || lastN === 'e'
  const body = ch.slice(0, stretch ? -1 : undefined).map((c, i) => cls(c, i === 0)).join('')
  const tail = stretch ? `[${lastN}${lastN === 'a' ? 'á' : 'é'}${lastN.toUpperCase()}${lastN === 'a' ? 'Á' : 'É'}]` : ''
  return new RegExp(`(?<![\\p{L}])${body}${tail}\\p{L}{0,6}(?![\\p{L}])`, 'gu')
}
/** a teljes név (kis- és nagybetűtől, ékezettől függetlenül, a részek között bármennyi szóközzel) */
const fullNameRe = (name: string) => new RegExp(`(?<![\\p{L}])${name.trim().split(/\s+/).map(w => [...w].map(c => cls(c)).join('')).join('\\s+')}\\p{L}{0,6}(?![\\p{L}])`, 'gu')
/** a születési dátum írásmódjai (2001-04-12, 2001. 04. 12., 2001.04.12, 2001. április 12.) */
function birthRes(birth: string): RegExp[] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birth || ''); if (!m) return []
  const [, y, mo, d] = m as unknown as [string, string, string, string]
  const MON = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december']
  const mi = Number(mo), di = Number(d)
  const moR = `(?:${mo}|${mi})`, dR = `(?:${d}|${di})`
  return [new RegExp(`${y}\\s*[-./]\\s*${moR}\\s*[-./]\\s*${dR}\\.?`, 'g'), new RegExp(`${y}\\.?\\s*${MON[mi - 1]}\\s*${dR}\\.?`, 'gi')]
}
/**
 * A páciens azonosító adatainak kiszűrése az AI-hívás szövegéből: név (teljes és a legalább 3 betűs névrészek, ragozva is), TAJ, születési dátum,
 * cím, telefonszám, e-mail-cím. Általános minták is: TAJ-szerű 9 jegy, magyar telefonszám, e-mail-cím. A fogszámokat (2 jegy) és a mennyiségeket nem érinti.
 */
export function stripIds(text: string, p?: Partial<Pick<Patient, 'name' | 'taj' | 'birth' | 'address' | 'phone' | 'email'>> | null): string {
  let t = String(text || '')
  if (!t) return t
  if (p?.email?.trim()) t = t.replace(new RegExp(escRe(p.email.trim()), 'gi'), ID_MASK.email)
  t = t.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, ID_MASK.email)
  if (p?.address?.trim()) t = t.replace(new RegExp(escRe(p.address.trim()), 'gi'), ID_MASK.address)
  if (p?.birth) birthRes(p.birth).forEach(re => { t = t.replace(re, ID_MASK.birth) })
  const digits = (s?: string) => String(s || '').replace(/\D/g, '')
  if (digits(p?.taj).length >= 9) t = t.replace(new RegExp(digits(p!.taj).split('').join('[\\s-]?'), 'g'), ID_MASK.taj)
  if (digits(p?.phone).length >= 8) { const ph = digits(p!.phone).replace(/^36/, ''); t = t.replace(new RegExp(`(?:\\+?36|06)?[\\s/-]?${ph.split('').join('[\\s/-]?')}`, 'g'), ID_MASK.phone) }
  t = t.replace(/(?:\+36|(?<!\d)06)[\s/-]?\d{1,2}[\s/-]?\d{3}[\s-]?\d{3,4}(?!\d)/g, ID_MASK.phone)
  t = t.replace(/(?<!\d)\d{3}[\s-]?\d{3}[\s-]?\d{3}(?!\d)/g, ID_MASK.taj)
  if (p?.name?.trim()) {
    const full = p.name.trim()
    t = t.replace(fullNameRe(full), ID_MASK.name)
    full.split(/[\s-]+/).filter(w => w.replace(/\./g, '').length >= 3 && !/^dr\.?$/i.test(w)).forEach(w => { t = t.replace(wordRe(w), ID_MASK.name) })
  }
  return t
}
/** van-e még azonosító a szövegben (ellenőrzéshez / teszthez) */
export function hasIds(text: string, p?: Partial<Pick<Patient, 'name' | 'taj' | 'birth' | 'address' | 'phone' | 'email'>> | null): boolean {
  return stripIds(text, p) !== String(text || '')
}

/* ---------- 1. és 9. pont: a szakmai összefoglaló ellenőrző szabálya ---------- */
/** új klinikai tartalomra utaló kifejezések (diagnózis, kezelési javaslat, prognózis, következtetés) – csak akkor jelez, ha a forrásban nem szerepel */
export const NEW_CLINICAL: [RegExp, string][] = [
  [/(?<![a-z])(javasol|javaslom|javasolt|javallt|ajanlott|ajanlom|indokolt|szukseges|erdemes|celszeru)/, 'kezelési javaslat'],
  [/(?<![a-z])(prognozis|varhato|valoszinu|feltehet|kilatas|gyogyul|esely)/, 'prognózis / következtetés'],
  [/(?<![a-z])(diagnozis|diagnosztiz|gyanu|gyanus|utalhat|arra utal)/, 'diagnózis / következtetés'],
  // v2.14 4. pont (B-072): a nem diktált panasz, jelentkezési ok, lelet – csak ha a diktálásban / a tételekben sincs
  [/(?<![a-z])(jelentkez|felkereste|kereste fel|megjelent a rendel)/, 'jelentkezés oka'],
  [/(?<![a-z])(panasz|fajdalm|fajdalom|erzekenyseg)/, 'panasz'],
  [/(?<![a-z])(lelet|megallapit|eszlelt|vizsgalat soran|vizsgalat alapjan|vizsgalata soran)/, 'lelet'],
]
export interface ProCheck { ok: boolean; flags: string[]; newNumbers: number[]; missingTeeth: number[]; newTerms: string[]; /** v2.18 (B-090): a hibás mondatok és az okuk */ sentences?: ProSentence[]; /** v2.14 3. pont: ismeretlen / elírt felszín-szakkifejezések */ badTerms: string[]; /** v2.15 5. pont (B-080): saját (laikus, a kódtáblától eltérő) felszínnevek */ layTerms?: string[] }
/**
 * Az AI szakmai összefoglalójának összevetése a tételekkel és a diktált szöveggel:
 * – minden szám (fogszám, mennyiség, adag) szerepeljen a forrásban (diktálás + tételek + tényrész);
 * – új klinikai tartalom (diagnózis, kezelési javaslat, prognózis) ne legyen, ha a forrásban nincs;
 * – az elvégzett tételek fogai szerepeljenek a szövegben. Eltérésnél jelzés (nem blokkol).
 */
export interface ProSrc { dictated: string; facts: string[]; teeth: number[]; /** v2.14 3. pont: a tételek felszínei (fogonként) */ surfaces?: Record<number, readonly Surface[]>; /** v2.18 (B-090): az elvégzett tételek kulcsszavai (ékezet nélkül, pl. „tomes”) – a kezelést leíró mondat felismeréséhez */ doneKw?: string[] }
export function checkProSummary(text: string, src: ProSrc): ProCheck {
  const source = [src.dictated, ...src.facts].join(' ')
  const srcNums = new Set(numbersIn(source))
  src.teeth.forEach(n => srcNums.add(n))
  const aiNums = numbersIn(text)
  // az „egy” névelő is 1-nek számít – az 1 nem jelez
  const newNumbers = [...new Set(aiNums.filter(n => n !== 1 && !srcNums.has(n)))]
  const has = new Set(aiNums)
  const missingTeeth = [...new Set(src.teeth)].filter(n => !has.has(n))
  const nt = norm(text), ns = norm(source)
  const newTerms = NEW_CLINICAL.filter(([re]) => re.test(nt) && !re.test(ns)).map(([, l]) => l)
  // v2.14 3. pont (B-071): a felszín is – ismeretlen / elírt szakkifejezés, a tételtől eltérő vagy kimaradt felszín
  const sc = src.surfaces ? checkSurfaces(text, src.surfaces) : { flags: [], bad: [] }
  // v2.15 5. pont (B-080): a felszín mellett a kódtáblától eltérő felszínnév („közép és harapó felszínén”) is jelez
  const lay = checkLaySurfaces(text, src.surfaces)
  const flags = [
    ...newNumbers.map(n => `a forrásban nem szereplő szám: ${n}`),
    ...missingTeeth.map(n => `hiányzó fog: ${n}`),
    ...sc.flags,
    ...lay.flags,
    ...newTerms.map(l => `új klinikai tartalom (${l}) – a diktálásban és a tételekben nem szerepel`),
  ]
  // v2.18 (B-090): mondatszintű eltérés – a hibás mondat és az ok („érzéstelenítés – a tételekben nincs”); a nem bejelölt érzéstelenítés is jelez
  const sents = proSentenceIssues(text, src)
  const doneFlags = sents.filter(x => x.issues.some(i => i.startsWith('érzéstelenítés'))).map(x => `„${x.text}” – érzéstelenítés: a tételekben / a bejelölt anyagokban nincs`)
  // v2.25 (B-134): tájékoztatás, beleegyezés vagy más állítás csak akkor, ha elhangzott vagy rögzített tény
  const said = factSource(src.facts).concat(src.dictated).join(' ')
  const unsaid = sents.flatMap(x => unsaidClaims(x.text, said).map(l => `„${x.text}” – ${l}: nem hangzott el, és nincs rögzítve`))
  const all = [...flags, ...doneFlags, ...unsaid]
  return { ok: !all.length, flags: all, newNumbers, missingTeeth, newTerms, badTerms: sc.bad, layTerms: lay.terms, sentences: sents.filter(x => x.issues.length) }
}

/* ---------- v2.18 (B-090): mondatszintű ellenőrzés, a kitalált klinikai tartalom kivétele ---------- */
/** az érzéstelenítésre (és az érzéstelenítő anyagra) utaló szavak */
const ANESTH_RE = /(?<![a-z])(erzestelenit|anesztez|artikain|articain|ultracain|lidokain|lidocain|mepivakain|scandonest|ubistesin|injekci|ampull)/
/** a forrásban: az érzéstelenítés vagy az érzéstelenítő anyag (a bejelölt injekciós tű magában nem az) */
const ANESTH_SRC_RE = /(?<![a-z])(erzestelenit|anesztez|artikain|articain|ultracain|lidokain|lidocain|mepivakain|scandonest|ubistesin|ampull)/
/** a „Hiányzik: …” tényrész azt jelzi, hogy az adat NINCS rögzítve – forrásként nem számít */
const factSource = (facts: string[]) => facts.filter(f => !/^hiányzik\s*:/i.test(f.trim()) && !/:\s*hiányzik\s*:/i.test(f))
/** a kitalált (nem elhangzott, a tételekben sem szereplő) panasz, jelentkezési ok, diagnózis – ezek a mondatok automatikusan kikerülnek */
const DROP_KINDS = new Set(['panasz', 'jelentkezés oka', 'diagnózis / következtetés'])
export interface ProSentence { text: string; issues: string[]; /** a mondat automatikusan kivehető (kitalált klinikai tartalom, kezelési tartalom nélkül) */ drop?: boolean }
/** mondatonként: a forrásban nem szereplő szám, új klinikai tartalom, a nem bejelölt / nem diktált érzéstelenítés */
export function proSentenceIssues(text: string, src: ProSrc): ProSentence[] {
  const source = [src.dictated, ...src.facts].join(' ')
  const srcNums = new Set(numbersIn(source)); src.teeth.forEach(n => srcNums.add(n))
  const ns = norm(source)
  const nDone = norm([src.dictated, ...factSource(src.facts)].join(' '))
  const kw = (src.doneKw || []).map(k => norm(k).replace(/\*$/, '')).filter(k => k.length >= 4)
  return sentences(text).map(t => {
    const nt = norm(t)
    const issues: string[] = []
    const nums = [...new Set(numbersIn(t).filter(n => n !== 1 && !srcNums.has(n)))]
    if (nums.length) issues.push(`a forrásban nem szereplő szám: ${nums.join(', ')}`)
    const terms = NEW_CLINICAL.filter(([re]) => re.test(nt) && !re.test(ns)).map(([, l]) => l)
    terms.forEach(l => issues.push(`új klinikai tartalom (${l}) – a diktálásban és a tételekben nincs`))
    if (ANESTH_RE.test(nt) && !ANESTH_SRC_RE.test(nDone)) issues.push('érzéstelenítés – a tételekben / a bejelölt anyagokban nincs')
    // kezelést leíró mondat (elvégzett tétel kulcsszava) – nem vehető ki egészében, csak jelez
    const treat = kw.some(k => nt.includes(k))
    const drop = terms.some(l => DROP_KINDS.has(l)) && !treat
    return { text: t, issues, ...(drop ? { drop } : {}) }
  })
}
/** a kitalált klinikai tartalmú (panasz, jelentkezés oka, diagnózis) mondatok kivétele – ha a mondat kezelést is leír, marad (és jelez) */
export function dropFabricated(text: string, src: ProSrc): { text: string; removed: string[] } {
  const ss = proSentenceIssues(text, src)
  const removed = ss.filter(x => x.drop).map(x => x.text)
  // v2.25 (B-134): a ki nem mondott tájékoztatás, beleegyezés és minden más, a forráshoz nem köthető állítás is kikerül
  const u = dropUnsaid(removed.length ? ss.filter(x => !x.drop).map(x => x.text).join(' ') : text, src)
  if (!removed.length && !u.removed.length) return { text, removed }
  return { text: u.text, removed: [...removed, ...u.removed] }
}
/** forrásjelölés mondatonként (csak a fejlesztői részletekben): diktálás / tétel / csomag */
export function proSentenceSources(text: string, o: { dictated: string; itemWords: string[]; pkgWords: string[]; teeth: number[] }): { text: string; src: string[] }[] {
  const nd = norm(o.dictated)
  const dw = new Set(nd.split(/[^a-z0-9]+/).filter(w => w.length >= 5))
  const stem = (w: string) => w.slice(0, 6)
  const dStems = new Set([...dw].map(stem))
  return sentences(text).map(t => {
    const nt = norm(t), words = nt.split(/[^a-z0-9]+/).filter(w => w.length >= 5)
    const out: string[] = []
    if (words.filter(w => dStems.has(stem(w))).length >= 2) out.push('diktálás')
    if (o.itemWords.some(k => k.length >= 4 && nt.includes(k)) || o.teeth.some(n => new RegExp(`(?<!\\d)${n}(?!\\d)`).test(t))) out.push('tétel')
    if (o.pkgWords.some(k => k.length >= 4 && nt.includes(k))) out.push('csomag')
    return { text: t, src: out.length ? out : ['?'] }
  })
}

/* ---------- 2. és 9. pont: mondatonkénti jelölés, jóváhagyási napló ---------- */
export const sentences = (t: string) => String(t || '').split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean)
const sk = (s: string) => norm(s).replace(/\s+/g, ' ').trim()
/** a végleges szöveg mondatai: az AI eredeti mondatával egyező mondat AI-jelölt; az orvos által átírt / írt mondat nem */
export function markSentences(final: string, aiOriginal: string | null | undefined): { text: string; ai: boolean }[] {
  const orig = new Set(sentences(aiOriginal || '').map(sk))
  return sentences(final).map(text => ({ text, ai: orig.has(sk(text)) }))
}
export interface ProSummarySaved {
  /** a kartonba került (jóváhagyott) szöveg */
  text: string
  /** az AI eredeti szövege (null: AI nélkül, sablonos tartalék) */
  ai: string | null
  edited: boolean
  model?: string
  flags?: string[]
}
export interface ApprovalItem { id: string; kind: 'pro' | 'line'; ai: string; final: string | null; edited: boolean }
export interface ApprovalLog { by: string; at: string; items: ApprovalItem[]; /** v2.14 6. pont: a lezárt kezelés utólagos átírásai (ki, mikor, az eredeti AI-szöveg és az új) */ later?: { by: string; at: string; ai: string; prev: string; final: string }[] }
/**
 * A jóváhagyási napló (a Mentés egyben jóváhagyás): ki, mikor; minden AI-szövegről az eredeti, a végleges és hogy átírták-e
 * (törölt AI-mondatnál a végleges üres). Az átírt mondat orvosi szövegnek számít, a napló megőrzi az eredetit.
 */
export function approvalLog(by: string, items: { id: string; kind: 'pro' | 'line'; ai: string | null | undefined; final: string | null }[], now = new Date()): ApprovalLog {
  return {
    by, at: now.toISOString(),
    items: items.filter(i => !!i.ai?.trim()).map(i => ({ id: i.id, kind: i.kind, ai: i.ai!.trim(), final: i.final === null ? null : i.final.trim(), edited: i.final === null || sk(i.final) !== sk(i.ai!) })),
  }
}
/** rövid összegzés a lenyitható „Jóváhagyás” sorhoz */
export function approvalText(l: ApprovalLog): string {
  // v2.14 7. pont (B-075): egyértelmű egységek – a szakmai összefoglaló AI-mondatai és a tételes összefoglaló AI-javaslat sorai külön
  const when = (at: string) => new Date(at).toLocaleString('hu-HU', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  const later = l.later?.length ? ` · utólag átírva: ${l.later.length}× (${l.later[l.later.length - 1]!.by}, ${when(l.later[l.later.length - 1]!.at)})` : ''
  return `${l.by}, ${when(l.at)} · ${approvalUnits(l.items)}${later}`
}

/* ---------- 9. pont: a Workerhez küldött bemenet (azonosító nélkül) ---------- */
export interface ProInput { dictated: string; facts: string[]; teeth: number[] }
export function proInput(o: { dictated: string; facts: string[]; teeth: number[] }, p?: Parameters<typeof stripIds>[1]): ProInput {
  return { dictated: stripIds(o.dictated, p).slice(0, 2500), facts: o.facts.map(f => stripIds(f, p).slice(0, 300)).slice(0, 40), teeth: o.teeth.slice(0, 32) }
}
