// Demó v2.12b – gyűjtő v2.12 2. pont: parodontális státusz diktálással.
// Fogonként hat ponton tasakmélység (bukkális / vesztibuláris oldal: meziális, középső, disztális; lingvális / palatinális oldal ugyanígy),
// vérzés szondázásra (pontonként), mozgathatóság (0–3). A diktálás értelmezése a teljes szöveg újrajátszásával történik
// (determinisztikus: a „vissza”, a „tizenhat újra” és a kézi javítás így mindig ugyanarra az eredményre vezet). Tiszta, tesztelhető függvények.
import type { Dentition } from './types'
import { norm } from './dates'
import { archOf, validTooth } from './teeth'
import { wordNumber } from './v210'

/** egy fog parodontális adatai: pd/bop indexe 0–2 = bukkális M, K, D; 3–5 = lingvális M, K, D */
export interface PerioTooth { pd: (number | null)[]; bop: boolean[]; mob: number | null }
export type PerioTeeth = Record<number, PerioTooth>
export interface PerioExam { id: string; patientId: string; date: string; doctorId?: string | null; recordId?: string | null; teeth: PerioTeeth; missing: number[] }
/** egy lépés: fog + oldal (0 = bukkális / vesztibuláris, 1 = lingvális / palatinális) */
export interface PerioStep { tooth: number; side: 0 | 1 }
export interface PerioState {
  teeth: PerioTeeth
  missing: number[]
  /** a következő mérés helye (null: a sor végére ért) */
  cur: PerioStep | null
  /** a legutóbb kitöltött lépés */
  last: PerioStep | null
  /** 'side': kvadránsonként előbb a bukkális, majd a lingvális oldal; 'tooth': fogonként mindkét oldal (hat szám) */
  mode: 'side' | 'tooth'
  warns: string[]
}

/** életszerűségi határ: 15 mm feletti tasak irreális (v2.11 5. pont szerint jelezve, nem rögzül) */
export const PD_MAX = 15
/** a kiemelés határa: a 4 mm-es és mélyebb tasak */
export const PD_DEEP = 4
export const SIDE_NAMES = ['bukkális', 'lingvális'] as const
export const SITE_NAMES = ['meziális', 'középső', 'disztális'] as const
export const emptyTooth = (): PerioTooth => ({ pd: [null, null, null, null, null, null], bop: [false, false, false, false, false, false], mob: null })

/** a fogak megszokott sorrendje: 18→11, 21→28, 38→31, 41→48 (körbe a fogíven) */
export function toothOrder(d: Dentition = 'permanent'): number[] {
  const a = archOf(d)
  const lowerRev = [...a.lower].reverse() // 38…31, 41…48
  return [...a.upper, ...lowerRev]
}
const quadOf = (n: number) => Math.floor(n / 10)
/** a lépések sorrendje: kvadránsonként előbb a bukkális, majd a lingvális oldal ('side'), vagy fogonként mindkét oldal ('tooth'); a hiányzó fog kimarad */
export function perioSequence(d: Dentition, missing: Iterable<number>, mode: 'side' | 'tooth' = 'side'): PerioStep[] {
  const miss = new Set(missing)
  const order = toothOrder(d).filter(n => !miss.has(n))
  if (mode === 'tooth') return order.flatMap(n => [{ tooth: n, side: 0 as const }, { tooth: n, side: 1 as const }])
  const out: PerioStep[] = []
  const quads = [...new Set(order.map(quadOf))]
  for (const q of quads) {
    const qs = order.filter(n => quadOf(n) === q)
    qs.forEach(n => out.push({ tooth: n, side: 0 }))
    qs.forEach(n => out.push({ tooth: n, side: 1 }))
  }
  return out
}

