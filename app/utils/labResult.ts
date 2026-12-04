// Demó v2.9 – a Diktálás-labor Eredmény kártyájának tiszta függvényei (v2.9 gyűjtő 3. pont): elvárt ↔ kinyert összevetés kategóriánként,
// a nyitott fogszám-kérdés jelölése („? (26 vagy 25)”), a végeredmény-sor és a döntés egy mondatban. Nem importál storet, nem hív hálózatot.
import { wordDiff } from './dict/quality'
import { applyToothAnswers, resolveToothQs, type ToothQuestion } from './v28'

/** a kategóriák sorrendje a táblázatban; az „állapot” a státusz-értelmezőből jön, nem a facts()-ból */
export const RESULT_CATS = ['fogszám', 'felszín', 'művelet', 'anyag', 'mennyiség', 'állapot'] as const
export type ResultCat = typeof RESULT_CATS[number]
export type CatLists = Record<string, string[]>

export interface ResultRow {
  cat: string
  exp: string[]
  /** a ténylegesen kinyert, a nyitott fogszám-kérdéssel érintett tételek nélkül */
  got: string[]
  /** megjelenített kinyert tételek (a nyitottak „? (26 vagy 25)” jelöléssel) */
  shown: string[]
  missing: string[]
  wrong: string[]
  open: boolean
  state: 'ok' | 'missing' | 'wrong' | 'both' | 'open' | 'info'
}
export interface ResultView {
  rows: ResultRow[]
  /** fogászati adat %: csak elvárt szöveggel; a nyitott fogszám-kérdés tételei addig nem számítanak egyezőnek */
  pct: number | null
  /** „felszín 25MO, 16MOD” – a hiányzó tételek, kategóriánként csoportosítva */
  missingText: string
  wrongText: string
  /** a nyitott fogszám-kérdések száma */
  openQuestions: number
  color: 'green' | 'yellow' | 'red' | 'gray'
}

/** a felszín-tételek („25M”, „25O”) fogankénti csoportosítása: „25MO” */
export function groupSurfaces(items: string[]): string[] {
  const m = new Map<string, string>()
  items.forEach(x => { const t = x.replace(/[A-Za-z]+$/, ''), s = x.slice(t.length); m.set(t, (m.get(t) || '') + s) })
  return [...m.entries()].map(([t, s]) => `${t}${s}`)
}
/** B-041: „komp=1” – az alapmennyiség, és az elvárt mennyiségek között nincs „komp=…” */
export const isDefaultQty = (x: string, exp: string[]) => { const m = /^(.+)=1$/.exec(x); return !!m && !exp.some(e => e.startsWith(m[1] + '=')) }
const lead = (x: string) => x.replace(/[A-Za-z]+$/, '')
const joinCat = (cat: string, l: string[]) => `${cat} ${(cat === 'felszín' ? groupSurfaces(l) : l).join(', ')}`

/** a kinyert adatok a fogszám-kérdés válaszai szerint: a megválaszolatlan kérdés fogának tételei kiesnek (és „?” jelölést kapnak), a megválaszolt fogszám cserélődik */
export function applyAnswersToLists(got: CatLists, qs: ToothQuestion[], answers: Record<string, number> | undefined): { got: CatLists; open: ToothQuestion[] } {
  const r = resolveToothQs(qs, answers)
  const out: CatLists = {}
  for (const [cat, l] of Object.entries(got)) {
    if (cat === 'fogszám') out[cat] = applyToothAnswers(l.map(x => ({ tooth: Number(x) })), r).filter(p => p.tooth !== null).map(p => String(p.tooth))
    else if (cat === 'felszín') out[cat] = l.flatMap(x => { const t = Number(lead(x)); if (r.pending.has(t)) return []; const s = r.sub[t]; return [s !== undefined ? `${s}${x.slice(lead(x).length)}` : x] })
    else out[cat] = l
  }
  return { got: out, open: qs.filter(q => r.pending.has(q.heard)) }
}

/**
 * elvárt ↔ kinyert összevetés. `ref` null: nincs elvárt szöveg (saját próba) – csak a kinyert adatok.
 * Az üres kategóriák (sem elvárt, sem kinyert) nem jelennek meg.
 */
