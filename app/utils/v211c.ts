// Demó v2.11c – gyűjtő v2.11 1., 10., 12., 13., 14. pont. Tiszta, tesztelhető függvények:
// – 10. pont: az összefoglaló szakmai szerkezete (Panasz → Lelet / státusz → Diagnózis → Elvégzett kezelés → Tanács → Terv / következő teendő → Megjegyzés);
// – 12. pont: korábbi kezelés ugyanazon a fogon (rövid sor a kartonból), gyógyszer – egészségügyi figyelmeztetés ütközés (szemléltető, szerkeszthető lista);
// – 13. pont: több diktálás összefűzése – pontosítás („nem, a 37-es”, „mégis három ampulla”: a későbbi érvényes), ismétlések kiszűrése;
// – 14. pont: az összefoglaló alaposságának mérése (elvárt összefoglaló-sor, ✓ / részben / ✗, összefoglaló-lefedettség);
// – 1. pont: a páciensnek küldött (laikus) változat mondatai a kiküldési előnézetben (bekerül / kimarad), az alapbeállítás a Beállításokban.
import { norm } from './dates'
import type { DB, StatusDef } from './types'
import { wordNumber } from './v210'

/* =====================================================================
 * 10. pont: szakaszok
 * ===================================================================== */
export const SEC = {
  panasz: 'Panasz', lelet: 'Lelet / státusz', diag: 'Diagnózis', done: 'Elvégzett kezelés', tanacs: 'Tanács a páciensnek',
  terv: 'Terv / következő teendő', megj: 'Megjegyzés', info: 'Tájékoztatás',
} as const

/* =====================================================================
 * 1. pont: beállítások (laikus változat alapértéke), 12. pont: korábbi kezelés sora, ütközési lista
 * ===================================================================== */
export interface SumPrefs {
  /** a lefolyás / megjegyzés / egyéb mondat a páciensnek küldött változatba (v2.10 alapérték: ki) */
  layFree: boolean
  /** az eltérés-mondat (pl. több anyag a szokásosnál) a páciensnek küldött változatba (alapérték: ki) */
  layDev: boolean
  /** 12. pont 1.: korábbi kezelés ugyanazon a fogon a „Lelet / státusz” szakaszban (alapérték: be) */
  history: boolean
}
export const DEFAULT_SUM_PREFS: SumPrefs = { layFree: false, layDev: false, history: true }
export const sumPrefsOf = (db: Pick<DB, 'settings'>): SumPrefs => ({ ...DEFAULT_SUM_PREFS, ...(db.settings.sumPrefs || {}) })

/** 12. pont 3.: az ütközési lista egy sora – hatóanyag / gyógyszernév → csoport → érzékenység (vesszővel elválasztott kulcsszavak) */
export interface ConflictRow { id: string; drug: string; group: string; sens: string }
/** DEMÓ: kitalált, szemléltető lista – csak szemléltetés, nem szakmai forrás. A végleges listát fogorvos (és gyógyszerész) nézi át. */
export const DEMO_CONFLICTS: ConflictRow[] = [
  { id: 'c1', drug: 'amoxicillin', group: 'penicillinek', sens: 'penicillin' },
  { id: 'c2', drug: 'augmentin', group: 'penicillinek', sens: 'penicillin' },
  { id: 'c3', drug: 'penicillin', group: 'penicillinek', sens: 'penicillin' },
  { id: 'c4', drug: 'ibuprofen', group: 'NSAID (nem szteroid gyulladáscsökkentő)', sens: 'nsaid, aszpirin, ibuprofen, vérhígító, véralvadásgátló, gyomorfekély' },
  { id: 'c5', drug: 'diklofenák', group: 'NSAID (nem szteroid gyulladáscsökkentő)', sens: 'nsaid, aszpirin, vérhígító, véralvadásgátló, gyomorfekély' },
  { id: 'c6', drug: 'aszpirin', group: 'szalicilát (NSAID)', sens: 'aszpirin, nsaid, vérhígító, véralvadásgátló, vérzékeny' },
  { id: 'c7', drug: 'klindamicin', group: 'linkózamid antibiotikum', sens: 'klindamicin, linkózamid' },
  { id: 'c8', drug: 'metronidazol', group: 'nitroimidazol', sens: 'metronidazol' },
  { id: 'c9', drug: 'artikain', group: 'amid típusú helyi érzéstelenítő', sens: 'érzéstelenítő, artikain, amid' },
  { id: 'c10', drug: 'lidokain', group: 'amid típusú helyi érzéstelenítő', sens: 'érzéstelenítő, lidokain, amid' },
  { id: 'c11', drug: 'mepivakain', group: 'amid típusú helyi érzéstelenítő', sens: 'érzéstelenítő, mepivakain, amid' },
  { id: 'c12', drug: 'benzokain', group: 'észter típusú helyi érzéstelenítő', sens: 'benzokain, észter' },
  { id: 'c13', drug: 'adrenalin', group: 'érösszehúzó', sens: 'szívbeteg, szívritmuszavar, magas vérnyomás, pajzsmirigy' },
  { id: 'c14', drug: 'klórhexidin', group: 'antiszeptikum', sens: 'klórhexidin' },
]
/** a betöltéskor pótolt alapértékek (a szerkesztett lista és a beállítások megmaradnak) */
export function ensureV211c(db: DB): DB {
  if (!db.settings.sumPrefs) db.settings.sumPrefs = { ...DEFAULT_SUM_PREFS }
  if (!db.conflicts) db.conflicts = DEMO_CONFLICTS.map(c => ({ ...c }))
  return db
}