/* ---------- a diktálás szavai ---------- */
const SIDE_B = /^(bukk|bucc|veszt|vest|labi|kulso|kulse)/
const SIDE_L = /^(lingv|ling|palat|oral|belso|nyelv|szajpad)/
const SITE_M = /^(mezi|mesi)/, SITE_K = /^(kozep|kozepso|kozepen|centr)/, SITE_D = /^(diszt|dist)/
const BLEED = /^(verz|verez|vereze)/
const MOB = /^(mozg|mobil|lotyog|inog)/
const MISSING = /^(hianyz|hianyo|kihuzva|eltavolit|nincs)/
const BACK = /^(vissza|visszale)/
const REDO = /^(ujra|ujrakezd|ujramer)/
const CMD = /^(parodont|periodont)/
const SKIP = /^(os|es|as|fog|fogon|fognal|fogat|foga|statusz|statuszt|tasak\w*|melyseg\w*|mm|milli\w*|meziodisztalis|pont\w*|a|az|es|oldal\w*|oldalon|is)$/
const ORDW: Record<string, number> = { nullas: 0, egyes: 1, kettes: 2, harmas: 3, negyes: 4 }
const TENW: [string, number][] = [['tizen', 10], ['huszon', 20], ['harminc', 30], ['negyven', 40], ['otven', 50], ['hatvan', 60], ['hetven', 70], ['nyolcvan', 80]]
const UNITW: [string, number][] = [['egy', 1], ['ketto', 2], ['ket', 2], ['harom', 3], ['negy', 4], ['ot', 5], ['hat', 6], ['het', 7], ['nyolc', 8], ['kilenc', 9]]
/** összetett számnév („tizenöt”, „negyvenhatos”) – a közös számértelmező a „tizenöt”-öt nem mindig ismeri fel */
function compound(w: string): number | null {
  for (const [t, tv] of TENW) {
    if (!w.startsWith(t)) continue
    const rest = w.slice(t.length)
    for (const [u, uv] of UNITW) if (rest.startsWith(u) && /^(|os|es|as|ot|et|at|ost|est|ast|on|en|an|nal|nel)$/.test(rest.slice(u.length))) return tv + uv
  }
  return null
}

interface Tok { t: string; num: number | null; sep: boolean; colon: boolean }
function toks(text: string): Tok[] {
  const s = norm(text)
    .replace(/[.!?;\n|]+/g, ' | ')
    .replace(/:/g, ' : ')
    .replace(/,/g, ' , ')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])(\d)/g, '$1 $2')
  const out: Tok[] = []
  for (const w of s.split(/[^a-z0-9|:,]+/).filter(Boolean)) {
    if (w === '|') { out.push({ t: w, num: null, sep: true, colon: false }); continue }
    if (w === ':') { out.push({ t: w, num: null, sep: false, colon: true }); continue }
    if (w === ',') continue
    if (/^\d+$/.test(w)) {
      const v = parseInt(w, 10)
      // „323” (a felismerő egybeírta a három értéket) → 3, 2, 3 – ha nem fogszám
      if (w.length === 3 && !validTooth(v)) { for (const c of w) out.push({ t: c, num: Number(c), sep: false, colon: false }); continue }
      out.push({ t: w, num: v, sep: false, colon: false }); continue
    }
    out.push({ t: w, num: ORDW[w] ?? compound(w) ?? wordNumber(w), sep: false, colon: false })
  }
  return out
}
const isTooth = (v: number | null) => v !== null && v >= 11 && validTooth(v)

/** a parancs („parodontális státusz”) helye a szövegben: utána a parodontális diktálás következik */
export function perioCommandAt(text: string): number {
  const m = /parodont\p{L}*\s+st[aá]tusz\p{L}*|periodont\p{L}*\s+st[aá]tusz\p{L}*/iu.exec(text)
  return m ? m.index : -1
}
export const hasPerioCommand = (text: string) => perioCommandAt(text) >= 0
/** a parancs utáni szöveg (a parancs nélkül) */
export function afterPerioCommand(text: string): string {
  const m = /(parodont|periodont)\p{L}*\s+st[aá]tusz\p{L}*[\s.,:;!]*/iu.exec(text)
  return m ? text.slice(m.index + m[0].length) : text
}