export function buildResultView(ref: CatLists | null, gotRaw: CatLists, qs: ToothQuestion[] = [], answers?: Record<string, number>): ResultView {
  const { got, open } = applyAnswersToLists(gotRaw, qs, answers)
  const openTxt = (q: ToothQuestion) => `? (${q.heard} vagy ${q.alt})`
  const rows: ResultRow[] = []
  let total = 0, okN = 0
  for (const cat of RESULT_CATS) {
    const exp = ref?.[cat] || [], g = got[cat] || []
    const openShown = cat === 'fogszám' ? open.map(openTxt) : cat === 'felszín' ? open.flatMap(q => (gotRaw['felszín'] || []).filter(x => Number(lead(x)) === q.heard).map(x => `? (${q.heard} vagy ${q.alt}) ${x.slice(lead(x).length)}`)) : []
    if (!exp.length && !g.length && !openShown.length) continue
    const okL = exp.filter(x => g.includes(x))
    const missing = ref ? exp.filter(x => !g.includes(x)) : []
    // B-041: az anyaghoz automatikusan rendelt alapmennyiség (1) nem téves, ha az elvárt szöveg az anyagra nem mond mennyiséget
    const wrong = ref ? g.filter(x => !exp.includes(x) && !(cat === 'mennyiség' && isDefaultQty(x, exp))) : []
    // az állapot a % -ba nem számít (a v2.7 3. pont szerinti fogászati adat % kategóriái: fogszám, felszín, művelet, anyag, mennyiség)
    if (cat !== 'állapot') { total += exp.length; okN += okL.length }
    const isOpen = openShown.length > 0
    const state: ResultRow['state'] = !ref ? 'info' : isOpen && !wrong.length ? 'open' : missing.length && wrong.length ? 'both' : missing.length ? 'missing' : wrong.length ? 'wrong' : 'ok'
    rows.push({ cat, exp, got: g, shown: [...g, ...openShown], missing, wrong, open: isOpen, state })
  }
  const pct = ref && total ? Math.round(okN / total * 100) : null
  const mis = rows.filter(r => r.cat !== 'állapot' && r.missing.length).map(r => joinCat(r.cat, r.missing))
  const wr = rows.filter(r => r.cat !== 'állapot' && r.wrong.length).map(r => joinCat(r.cat, r.wrong))
  return { rows, pct, missingText: mis.join(' · '), wrongText: wr.join(' · '), openQuestions: open.length, color: pct === null ? 'gray' : pct >= 100 ? 'green' : pct >= 70 ? 'yellow' : 'red' }
}

/** a végeredmény-sor szövege (a % nagy betűvel külön jelenik meg): „hiányzik: felszín 25MO, 16MOD” / „minden elvárt adat kijött” */
export function headlineText(v: ResultView, hasRef: boolean): string {
  if (!hasRef || v.pct === null) return 'Kinyert adatok'
  const parts: string[] = []
  if (v.pct >= 100 && !v.wrongText) parts.push(v.openQuestions ? 'a nyitott fogszám-kérdéseken kívül minden elvárt adat kijött' : 'minden elvárt adat kijött')
  if (v.missingText) parts.push(`hiányzik: ${v.missingText}`)
  if (v.wrongText) parts.push(`téves: ${v.wrongText}`)
  if (v.openQuestions) parts.push(`${v.openQuestions} fogszám-kérdés nyitott`)
  return parts.join(' – ')
}

/** a döntés egy mondatban: melyik szöveget használta a program, és miért */
export function decisionText(t: { used: string; method?: string; whisper: string; browser: string; text: string; fallback: boolean; reason?: string; fromBrowser?: number | null; toothAns?: string }, openQuestions: number): { who: string; why: string } {
  const w = !!t.whisper?.trim(), b = !!t.browser?.trim()
  let who: string, why: string
  if (t.used === 'none' || !t.text?.trim()) { who = 'semmit'; why = 'egyik felismerő sem adott használható szöveget' }
  else if (t.method === 'B' && w && b && t.used !== 'browser') { who = 'a két szöveg összefésülését'; why = `a Whisper szövegét a böngésző ${t.fromBrowser ?? 0} szavával egészítette ki` }
  else if (t.used === 'browser') { who = 'a böngésző szövegét'; why = t.fallback ? `a tartalékra váltás életbe lépett${t.reason ? ' (' + t.reason + ')' : ''}` : !w ? 'a Whisper szövege üres' : 'abból több fogászati adat jött ki' }
  else { who = 'a Whisper szövegét'; why = !b ? 'a böngésző szövege üres' : 'abból több fogászati adat jött ki' }
  const q = openQuestions ? ` Fogszám-kérdés volt, még megválaszolatlan: ${openQuestions} db.` : t.toothAns ? ` Fogszám-kérdés volt, a válasz: ${t.toothAns}.` : ''
  return { who, why: why + '.' + q }
}

export interface DiffSeg { text: string; word: boolean; ok: boolean; unc: boolean }
/**
 * a hallott szöveg szegmensekre bontva a kiemeléshez: a szóközök, sortörések és írásjelek változatlanul megmaradnak (a szavak a wordDiff szerint jelölve),
 * így a megjelenített szöveg betűre azonos az eredetivel (B-fix: a v2.8b kártyán a kiemelt szavak között eltűntek a szóközök).
 */
export function diffSegments(expected: string, heard: string, unc: string[] = []): DiffSeg[] {
  const marks = wordDiff(expected, heard)
  let i = 0
  return (heard || '').split(/(\s+)/).filter(x => x !== '').map(part => {
    if (/^\s+$/.test(part)) return { text: part, word: false, ok: true, unc: false }
    const m = marks[i++]
    return { text: part, word: true, ok: m ? m.ok : true, unc: unc.includes(part) }
  })
}
