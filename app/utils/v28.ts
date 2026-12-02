// Demó v2.8a – tiszta függvények (tesztelhetők):
// B-035: a két felismerő szövegéből ténylegesen kinyert fogászati adatok (ugyanazzal az értelmezéssel, mint a további feldolgozás) – a választás alapja és oka;
// B-031: a B módszer kimenete nem lehet rosszabb a forrásoknál (a mindkét szövegből kinyert közös adat nem veszhet el);
// v2.8 gyűjtő 3. pont: ha a két felismerő más fogszámot hall, a program rákérdez (fogszám-eltérés).
import { findTeeth, tokenize } from './parser'
import { preprocess, type PersonalRule } from './dict/pipeline'
import type { Vocab } from './dict/vocab'
import type { Item, TreatmentType } from './types'
import { validTooth } from './teeth'


/* ---------- v2.8 gyűjtő 3. pont: fogszám-eltérés a két felismerő között ---------- */
export interface ToothCtx { items: Item[]; types: TreatmentType[]; vocab?: Vocab; personal?: PersonalRule[] }
/** a szövegben elhangzó fogszámok sorrendben (ugyanaz a lánc, mint a kezelésnél: előfeldolgozás + értelmező) */
export function toothSeq(text: string, ctx: ToothCtx): number[] {
  if (!text.trim()) return []
  const p = preprocess(text, { vocab: ctx.vocab, personal: ctx.personal })
  return findTeeth(tokenize(p.text), { ctx: { items: ctx.items, types: ctx.types } }).map(m => m.n)
}
export interface ToothConflict { key: string; whisper: number; browser: number }
export interface ToothSingle { n: number; from: 'whisper' | 'browser' }
/**
 * a két felismerő fogszámainak összevetése: az egyező fogszámok egymáshoz illesztve (LCS), a köztük lévő eltérő helyeken a fogszámok sorrendben párosítva.
 * Eltérés (conflict): mindkettő érvényes FDI-fogszámot ad ugyanazon a helyen, de különbözőt; ha csak az egyik ad fogszámot: single (kérdés nélkül, bizonytalanként jelölve).
 */
export function compareTeeth(w: number[], b: number[]): { conflicts: ToothConflict[]; singles: ToothSingle[] } {
  const dp: number[][] = Array.from({ length: w.length + 1 }, () => new Array(b.length + 1).fill(0))
  for (let i = w.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i]![j] = w[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!)
  const conflicts: ToothConflict[] = [], singles: ToothSingle[] = []
  let i = 0, j = 0, gw: number[] = [], gb: number[] = []
  const flush = () => {
    const n = Math.min(gw.length, gb.length)
    for (let k = 0; k < n; k++) {
      const a = gw[k]!, c = gb[k]!
      // ha a fogszám a másik szövegben máshol elhangzott, nem félrehallás, csak eltérő tagolás (pl. az egyik felismerő kihagyott egy mondatrészt)
      if (a !== c && validTooth(a) && validTooth(c) && !b.includes(a) && !w.includes(c) && !conflicts.some(x => x.whisper === a && x.browser === c)) conflicts.push({ key: `fog:${a}:${c}`, whisper: a, browser: c })
      else if (a !== c) { if (!b.includes(a)) singles.push({ n: a, from: 'whisper' }); if (!w.includes(c)) singles.push({ n: c, from: 'browser' }) }
    }
    gw.slice(n).forEach(x => singles.push({ n: x, from: 'whisper' }))
    gb.slice(n).forEach(x => singles.push({ n: x, from: 'browser' }))
    gw = []; gb = []
  }
  while (i < w.length && j < b.length) {
    if (w[i] === b[j]) { flush(); i++; j++ }
    else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) gw.push(w[i++]!)
    else gb.push(b[j++]!)
  }
  while (i < w.length) gw.push(w[i++]!)
  while (j < b.length) gb.push(b[j++]!)
  flush()
  // a csak az egyik oldalon szereplő fog, amely a másik oldalon máshol elhangzott, nem „egyoldalú”
  return { conflicts, singles: singles.filter(s => !(s.from === 'whisper' ? b : w).includes(s.n)) }
}
export function toothConflicts(whisper: string, browser: string, ctx: ToothCtx): { conflicts: ToothConflict[]; singles: ToothSingle[] } {
  if (!whisper.trim() || !browser.trim()) return { conflicts: [], singles: [] }
  return compareTeeth(toothSeq(whisper, ctx), toothSeq(browser, ctx))
}
/** a labor / próbanapló oszlopa: „fogszám-eltérés: Whisper → böngésző” („26 → 25”; egyoldalú: „36 → –”) */
export function toothDiffText(r: { conflicts: ToothConflict[]; singles: ToothSingle[] }): string {
  return [...r.conflicts.map(c => `${c.whisper} → ${c.browser}`), ...r.singles.map(s => (s.from === 'whisper' ? `${s.n} → –` : `– → ${s.n}`))].join(' | ')
}
/** a kérdés: „Melyik fog: 26 vagy 25?” – a végső szövegben szereplő (hallott) fog és a másik felismerő foga */
export interface ToothQuestion { key: string; heard: number; alt: number; whisper: number; browser: number }
/** a végső szöveg fogszámai alapján: melyik eltérésből lesz kérdés (a végső szövegben pontosan az egyik fogszám szerepel) */
export function toothQuestions(conflicts: ToothConflict[], finalTeeth: number[]): ToothQuestion[] {
  const out: ToothQuestion[] = []
  conflicts.forEach(c => {
    const hw = finalTeeth.includes(c.whisper), hb = finalTeeth.includes(c.browser)
    if (hw === hb) return
    const heard = hw ? c.whisper : c.browser
    if (out.some(q => q.heard === heard)) return
    out.push({ key: c.key, heard, alt: hw ? c.browser : c.whisper, whisper: c.whisper, browser: c.browser })
  })
  return out
}
/** a válaszok hatása: a megválaszolt kérdésnél a hallott fog → a választott fog (csere), a megválaszolatlannál a hallott fog üres (pending) */
export function resolveToothQs(qs: ToothQuestion[], answers: Record<string, number> | undefined): { sub: Record<number, number>; pending: Set<number> } {
  const sub: Record<number, number> = {}, pending = new Set<number>()
  qs.forEach(q => { const a = answers?.[q.key]; if (a === undefined) pending.add(q.heard); else if (a !== q.heard) sub[q.heard] = a })
  return { sub, pending }
}
/** a tételek fogszáma a válaszok szerint: csere a választott fogra, a megválaszolatlan kérdés fogánál üres (null) – a másik fogon semmi nem marad */
export function applyToothAnswers<T extends { tooth: number | null }>(pairs: T[], r: { sub: Record<number, number>; pending: Set<number> }): T[] {
  return pairs.map(p => (p.tooth === null ? p : r.pending.has(p.tooth) ? { ...p, tooth: null } : r.sub[p.tooth] !== undefined ? { ...p, tooth: r.sub[p.tooth]! } : p))
}
/** 6. alpont (hangos válasz, egyszerű változat): a rövid diktálás („huszonöt”, „25-ös”, „a 25-ös”) egyetlen fogszám-e – ha igen, a kérdésre adott válasz */
export function spokenToothAnswer(text: string, ctx: ToothCtx): number | null {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (!words.length || words.length > 3) return null
  const seq = toothSeq(/fog/i.test(text) ? text : `fog ${text}`, ctx)
  return seq.length === 1 ? seq[0]! : null
}