/* ---------- v2.12c (gyűjtő v2.12 11. pont): a mondat parodontális „alakja” – a kezelési diktálás mondatonkénti felismeréséhez ---------- */
export interface PerioShape {
  /** a mondatban elhangzó fogszámok */
  teeth: number[]
  /** a fogszámon kívüli, tasakmélységnek értelmezhető számok (≤ 15) darabszáma */
  values: number
  side: boolean; tasak: boolean; bleed: boolean; mob: boolean; back: boolean; redo: boolean; missing: boolean
  /** a parodontális szókincsen kívüli szavak */
  words: string[]
}
export function perioShape(sent: string): PerioShape {
  const out: PerioShape = { teeth: [], values: 0, side: false, tasak: false, bleed: false, mob: false, back: false, redo: false, missing: false, words: [] }
  for (const x of toks(sent)) {
    if (x.sep || x.colon) continue
    if (isTooth(x.num)) { out.teeth.push(x.num!); continue }
    if (x.num !== null) { if (x.num <= PD_MAX) out.values++; continue }
    const t = x.t
    if (SIDE_B.test(t) || SIDE_L.test(t)) out.side = true
    else if (/^tasak/.test(t)) out.tasak = true
    else if (BLEED.test(t)) out.bleed = true
    else if (MOB.test(t)) out.mob = true
    else if (BACK.test(t)) out.back = true
    else if (REDO.test(t)) out.redo = true
    else if (MISSING.test(t)) out.missing = true
    else if (!SKIP.test(t) && !SITE_M.test(t) && !SITE_K.test(t) && !SITE_D.test(t)) out.words.push(t)
  }
  return out
}
/** szóbeli jelzés: a parodontális státusz következik („parodontális státusz”, „most a paro”, „tasakmérés”, „paro következik”) */
export const PERIO_IN_RE = /(?:parodont|periodont)[a-z]*\s+statusz[a-z]*|\b(?:most|jon|johet|kovetkezik)\s+a\s+paro[a-z]*\b|\bparo(?:\s+statusz[a-z]*)?\s+(?:kovetkezik|jon|indul|kezd[a-z]*)\b|\bparo\s+statusz[a-z]*|\btasakmeres[a-z]*/
/** szóbeli kilépés: „paro kész”, „parodontális státusz vége”, „vissza a kezeléshez”, „tasakmérés kész” */
export const PERIO_OUT_RE = /\b(?:paro|parodont[a-z]*(?:\s+statusz[a-z]*)?|periodont[a-z]*(?:\s+statusz[a-z]*)?|tasakmeres[a-z]*)\s+(?:kesz|vege|befejez[a-z]*|lezar[a-z]*)\b|\bvissza\s+a\s+kezeles[a-z]*/

export interface PerioOpts { dentition?: Dentition; missing?: number[]; base?: PerioTeeth }
const clone = (t: PerioTeeth): PerioTeeth => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, { pd: [...v.pd], bop: [...v.bop], mob: v.mob }]))

/**
 * A parodontális diktálás értelmezése (a teljes szöveg újrajátszása):
 * „tizenhat bukkális: három kettő három, vérzik” – a fog és az oldal után a három érték; utána a program magától a következő helyre lép;
 * „tizenhat: három kettő három, négy három három” – oldal nélkül hat érték: bukkális, majd lingvális (ilyenkor a továbblépés fogonként);
 * „vissza” – egy lépéssel vissza (a következő számok felülírják); „tizenhat újra” – a fog adatai törlődnek, újra a 16 bukkális jön;
 * „vérzik” – az utolsó mérés pontjain (a három érték között kimondva: az előző ponton; „vérzik meziálisan”: csak ott);
 * „mozgathatóság kettő” – a fog mozgathatósága (0–3); „tizenhat hiányzik” – a fog kimarad.
 * Irreális érték (15 mm felett, érvénytelen fog, 3-nál nagyobb mozgathatóság) jelzést kap, és nem rögzül.
 */
