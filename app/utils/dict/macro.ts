// Személyes rövidítések / makrók (spec v2.4 15. pont): egy szóval előhívott tételcsoport („szokásos kontroll”).
// A név a feldolgozási láncban az értelmezés előtt kerül felismerésre (pontos egyezés), a módosítók ugyanabban a mondatban:
// fogszám („… a 36-osra”), kiegészítés („plusz két tampon”), mennyiség felülírása („érzéstelenítés két ampulla”), elhagyás („…, de polírozás nélkül”).
// Tiszta függvények (tesztelhetők); AI nélkül működik.
import { norm } from '../dates'
import type { Item, TreatmentType } from '../types'
import { findTeeth, tokenize } from '../parser'
import { similarity, THRESHOLDS } from './similar'

export interface MacroLine { kind: 'type' | 'mat'; id: string; qty?: number }
export interface Macro {
  id: string
  /** a kimondott név és további elhangzó alakok */
  name: string
  aliases: string[]
  lines: MacroLine[]
  active: boolean
  uses: number
  lastUsed: string
  created: string
  /** a rövidítésből kapott sor ugyanolyan módosításainak száma (frissítési javaslathoz): „anyag:érték” → db */
  mods?: Record<string, number>
  branch?: string
}
export interface MacroCtx { types: TreatmentType[]; items: Item[] }
export interface MacroHit {
  key: string
  macroId: string
  name: string
  /** a mondatban kimondott fogak (a fogszámos tételekre vonatkoznak) */
  teeth: number[]
  /** a rövidítés sorai: elhagyott-e („… nélkül”) */
  lines: (MacroLine & { omitted: boolean; missing: boolean })[]
  /** a „nélkül” szó után álló kifejezés, amelyhez nem dönthető el egyértelműen, melyik sor tartozik (rákérdezés) */
  ambiguousOmit: { phrase: string; candidates: number[] } | null
  needsTooth: boolean
}
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
export const macroForms = (m: Pick<Macro, 'name' | 'aliases'>) => [m.name, ...m.aliases].map(x => norm(x).trim()).filter(Boolean)
const lineWords = (l: MacroLine, c: MacroCtx): string[] => {
  if (l.kind === 'type') { const t = c.types.find(x => x.id === l.id); return t ? [norm(t.name), ...t.kw.map(k => norm(k).replace('*', ''))] : [] }
  const i = c.items.find(x => x.id === l.id); return i ? [norm(i.name), ...i.kw.map(k => norm(k).replace('*', ''))] : []
}
/** melyik sor(ok)ra illik egy elhagyott kifejezés („polírozás” → a polírozás művelet) */
export function omitCandidates(m: Macro, phrase: string, c: MacroCtx): number[] {
  const p = norm(phrase).replace(/[^a-z0-9 ]/g, ' ').trim().split(/\s+/).filter(w => w.length >= 3 && !['de', 'es', 'meg', 'a', 'az'].includes(w))
  if (!p.length) return []
  const stem = (w: string) => w.slice(0, Math.max(4, Math.min(w.length, 6)))
  return m.lines.map((l, i) => ({ i, ws: lineWords(l, c) })).filter(x => x.ws.some(w => p.some(q => w.split(/\s+/).some(ww => ww.startsWith(stem(q)) || q.startsWith(ww.slice(0, 5)))))).map(x => x.i)
}
/** a rövidítések felismerése a (normalizált) szövegben: a hosszabb, pontosabb név nyer; a név és az elhagyó kifejezés a parsernek átadott szövegből kimarad */
export function findMacros(text: string, macros: Macro[], c: MacroCtx, o: { threshold?: number } = {}): { text: string; hits: MacroHit[]; conflicts: SourceConflict[] } {
  const act = macros.filter(m => m.active)
  if (!act.length || !text) return { text, hits: [], conflicts: [] }
  // v2.7 5. pont: rövidítés ↔ katalógustétel – a hasonló (nem pontos) rövidítés-név a pontos alakra cserélődik, ha a rövidítés nyer
  const rs = resolveSources(text, act, c, o.threshold ?? THRESHOLDS.medium)
  text = rs.text
  const forms = act.flatMap(m => macroForms(m).map(f => ({ m, f }))).sort((a, b) => b.f.length - a.f.length)
  let t = text
  const hits: MacroHit[] = []
  const omitRe = /(?:,?\s*de\s+)?((?:[a-z0-9]+\s+){0,2}?[a-z0-9]+)\s+nelkul/g
  for (const { m, f } of forms) {
    for (let guard = 0; guard < 10; guard++) {
      const mm = new RegExp(`(?<![a-z0-9])${esc(f)}(?![a-z0-9])`).exec(t)
      if (!mm) break
      const off = mm.index, after = off + mm[0].length
      // a mondat többi része (a következő mondatjelig) a módosítók helye
      const rel = t.slice(after).search(/[.!?;]/)
      const endIdx = rel < 0 ? t.length : after + rel
      const clause = t.slice(after, endIdx)
      const lines = m.lines.map(l => ({ ...l, omitted: false, missing: l.kind === 'type' ? !c.types.some(x => x.id === l.id) : !c.items.some(x => x.id === l.id) }))
      let ambiguousOmit: MacroHit['ambiguousOmit'] = null
      // elhagyás diktálással: „…, de X nélkül”
      for (const om of clause.matchAll(omitRe)) {
        const cand = omitCandidates(m, om[1]!, c)
        if (cand.length === 1) lines[cand[0]!]!.omitted = true
        else ambiguousOmit = { phrase: om[1]!.trim(), candidates: cand.length ? cand : m.lines.map((_, i) => i) }
      }
      const teeth = findTeeth(tokenize(clause)).map(x => x.n)
      const needsTooth = !teeth.length && lines.some(l => l.kind === 'type' && !l.omitted && !l.missing && !!c.types.find(x => x.id === l.id)?.toothBound)
      hits.push({ key: `macro:${m.id}:${hits.length}`, macroId: m.id, name: m.name, teeth, lines, ambiguousOmit, needsTooth })
      // a parsernek: a név nélkül és az elhagyó kifejezés nélkül (különben a „polírozás nélkül” tételt adna); a fogszám és a mennyiség marad
      t = (t.slice(0, off) + ' ' + clause.replace(omitRe, ' ') + t.slice(endIdx)).replace(/[ \t]+/g, ' ')
    }
  }
  return { text: t.trim(), hits, conflicts: rs.conflicts }
}
/** a rövidítés tételkombinációjának aláírása (azonos tételek és anyagok, a mennyiség eltérhet) – az ajánláshoz */
export const comboSig = (typeIds: string[], matIds: string[]) => [...new Set(typeIds)].sort().join('+') + '|' + [...new Set(matIds)].sort().join('+')
export const macroSig = (m: Macro) => comboSig(m.lines.filter(l => l.kind === 'type').map(l => l.id), m.lines.filter(l => l.kind === 'mat').map(l => l.id))
/** ajánlás: ugyanaz a kombináció legalább 3 alkalommal 30 napon belül (és még nincs ilyen rövidítés, és nem vetették el) */
export function shouldRecommend(combos: { sig: string; at: string }[], sig: string, macros: Macro[], dismissed: string[], now = Date.now()): boolean {
  if (!sig || sig === '|' || dismissed.includes(sig) || macros.some(m => macroSig(m) === sig)) return false
  return combos.filter(x => x.sig === sig && now - Date.parse(x.at) <= 30 * 86400000).length >= 3
}
/** a név ütközése: nem lehet azonos katalógus-tétel, anyag vagy másik rövidítés nevével */
export function nameConflict(name: string, c: MacroCtx, macros: Macro[], selfId?: string): string | null {
  const n = norm(name).trim()
  if (n.length < 3) return 'A név legalább 3 betű legyen.'
  const t = c.types.find(x => norm(x.name) === n || x.kw.some(k => norm(k).replace('*', '') === n))
  if (t) return `A név azonos egy kezelés nevével (${t.name}) – adj meg másik nevet, pl. „${name} csomag”.`
  const i = c.items.find(x => norm(x.name) === n || x.kw.some(k => norm(k).replace('*', '') === n))
  if (i) return `A név azonos egy anyag nevével (${i.name}) – adj meg másik nevet, pl. „saját ${name}”.`
  const m = macros.find(x => x.id !== selfId && macroForms(x).includes(n))
  if (m) return `Már van ilyen nevű rövidítés (${m.name}).`
  return null
}
export const isBroken = (m: Macro, c: MacroCtx) => m.lines.some(l => (l.kind === 'type' ? !c.types.some(x => x.id === l.id) : !c.items.some(x => x.id === l.id)))