/* =====================================================================
 * 12. pont 1.: korábbi kezelés ugyanazon a fogon
 * ===================================================================== */
export interface HistRec { id: string; patientId: string; date: string; teeth: number[]; typeIds: string[]; surfaces?: Record<number, string[]>; items?: { tooth: number | null; typeId: string; surfaces: string[]; state?: string }[] }
/** a művelet rövid, kisbetűs neve („Esztétikus (kompozit) tömés” → „esztétikus tömés”) */
export const shortType = (name: string) => name.split(',')[0]!.replace(/\s*\([^)]*\)/g, '').trim().toLowerCase()
/** fogonként legfeljebb egy rövid sor („36: 2025-03 MO tömés”) – a legutóbbi korábbi kezelés a fogon, tényként a kartonból */
export function historyLines(recs: HistRec[], teeth: number[], o: { patientId: string; before: string; exclude?: string | null; typeName: (id: string) => string }): { tooth: number; text: string }[] {
  const own = recs.filter(r => r.patientId === o.patientId && r.id !== o.exclude && r.date <= o.before).sort((a, b) => b.date.localeCompare(a.date))
  const out: { tooth: number; text: string }[] = []
  for (const n of [...new Set(teeth)].sort((a, b) => a - b)) {
    for (const r of own) {
      const its = r.items?.length
        ? r.items.filter(i => i.tooth === n && i.state !== 'postponed').map(i => ({ typeId: i.typeId, sf: i.surfaces }))
        : r.teeth.includes(n) ? r.typeIds.map(t => ({ typeId: t, sf: (r.surfaces?.[n] || []) as string[] })) : []
      if (!its.length) continue
      const txt = [...new Set(its.map(i => `${i.sf.length ? i.sf.join('') + ' ' : ''}${shortType(o.typeName(i.typeId))}`))].join(', ')
      out.push({ tooth: n, text: `${n}: ${r.date.slice(0, 7)} ${txt}` })
      break
    }
  }
  return out
}

/* =====================================================================
 * 12. pont 2.: gyógyszer – egészségügyi figyelmeztetés ütközés (csak jelez, nem blokkol, nem kerül a laikus változatba)
 * ===================================================================== */