export function perioRun(text: string, o: PerioOpts = {}): PerioState {
  const d = o.dentition || 'permanent'
  const missing = new Set(o.missing || [])
  const teeth: PerioTeeth = clone(o.base || {})
  const warns: string[] = []
  let mode: 'side' | 'tooth' = 'side'
  const seq = () => perioSequence(d, missing, mode)
  const idxOf = (st: PerioStep | null) => (st ? seq().findIndex(x => x.tooth === st.tooth && x.side === st.side) : -1)
  let cur = (seq()[0] || null) as PerioStep | null
  let last = null as PerioStep | null
  let buf: number[] = []
  /** a fog után, oldal megadása nélkül kimondott értékek: hat érték → mindkét oldal */
  const next = (st: PerioStep) => { const s = seq(); const i = s.findIndex(x => x.tooth === st.tooth && x.side === st.side); return i >= 0 ? s[i + 1] || null : null }
  const tooth = (n: number) => (teeth[n] ||= emptyTooth())
  const write = () => {
    if (!cur) { warns.push('a sor végére ért – nincs több fog'); buf = []; return }
    const t = tooth(cur.tooth)
    buf.forEach((v, k) => { t.pd[cur!.side * 3 + k] = v })
    last = cur; buf = []
    cur = next(cur)
  }
  const T = toks(afterPerioCommand(text))
  // egy mondatrész (két elválasztó vagy fogemlítés közötti) értékeinek száma – a hat értékes forma felismeréséhez
  const valuesAhead = (from: number) => { let c = 0; for (let k = from; k < T.length; k++) { const x = T[k]!; if (x.sep || isTooth(x.num) || BACK.test(x.t) || MOB.test(x.t)) break; if (x.num !== null && !isTooth(x.num)) c++ } return c }
  for (let i = 0; i < T.length; i++) {
    const x = T[i]!
    if (x.sep) { if (buf.length) { warns.push(`${cur ? cur.tooth + ' ' + SIDE_NAMES[cur.side] : '?'}: csak ${buf.length} érték hangzott el (3 kell)`); buf = [] } continue }
    if (x.colon || CMD.test(x.t)) continue
    if (BACK.test(x.t)) {
      buf = []
      const s = seq(); const i0 = idxOf(cur ?? null)
      const prev = i0 > 0 ? s[i0 - 1]! : i0 < 0 && s.length ? s[s.length - 1]! : null
      if (prev) cur = prev
      continue
    }
    if (BLEED.test(x.t)) {
      // a három érték között kimondva: az előző ponton
      if (buf.length && cur) { tooth(cur.tooth).bop[cur.side * 3 + buf.length - 1] = true; continue }
      const at = last; if (!at) continue
      const sites: number[] = []
      for (let k = i + 1; k < Math.min(T.length, i + 4); k++) {
        const y = T[k]!; if (y.sep) break
        if (SITE_M.test(y.t)) sites.push(0); else if (SITE_K.test(y.t)) sites.push(1); else if (SITE_D.test(y.t)) sites.push(2)
      }
      for (let k = Math.max(0, i - 2); k < i; k++) {
        const y = T[k]!
        if (SITE_M.test(y.t)) sites.push(0); else if (SITE_K.test(y.t)) sites.push(1); else if (SITE_D.test(y.t)) sites.push(2)
      }
      ;(sites.length ? [...new Set(sites)] : [0, 1, 2]).forEach(k => { tooth(at.tooth).bop[at.side * 3 + k] = true })
      continue
    }
    if (MOB.test(x.t)) {
      // a következő szám a mozgathatóság foka
      let k = i + 1; while (k < T.length && !T[k]!.sep && T[k]!.num === null) k++
      const v = T[k]?.sep ? null : T[k]?.num ?? null
      const n = last?.tooth ?? cur?.tooth
      if (v === null || n === undefined) continue
      if (v > 3) warns.push(`${n}: irreális mozgathatóság (${v}) – 0–3 lehet`)
      else tooth(n).mob = v
      i = k
      continue
    }
    if (isTooth(x.num)) {
      const n = x.num!
      if (buf.length) { warns.push(`${cur ? cur.tooth + ' ' + SIDE_NAMES[cur.side] : '?'}: csak ${buf.length} érték hangzott el (3 kell)`); buf = [] }
      // „tizenhat hiányzik” / „tizenhat újra”
      const nx = T[i + 1]?.colon ? T[i + 2] : T[i + 1]
      if (nx && MISSING.test(nx.t)) { let c2 = cur; while (c2 && c2.tooth === n) c2 = next(c2); missing.add(n); delete teeth[n]; cur = c2; i++; continue }
      if (missing.has(n)) {
        if (nx && REDO.test(nx.t)) { missing.delete(n) } else { warns.push(`${n}: hiányzó fog – kimarad`); /* a következő értékek ne kerüljenek máshová */ let k = i + 1; while (k < T.length && !T[k]!.sep && !isTooth(T[k]!.num)) k++; i = k - 1; continue }
      }
      if (nx && REDO.test(nx.t)) { teeth[n] = emptyTooth(); mode = 'side'; cur = { tooth: n, side: 0 }; i++; continue }
      // oldal
      let side: 0 | 1 | null = null
      for (let k = i + 1; k < Math.min(T.length, i + 3); k++) { const y = T[k]!; if (y.sep || y.num !== null) break; if (SIDE_B.test(y.t)) side = 0; else if (SIDE_L.test(y.t)) side = 1 }
      if (side === null) mode = valuesAhead(i + 1) >= 4 ? 'tooth' : mode
      else mode = 'side'
      cur = { tooth: n, side: side ?? 0 }
      continue
    }
    if (x.num !== null) {
      const v = x.num
      // érvénytelen fog: a 15-nél nagyobb, nem fogszám érték fog helyén (kettőspont / oldal / „újra” után)
      const nx = T[i + 1]
      if (v > PD_MAX) {
        const asTooth = v >= 11 && v <= 99 && (nx?.colon || (nx && (SIDE_B.test(nx.t) || SIDE_L.test(nx.t) || REDO.test(nx.t))))
        if (asTooth) { warns.push(`${v}: érvénytelen fog`); let k = i + 1; while (k < T.length && !T[k]!.sep && !isTooth(T[k]!.num)) k++; i = k - 1; buf = [] }
        else { warns.push(`${cur ? cur.tooth + ' ' + SIDE_NAMES[cur.side] : '?'}: irreális tasakmélység (${v} mm) – nem rögzült`); buf = []; let k = i + 1; while (k < T.length && !T[k]!.sep && !isTooth(T[k]!.num) && T[k]!.num !== null) k++; i = k - 1 }
        continue
      }
      buf.push(v)
      if (buf.length === 3) write()
      continue
    }
    if (SKIP.test(x.t)) continue
  }
  if (buf.length) warns.push(`${cur ? cur.tooth + ' ' + SIDE_NAMES[cur.side] : '?'}: csak ${buf.length} érték hangzott el (3 kell)`)
  return { teeth, missing: [...missing].sort((a, b) => a - b), cur, last, mode, warns }
}