/* ---------- v2.7 5. pont: rövidítés-név és katalógustétel ütközése ---------- */
/** a kérdés határa: ha a két hasonlóság különbsége ennél kisebb, a program egyetlen kérdést tesz fel (alapértelmezés: a rövidítés) */
export const ASK_GAP = 0.1
const words = (s: string) => norm(s).replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean)
export interface CatForm { label: string; kind: 'type' | 'mat'; id: string; ws: string[]; prefix: boolean }
/** a katalógus kimondható alakjai: kezelés- és anyagnév, kulcsszavak (a „*” végű kulcsszó szótő) */
export function catalogForms(c: MacroCtx): CatForm[] {
  const out: CatForm[] = []
  const add = (label: string, kind: 'type' | 'mat', id: string, s: string) => { const ws = words(s.replace('*', '')); if (ws.join('').length >= 4) out.push({ label, kind, id, ws, prefix: s.trim().endsWith('*') }) }
  c.types.forEach(t => { add(t.name, 'type', t.id, t.name); t.kw.forEach(k => add(t.name, 'type', t.id, k)) })
  c.items.forEach(i => { add(i.name, 'mat', i.id, i.name); i.kw.forEach(k => add(i.name, 'mat', i.id, k)) })
  return out
}
const wsim = (a: string, b: string, prefix = false) => (a === b || (prefix && a.startsWith(b)) ? 1 : a.length < 4 || b.length < 4 ? 0 : similarity(a, b))
/** sorba illesztett szavankénti hasonlóság (átlag) és a küszöb fölötti (egyező) szavak száma */
function aligned(win: string[], form: string[], th: number, prefix = false) {
  let sum = 0, hit = 0
  form.forEach((f, j) => { const v = wsim(win[j] || '', f, prefix && j === form.length - 1); sum += v; if (v >= th) hit++ })
  return { score: sum / form.length, hit }
}
export interface SourceConflict {
  key: string
  /** a kimondott (normalizált) kifejezés */
  phrase: string
  macroId: string; macroName: string; count: number
  itemLabel: string; itemKind: 'type' | 'mat'; itemId: string
  macroScore: number; itemScore: number
  /** melyik nyert (kérdésnél az alapértelmezés: a rövidítés) */
  chosen: 'macro' | 'item'
  /** közel azonos (< 10 százalékpont): egyetlen, nem blokkoló kérdés az előnézetben */
  ask: boolean
}
/** Diktáláskor a sorrend: (a) pontos rövidítés-név → rövidítés; (b) a kifejezést lefedő pontos katalógus-egyezés → tétel;
 * (c) csak hasonlóság: a hosszabb, pontosabb egyezés nyer (több egyező szó, majd magasabb hasonlóság);
 * (d) azonos szószámnál 10 százalékpontnál kisebb különbség → kérdés, alapértelmezés a rövidítés.
 * A rövidítés győzelmekor a kifejezés a rövidítés pontos nevére cserélődik (a findMacros pontos keresése veszi fel). */