export interface ConflictHit { key: string; drug: string; group: string; sens: string; warning: string; via: 'diktálás' | 'anyag'; src: string; stem: string }
const stemOf = (w: string) => { const n = norm(w).trim(); return n.length > 6 ? n.slice(0, 6) : n }
/** a szóval kezdődő (ragozott) előfordulás a normalizált szövegben („ibuprofent” ← ibuprofen) */
const hasStem = (text: string, stem: string) => !!stem && new RegExp(`(?<![a-z])${stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(norm(text))
/** az érzékenység kulcsszava szerepel-e a figyelmeztetésben (a kulcsszó töve, pl. „vérhígító” → „verhig”) */
export function sensMatch(sens: string, warning: string): string | null {
  const w = norm(warning)
  for (const k of sens.split(/[,;]+/).map(x => x.trim()).filter(Boolean)) { const st = stemOf(k); if (st.length >= 3 && w.includes(st)) return k }
  return null
}
export function conflictHits(o: { texts: string[]; mats: string[]; warning: string; list: ConflictRow[] }): ConflictHit[] {
  if (!o.warning?.trim()) return []
  const out: ConflictHit[] = []
  for (const r of o.list) {
    const st = stemOf(r.drug); if (st.length < 4) continue
    const k = sensMatch(r.sens, o.warning); if (!k) continue
    const src = o.texts.find(t => hasStem(t, st)), mat = o.mats.find(m => hasStem(m, st))
    if (!src && !mat) continue
    const key = `${norm(r.drug)}|${norm(r.group)}`
    if (out.some(h => h.key === key)) continue
    out.push({ key, drug: r.drug, group: r.group, sens: k, warning: o.warning.trim(), via: src ? 'diktálás' : 'anyag', src: src || mat || '', stem: st })
  }
  return out
}
/** az összefoglaló sora érintett-e (a sor szövegében szerepel a gyógyszer / anyag töve) */
export const lineConflicts = (text: string, hits: ConflictHit[]) => hits.filter(h => hasStem(text, h.stem))

/* =====================================================================
 * 13. pont: több diktálás egy kezelésen belül – pontosítás és ismétlés
 * ===================================================================== */
export const sentencesOf = (text: string) => String(text || '').split(/(?<=[.!?;])\s+|\n+/).map(s => s.trim()).filter(Boolean)
/** pontosító mondat jelzője („Nem, a 37-es.”, „Mégis két ampulla.”, „Helyesen: …”) */
// v2.27b 3. pont 4.: a „ja nem”, „nem, bocs”, „bocs,” is javító szó (a v227.ts biztonsági hálójának CORR_RE mintájától eltérő – ezért más néven)
export const PONTOSITO_RE = /^(?:(?:ja|jaj|de)\s+)?(nem\s*,|nem\s+bocs|nem\s+(a|az)\s|nem\s+\d|megsem\b|megis\b|helyesen\b|javitom\b|javitas\s*:|bocsanat\b|bocs\s*,|pardon\b|vagyis\b|azaz\b)/
export interface Correction { kind: 'tooth' | 'qty'; from?: number; to: number; item?: string; src: string }
export interface CorrResult { text: string; toothSub: Record<number, number>; qty: Record<string, number>; list: Correction[] }
/** a mondat értelmezése (a hívó értelmezője – ugyanaz, mint a kezelés feldolgozása) */
export type SentFacts = (s: string) => { teeth: number[]; qty: Record<string, number>; /** v2.27b: a mondat kezeléstípusai (a javított fog mellett kimondott kezelés megmarad) */ types?: string[] }
const numTok = (w: string): number | null => { const n = norm(w).replace(/[^a-z0-9]/g, ''); return /^\d+$/.test(n) ? Number(n) : n ? wordNumber(n) : null }
/**
 * a későbbi pontosítás érvényes: a fogszám-pontosítás a korábbi (utoljára említett) fogot cseréli (`toothSub`, mint a fogszám-válasz),
 * a mennyiség-pontosítás a korábbi mondat azonos egységű / anyagú számát írja át (pl. „két ampulla” → „3 ampulla”); a pontosító mondat kikerül.
 * Pontosításnak csak a jelzőszóval kezdődő, fogszámot vagy mennyiséget tartalmazó mondat számít – a többi változatlan marad.
 */
export function corrections(text: string, facts: SentFacts): CorrResult {
  const sents = sentencesOf(text)
  const keep: string[] = [], toothSub: Record<number, number> = {}, qty: Record<string, number> = {}, list: Correction[] = []
  let lastTooth: number | null = null
  const cur = (n: number) => toothSub[n] ?? n
  for (const s of sents) {
    const n = norm(s).trim()
    if (!PONTOSITO_RE.test(n)) {
      const f = facts(s); if (f.teeth.length) lastTooth = cur(f.teeth[f.teeth.length - 1]!)
      keep.push(s); continue
    }
    const f = facts(s)
    let used = false, keptCorr = false
    if (f.teeth.length) {
      const to = f.teeth[f.teeth.length - 1]!
      const from = /\bhanem\b/.test(n) && f.teeth.length > 1 ? f.teeth[0]! : lastTooth
      if (from !== null && from !== to) {
        Object.keys(toothSub).forEach(k => { if (toothSub[Number(k)] === from) toothSub[Number(k)] = to })
        toothSub[from] = to; list.push({ kind: 'tooth', from, to, src: s }); used = true
      }
      lastTooth = to
    }
    for (const [item, q] of Object.entries(f.qty)) {
      // a pontosító mondat száma utáni szó (egység vagy anyag) → a korábbi mondat azonos szava előtti szám átírása
      const toks = s.split(/\s+/)
      const ni = toks.findIndex(w => numTok(w) === q)
      const unit = ni >= 0 ? norm(toks[ni + 1] || '').replace(/[^a-z]/g, '').slice(0, 4) : ''
      let rewrote = false
      if (unit.length >= 3) {
        for (let k = keep.length - 1; k >= 0 && !rewrote; k--) {
          const t = keep[k]!.split(/(\s+)/)
          for (let i = t.length - 1; i >= 2; i--) {
            if (norm(t[i]!).replace(/[^a-z]/g, '').startsWith(unit) && numTok(t[i - 2]!) !== null && facts(keep[k]!).qty[item] !== undefined) {
              const tail = t[i - 2]!.match(/[^\p{L}\d]+$/u)?.[0] || ''
              t[i - 2] = String(q) + tail; keep[k] = t.join(''); rewrote = true; break
            }
          }
        }
      }
      qty[item] = q; list.push({ kind: 'qty', item, to: q, src: s }); used = true
      if (!rewrote && !keptCorr) { keptCorr = true; const m = n.match(/^\s*(nem\s*,?|megsem|megis|helyesen\s*:?|javitom\s*:?|javitas\s*:|bocsanat\s*,?|pardon\s*,?|vagyis|azaz)\s*/); keep.push(m && n.length === s.trim().length ? s.trim().slice(m[0].length) : s) }
    }
    if (!used) keep.push(s)
    // v2.27b 3. pont 4.: a javított fog mellett kimondott kezelés („Nem, bocs, harminchatos, foghúzás.”) megmarad – a javító szó nélkül
    else if (!keptCorr && f.types?.length && !Object.keys(f.qty).length) { const m = n.match(/^\s*(?:(?:ja|jaj|de)\s+)?(?:nem\s*,?\s*(?:bocs\w*\s*,?)?|megsem|megis|helyesen\s*:?|javitom\s*:?|javitas\s*:|bocs\w*\s*,?|pardon\s*,?|vagyis|azaz)\s*/); keep.push(m && n.length === s.trim().length ? s.trim().slice(m[0].length) : s) }
  }
  return { text: keep.join(' '), toothSub, qty, list }
}
/** a pontosítás által módosult sorok jelölése (✦, átnézésre): a fog vagy a „szám + egység” szerepel a sorban */
export function correctedLine(text: string, list: Correction[], unitOf: (item: string) => string): boolean {
  const n = norm(text)
  return list.some(c => (c.kind === 'tooth' ? new RegExp(`(?<!\\d)${c.to}(?!\\d)`).test(n) : new RegExp(`(?<![\\d,])${c.to}\\s+${norm(unitOf(c.item!)).slice(0, 4)}`).test(n)))
}

/** ismétlés-szűrés: azonos kategória és lényegében azonos szöveg → egyszer; ha a szám eltér (pl. napi kétszer → háromszor), a későbbi érvényes, jelölve */
const words = (t: string) => norm(t).split(/[^a-z0-9]+/).filter(w => w.length >= 3 && numTok(w) === null)
const nums = (t: string) => t.split(/\s+/).map(numTok).filter((x): x is number => x !== null).sort((a, b) => a - b).join(',')
export function similarity(a: string, b: string): number {
  const A = new Set(words(a)), B = new Set(words(b))
  if (!A.size && !B.size) return 1
  let i = 0; A.forEach(w => { if (B.has(w) || [...B].some(x => x.slice(0, 5) === w.slice(0, 5) && w.length >= 5)) i++ })
  return i / (A.size + B.size - i)
}
export const SAME_MIN = 0.7
export function dedupeStmts<T extends { text: string; cat?: string }>(list: T[]): (T & { corr?: boolean })[] {
  const out: (T & { corr?: boolean })[] = []
  for (const s of list) {
    const j = out.findIndex(o => (o.cat ?? '') === (s.cat ?? '') && similarity(o.text, s.text) >= SAME_MIN)
    if (j < 0) { out.push({ ...s }); continue }
    if (nums(out[j]!.text) === nums(s.text)) continue
    // pontosítás: a későbbi érvényes (a korábbi helyére, jelölve)
    out.splice(j, 1); out.push({ ...s, corr: true })
  }
  return out
}
export const dedupeTexts = (l: string[]) => dedupeStmts(l.map(text => ({ text }))).map(x => x.text)

/* =====================================================================
 * 1. pont 6.: a páciensnek küldött változat mondatai – a kiküldési előnézetben vehetők ki / tehetők be
 * ===================================================================== */
export interface LayCand { id: string; cat: 'tanacs' | 'lefolyas' | 'egyeb' | 'elteres'; text: string; flag: string[]; on: boolean }
export interface LayState { cands: LayCand[]; /** az utoljára generált szöveg (kézi módosítás felismeréséhez) */ gen?: string }
export function layExtra(l: LayState | undefined): { advice: string[]; notes: string[] } {
  const on = (l?.cands || []).filter(c => c.on)
  return { advice: on.filter(c => c.cat === 'tanacs').map(c => c.text), notes: on.filter(c => c.cat !== 'tanacs').map(c => c.text) }
}
export const LAY_CAT_LABEL: Record<LayCand['cat'], string> = { tanacs: 'tanács', lefolyas: 'lefolyás / megjegyzés', egyeb: 'egyéb', elteres: 'eltérés' }

/* =====================================================================
 * 14. pont: elvárt összefoglaló-sor, összevetés, összefoglaló-lefedettség
 * ===================================================================== */
/** elvárt összefoglaló-sor: szakasz + tartalom; `keys`: a kulcsadatok (szám, fog, anyag, kulcsszó; „a|b” = bármelyik), amelyeknek a szakaszban szerepelniük kell;
 * `not`: ami nem szerepelhet (pl. a pontosítás előtti érték) */
export interface SumExpect { section: string; text: string; keys: string[]; not?: string[] }
export type SumVerdict = '✓' | 'részben' | '✗'
export const SUM_VERDICTS: SumVerdict[] = ['✓', 'részben', '✗']
export const sumExpectText = (e: SumExpect) => `${e.section}: ${e.text}`
/** a kulcs szerepel-e a szövegben: szám esetén számjeggyel vagy számszóval („háromszor” = 3), különben a normalizált szövegrész */
export function keyIn(key: string, text: string): boolean {
  const n = norm(text)
  return key.split('|').some(alt => {
    const k = norm(alt).trim(); if (!k) return false
    const m = k.match(/^(\d+)(?:\s+(.+))?$/)
    if (!m) return n.includes(k)
    const toks = n.split(/[^a-z0-9]+/).filter(Boolean)
    return toks.some((w, i) => numTok(w) === Number(m[1]) && (!m[2] || toks.slice(i + 1).join(' ').startsWith(m[2]!)))
  })
}
/** ✓: az elvárt szakasz szövegében minden kulcsadat szerepel (és a tiltott nem); részben: a szakaszban egy része, vagy minden kulcs megvan, de más szakaszban; ✗: egyik sem */
export function sumVerdict(e: SumExpect, lines: { section: string; text: string }[]): { verdict: SumVerdict; got: string; missing: string[] } {
  const sec = lines.filter(l => l.section === e.section).map(l => l.text).join(' ')
  const all = lines.map(l => l.text).join(' ')
  const miss = e.keys.filter(k => !keyIn(k, sec))
  const bad = (e.not || []).filter(k => keyIn(k, sec))
  if (sec && !miss.length && !bad.length) return { verdict: '✓', got: sec, missing: [] }
  if (sec && (miss.length < e.keys.length || bad.length)) return { verdict: 'részben', got: sec, missing: [...miss, ...bad.map(b => 'nem várt: ' + b)] }
  if (e.keys.length && e.keys.every(k => keyIn(k, all))) return { verdict: 'részben', got: lines.filter(l => e.keys.some(k => keyIn(k, l.text))).map(l => `${l.section}: ${l.text}`).join(' '), missing: [`szakasz: ${e.section}`] }
  return { verdict: '✗', got: sec, missing: sec ? miss : [`szakasz: ${e.section}`, ...miss] }
}
export interface SumCounts { n: number; '✓': number; 'részben': number; '✗': number }
export function sumCoverage(v: SumVerdict[]): SumCounts {
  const c: SumCounts = { n: 0, '✓': 0, 'részben': 0, '✗': 0 }
  v.forEach(x => { c.n++; c[x]++ })
  return c
}
export const sumHeadline = (c: SumCounts) => `${c['✓']} / ${c.n} összefoglaló-sor helyes (${c.n ? Math.round(c['✓'] / c.n * 100) : 0}%)`
/** a státuszkód neve */
export const statusNameOf = (dict: StatusDef[], code: string) => dict.find(d => d.id === code)?.name || code
/** a szakaszok (a labor elvárt összefoglaló-sorának választójához) – a v26 SUMMARY_SECTIONS-szel azonos sorrend */
export const SUMMARY_SECTIONS_C = [SEC.panasz, SEC.lelet, SEC.diag, SEC.done, SEC.tanacs, SEC.terv, SEC.megj, SEC.info] as const