/* ---------- kézi javítás (a diagramon) ---------- */
export interface PerioManual { pd?: Record<string, number | null>; bop?: Record<string, boolean>; mob?: Record<string, number | null>; missing?: Record<string, boolean> }
/** a kézi javítások a diktálás eredményére (a hiányzó fog jelölése a sorrendet is módosítja, ezért az a futtatás előtt) */
export function perioApplyManual(st: PerioState, m: PerioManual): PerioState {
  const teeth = clone(st.teeth)
  const t = (n: number) => (teeth[n] ||= emptyTooth())
  Object.entries(m.pd || {}).forEach(([k, v]) => { const [n, i] = k.split(':').map(Number); t(n!).pd[i!] = v })
  Object.entries(m.bop || {}).forEach(([k, v]) => { const [n, i] = k.split(':').map(Number); t(n!).bop[i!] = v })
  Object.entries(m.mob || {}).forEach(([k, v]) => { t(Number(k)).mob = v })
  return { ...st, teeth }
}
export function manualMissing(base: number[], m: PerioManual): number[] {
  const s = new Set(base)
  Object.entries(m.missing || {}).forEach(([k, v]) => { if (v) s.add(Number(k)); else s.delete(Number(k)) })
  return [...s].sort((a, b) => a - b)
}