export function resolveSources(text: string, macros: Macro[], c: MacroCtx, threshold: number = THRESHOLDS.medium): { text: string; conflicts: SourceConflict[] } {
  const act = macros.filter(m => m.active)
  if (!act.length || !text) return { text, conflicts: [] }
  const toks = [...text.matchAll(/[a-z0-9]+/g)].map(m => ({ w: m[0], s: m.index!, e: m.index! + m[0].length }))
  const used = toks.map(() => false)
  const free = (i: number, k: number) => !used.slice(i, i + k).some(Boolean)
  const mark = (i: number, k: number) => { for (let j = i; j < i + k; j++) used[j] = true }
  const forms = act.flatMap(m => macroForms(m).map(f => ({ m, f, ws: words(f) }))).filter(x => x.ws.length).sort((a, b) => b.ws.length - a.ws.length || b.f.length - a.f.length)
  // (a) a pontos rövidítés-nevek foglaltak – azokat a pontos keresés kezeli
  for (const { ws } of forms) for (let i = 0; i + ws.length <= toks.length; i++) if (free(i, ws.length) && ws.every((w, j) => toks[i + j]!.w === w)) mark(i, ws.length)
  const cat = catalogForms(c)
  const conflicts: SourceConflict[] = [], repl: { s: number; e: number; to: string }[] = []
  for (const { m, f, ws } of forms) {
    const k = ws.length
    for (let i = 0; i + k <= toks.length; i++) {
      if (!free(i, k)) continue
      const win = toks.slice(i, i + k).map(x => x.w)
      if (win.some(w => /\d/.test(w))) continue
      const ma = aligned(win, ws, threshold)
      if (ma.score < threshold) continue
      // a legjobb katalógus-jelölt a kifejezéssel átfedő szakaszon
      let best: { cf: CatForm; score: number; hit: number; exact: boolean } | null = null
      for (const cf of cat) {
        const L = cf.ws.length
        // a szöveg szélén csonka illesztés is számít (a hiányzó szó 0): „szokásos kontroll” ↔ „Kontroll vizsgálat”
        for (let p = i - L + 1; p <= i + k - 1; p++) {
          const ca = aligned(Array.from({ length: L }, (_, j) => toks[p + j]?.w || ''), cf.ws, threshold, cf.prefix)
          const exact = ca.score === 1 && p <= i && p + L >= i + k
          if (!best || (exact && !best.exact) || (exact === best.exact && (ca.hit > best.hit || (ca.hit === best.hit && ca.score > best.score)))) best = { cf, score: ca.score, hit: ca.hit, exact }
        }
      }
      let chosen: 'macro' | 'item' = 'macro', ask = false
      const rival = !!best && (best.exact || best.score >= threshold || best.hit > 0)
      if (best && rival) {
        // a hangzásra pontos rövidítés-név (pl. kettőzött mássalhangzó) pontos egyezésnek számít (a)
        if (ma.score === 1) chosen = 'macro'
        else if (best.exact) chosen = 'item'
        else if (best.hit !== ma.hit) chosen = ma.hit > best.hit ? 'macro' : 'item'
        else if (Math.abs(ma.score - best.score) < ASK_GAP) ask = true
        else chosen = ma.score > best.score ? 'macro' : 'item'
        const phrase = win.join(' ')
        conflicts.push({ key: 'src:' + phrase, phrase, macroId: m.id, macroName: m.name, count: m.lines.length, itemLabel: best.cf.label, itemKind: best.cf.kind, itemId: best.cf.id, macroScore: ma.score, itemScore: best.score, chosen, ask })
      }
      if (chosen === 'macro') repl.push({ s: toks[i]!.s, e: toks[i + k - 1]!.e, to: f })
      mark(i, k)
    }
  }
  let t = text
  repl.sort((a, b) => b.s - a.s).forEach(r => { t = t.slice(0, r.s) + r.to + t.slice(r.e) })
  return { text: t, conflicts }
}
/** mentéskori névellenőrzés: ha a név (vagy elhangzó alakja) a hasonlósági küszöbön belül hasonlít egy katalógustételre, anyagra vagy
 * másik rövidítésre, figyelmeztetés és névjavaslat – a mentés figyelmeztetés után is lehetséges */
export function nameSimilar(name: string, c: MacroCtx, macros: Macro[], selfId?: string, threshold: number = THRESHOLDS.medium): string | null {
  const ws = words(name)
  if (!ws.length) return null
  const cands = [...catalogForms(c), ...macros.filter(m => m.id !== selfId).flatMap(m => macroForms(m).map(f => ({ label: `${m.name} (rövidítés)`, ws: words(f), prefix: false })))]
  let best: { label: string; sc: number } | null = null
  for (const cf of cands) {
    let sc = cf.ws.length === ws.length ? aligned(ws, cf.ws, threshold, cf.prefix).score : 0
    for (const a of ws) if (a.length >= 5) cf.ws.forEach((b, j) => { if (b.length >= 5) sc = Math.max(sc, wsim(a, b, cf.prefix && j === cf.ws.length - 1)) })
    if (sc >= threshold && (!best || sc > best.sc)) best = { label: cf.label, sc }
  }
  if (!best) return null
  const n = name.trim(), sug = /csomag/i.test(n) ? `saját ${n}` : `${n} csomag`
  return `Hasonlít erre: ${best.label} – diktáláskor összekeveredhet. Javaslat: „${sug}”.`
}