/* ---------- összesítés, összefoglaló-sor, összevetés ---------- */
const fdiSort = (a: number, b: number) => a - b
export interface PerioStats { measured: number; deep: number[]; bopSites: number; sites: number; mob: [number, number][]; maxPd: number }
export function perioStats(teeth: PerioTeeth): PerioStats {
  const deep: number[] = [], mob: [number, number][] = []
  let bopSites = 0, sites = 0, measured = 0, maxPd = 0
  for (const [k, t] of Object.entries(teeth)) {
    const n = Number(k)
    const vals = t.pd.filter((v): v is number => v !== null)
    if (vals.length) measured++
    sites += vals.length
    if (vals.some(v => v >= PD_DEEP)) deep.push(n)
    maxPd = Math.max(maxPd, ...vals, 0)
    bopSites += t.bop.filter(Boolean).length
    if (t.mob !== null && t.mob > 0) mob.push([n, t.mob])
  }
  return { measured, deep: deep.sort(fdiSort), bopSites, sites, mob: mob.sort((a, b) => a[0] - b[0]), maxPd }
}
/** a „Lelet / státusz” szakasz rövid sora: „Parodontális státusz felvéve; legalább 4 mm-es tasak: 16, 26, 46; vérzés: 12 ponton.” */
export function perioLine(teeth: PerioTeeth): string {
  const s = perioStats(teeth)
  const parts = ['Parodontális státusz felvéve']
  parts.push(s.deep.length ? `legalább ${PD_DEEP} mm-es tasak: ${s.deep.join(', ')}` : `${PD_DEEP} mm-es vagy mélyebb tasak nincs`)
  parts.push(s.bopSites ? `vérzés: ${s.bopSites} ponton` : 'vérzés nincs')
  if (s.mob.length) parts.push(`mozgathatóság: ${s.mob.map(([n, g]) => `${n} (${g})`).join(', ')}`)
  return parts.join('; ') + '.'
}
export type PerioTrend = 'better' | 'worse' | 'same'
/** összevetés a korábbi státusszal fogonként: romlott, ha bármely pont legalább 2 mm-t mélyült vagy az összeg legalább 3 mm-t nőtt; javult, ha az összeg legalább 2 mm-t csökkent és egy pont sem romlott */
export function perioCompare(prev: PerioTeeth, cur: PerioTeeth): Record<number, PerioTrend> {
  const out: Record<number, PerioTrend> = {}
  for (const [k, c] of Object.entries(cur)) {
    const p = prev[Number(k)]; if (!p) continue
    let sum = 0, worst = 0, n = 0
    for (let i = 0; i < 6; i++) { const a = p.pd[i], b = c.pd[i]; if (a == null || b == null) continue; n++; sum += b - a; worst = Math.max(worst, b - a) }
    if (!n) continue
    out[Number(k)] = worst >= 2 || sum >= 3 ? 'worse' : sum <= -2 ? 'better' : 'same'
  }
  return out
}
export function trendCounts(c: Record<number, PerioTrend>) { const v = Object.values(c); return { better: v.filter(x => x === 'better').length, worse: v.filter(x => x === 'worse').length } }

/* ---------- egymondatos parodontális lelet a kezelési diktálásban (LF-021: „Fog harminchat, tasakmélység öt milliméter, vérzés.”) ---------- */
export interface PerioMention { tooth: number; depth: number; bop: boolean }
export function perioMentions(text: string): PerioMention[] {
  const out: PerioMention[] = []
  for (const sent of text.split(/[.!?;\n]+/)) {
    const T = toks(sent).filter(x => !x.sep && !x.colon)
    const ti = T.findIndex(x => /^tasak/.test(x.t)); if (ti < 0) continue
    let tooth: number | null = null
    for (let k = 0; k < T.length; k++) if (k !== ti && isTooth(T[k]!.num) && (k < ti || tooth === null)) { if (k < ti) tooth = T[k]!.num; else if (tooth === null) tooth = T[k]!.num }
    let depth: number | null = null
    for (let k = ti + 1; k < T.length; k++) { const v = T[k]!.num; if (v !== null && !isTooth(v) && v <= PD_MAX) { depth = v; break } }
    if (tooth === null || depth === null) continue
    out.push({ tooth, depth, bop: T.some(x => BLEED.test(x.t)) })
  }
  return out
}
export const mentionLine = (m: PerioMention) => `${m.tooth}: tasakmélység ${m.depth} mm${m.bop ? ', vérzés' : ''}.`
/** a lefedettség „állapot” kategóriájának kódjai */
export const mentionFacts = (m: PerioMention) => [`${m.tooth}:tasakmelyseg-${m.depth}mm`, ...(m.bop ? [`${m.tooth}:verzes`] : [])]
/** a parodontális diktálás (parancs után) a lefedettség kategóriáiban: fogonként oldalanként „16:tasak-b-3-2-3”, „16:verzes”, „31:mozgathatosag-2” */
export function perioFacts(teeth: PerioTeeth): { fogszám: string[]; állapot: string[] } {
  const fog: string[] = [], st: string[] = []
  Object.keys(teeth).map(Number).sort(fdiSort).forEach(n => {
    const t = teeth[n]!
    const b = t.pd.slice(0, 3), l = t.pd.slice(3)
    const any = t.pd.some(v => v !== null) || t.mob !== null
    if (!any) return
    fog.push(String(n))
    if (b.every(v => v !== null)) st.push(`${n}:tasak-b-${b.join('-')}`)
    if (l.every(v => v !== null)) st.push(`${n}:tasak-l-${l.join('-')}`)
    if (t.bop.some(Boolean)) st.push(`${n}:verzes`)
    if (t.mob !== null) st.push(`${n}:mozgathatosag-${t.mob}`)
  })
  return { fogszám: fog, állapot: st }
}

/* ---------- demó: kitalált parodontális státuszok (legalább egy páciensnél korábbi is – az összevetéshez) ---------- */
/** determinisztikus álvéletlen (a demó adatai minden eszközön azonosak) */
function rnd(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 } }
export function demoPerio(seed: number, missing: number[], o: { deepTeeth?: number[]; worse?: number; bopRate?: number; mob?: Record<number, number> } = {}): PerioTeeth {
  const r = rnd(seed), out: PerioTeeth = {}
  const miss = new Set(missing)
  for (const n of toothOrder('permanent')) {
    if (miss.has(n)) continue
    const t = emptyTooth()
    const deep = o.deepTeeth?.includes(n)
    for (let i = 0; i < 6; i++) {
      const base = (i === 1 || i === 4) ? 2 : 3
      let v = base + (r() < 0.25 ? 1 : 0) - (r() < 0.2 ? 1 : 0)
      if (deep && (i === 0 || i === 2 || i === 3)) v += 2 + (o.worse || 0)
      t.pd[i] = Math.max(1, Math.min(9, v))
      t.bop[i] = (deep && r() < 0.6) || r() < (o.bopRate ?? 0.05)
    }
    t.mob = o.mob?.[n] ?? 0
    out[n] = t
  }
  return out
}
