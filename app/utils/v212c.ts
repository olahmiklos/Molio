// Demó v2.12c – gyűjtő v2.12 9. pont (Main-nézet előnézete: megmaradó állapot) és 10. pont (ⓘ súgó elhelyezése a képernyőn belül);
// 7. pont (tétel törlése – anyagsorok ⚠) és 11. pont (státusz és parodontális státusz a kezelési diktálásban).
import type { Dentition, Item, StatusDef, TreatmentType } from './types'
import { analyzeStatus, anyKw, findTeeth, kwMatchAt, tokenize, typeHitAt } from './parser'
import { norm } from './dates'
import { PERIO_IN_RE, PERIO_OUT_RE, perioShape } from './perio'
import { PERFECT_TOK } from './v219b'

/** a „Main-nézet előnézete” kapcsoló állapotának kulcsa (az adott böngészőben marad meg, amíg ki nem kapcsolják) */
export const PREVIEW_KEY = 'molio-main-nezet'
interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export function readPreview(st: Store | undefined | null): boolean {
  try { return st?.getItem(PREVIEW_KEY) === '1' } catch { return false }
}
export function writePreview(st: Store | undefined | null, on: boolean): void {
  try { if (on) st?.setItem(PREVIEW_KEY, '1'); else st?.removeItem(PREVIEW_KEY) } catch { /* privát mód */ }
}

/** 10. pont (c): az ⓘ buborék helye (fixed pozíció): alapból a jel alatt, középre igazítva; ha alul nincs hely, fölötte; mindig a képernyőn belül */
export function placeTip(r: { left: number; right: number; top: number; bottom: number }, size: { w: number; h: number }, vw: number, vh: number, gap = 6, margin = 8) {
  const w = Math.min(size.w, vw - 2 * margin)
  let left = (r.left + r.right) / 2 - w / 2
  left = Math.max(margin, Math.min(left, vw - w - margin))
  let top = r.bottom + gap
  if (top + size.h > vh - margin) top = r.top - gap - size.h
  top = Math.max(margin, Math.min(top, Math.max(margin, vh - size.h - margin)))
  return { left, top, maxWidth: vw - 2 * margin }
}

/** 6. pont (a): a Fog-panel „előzmény” sora – a páciens legutóbbi (korábbi) kezelése az adott fogon */
export interface HistRec { patientId: string; date: string; teeth: number[]; typeIds: string[]; items?: { tooth: number | null; typeId: string }[] }
export function toothHistory(records: HistRec[], patientId: string, tooth: number, beforeDate?: string) {
  const mine = records.filter(r => r.patientId === patientId && r.teeth.includes(tooth) && (!beforeDate || r.date <= beforeDate)).sort((a, b) => b.date.localeCompare(a.date))
  return mine.map(r => ({ date: r.date, typeIds: r.items ? [...new Set(r.items.filter(i => i.tooth === tooth).map(i => i.typeId))] : r.typeIds }))
}
/** 6. pont (b): melyik anyagsorok tartoznak a tételhez (a művelet kezelési csomagja alapján) – kölcsönös kiemeléshez */
export function matsOfType(types: { id: string; mats: { item: string }[] }[], typeId: string): string[] {
  return types.find(t => t.id === typeId)?.mats.map(m => m.item) || []
}

/* =====================================================================
 * 11. pont: státusz és parodontális státusz a kezelési diktálásban – szóbeli jelzés, külön kattintás nélkül.
 * Mondatonként: kezelés (tétel, anyag) / fogállapot (státusz) / parodontális mérés; a parodontális módba szóban
 * („parodontális státusz”, „most a paro”, „tasakmérés”) vagy az egyértelmű mérésre magától lép be; ki szóban
 * („paro kész”, „vissza a kezeléshez”) vagy magától, ha egyértelmű kezelési mondat jön. Tiszta, tesztelhető függvények.
 * ===================================================================== */
export type SentKind = 'treat' | 'status' | 'perio' | 'perioAmb' | 'perioIn' | 'perioOut' | 'statusIn' | 'treatIn' | 'other'
/** v2.15 1. pont (B-076): a státuszfelvétel szóbeli jelzése („Státuszfelvétel.”, „Most a státusz.”) – a mondat maga nem kezelés (nem „Állapotfelmérés, kontroll”) */
export const STATUS_IN_RE = /^(?:es\s+)?(?:most\s+)?(?:pedig\s+)?(?:jon\s+)?(?:a\s+)?(?:fogazati\s+)?statusz(?:\s*felvetel(?:e)?)?(?:\s+kovetkezik|\s+jon)?$/
/** v2.15 1. pont: a kezelés szóbeli jelzése („Most a kezelés.”) */
export const TREAT_IN_RE = /^(?:es\s+)?(?:most\s+)?(?:pedig\s+)?(?:jon\s+)?(?:a\s+)?kezeles(?:\s+kovetkezik|\s+jon)?$/
/** v2.16 (B-081): a státuszfelvétel vége („Státusz vége.”, „Státuszfelvétel kész.”) – a kezelés szóbeli jelzése */
export const STATUS_OUT_RE = /^(?:es\s+)?(?:a\s+)?(?:fogazati\s+)?statusz(?:\s*felvetel(?:e|nek)?)?\s+(?:vege|kesz|befejez[a-z]*|lezar[a-z]*)$/
// v2.16 (B-081): a kötőjeles alak („Paro-státusz”) is jelzés
const cmdKey = (sent: string) => norm(sent).replace(/[.!?;,:]+/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim()
const CMD_PRE = '^(?:es\\s+)?(?:most\\s+)?(?:pedig\\s+)?(?:a\\s+)?'
const PERIO_IN_ONLY = new RegExp(`${CMD_PRE}(?:${PERIO_IN_RE.source})$`)
const PERIO_OUT_ONLY = new RegExp(`${CMD_PRE}(?:${PERIO_OUT_RE.source})$`)
/**
 * v2.16 (B-081): nézetváltó / szerkezeti mondat („Státuszfelvétel.”, „Most a kezelés.”, „Kezelés következik.”, „Paro-státusz.”, „Státusz vége.”, „Paro kész.”):
 * önálló mondatként csak a nézetet / jelvényt váltja – nem szabad közlés (Megjegyzés, Lefolyás), nem kerül a páciensnek küldött változatba és az AI-hívás szövegébe.
 */
export function isViewCmd(sent: string): boolean {
  const k = cmdKey(sent)
  if (!k) return false
  return STATUS_IN_RE.test(k) || TREAT_IN_RE.test(k) || STATUS_OUT_RE.test(k) || PERIO_IN_ONLY.test(k) || PERIO_OUT_ONLY.test(k)
}
/** v2.16 (B-081): a szöveg a nézetváltó mondatok nélkül (az AI-hívás forrásszövegéhez) */
export function dropViewCmds(text: string): string {
  return splitSentences(text).filter(s => !isViewCmd(s)).join(' ')
}
/** a v2.15 1. pont kontextusa: a nézet (az utolsó felismert mondat fajtája) státusz-e – a következő mondatra */
export function nextStatusCtx(k: SentKind, cur: boolean): boolean {
  if (k === 'status' || k === 'statusIn') return true
  if (k === 'treat' || k === 'treatIn' || k === 'perio' || k === 'perioIn' || k === 'perioOut') return false
  return cur
}
export interface RouteCtx { types: TreatmentType[]; items: Item[]; statusDict: StatusDef[] }

/** mondatokra bontás (az írásjel a mondatnál marad) */
export const splitSentences = (text: string) => String(text || '').split(/(?<=[.!?;])\s+|\n+/).map(s => s.trim()).filter(Boolean)
/** a mondat közepén elhangzó be- / kilépő jelzésnél a mondat ott kettéválik (a böngésző felismerője írásjelet nem tesz) */
function splitAtCommands(raw: string): string[] {
  const sent = raw.normalize('NFC'), n = norm(sent)
  if (n.length !== sent.length) return [raw]
  const hits = [PERIO_OUT_RE, PERIO_IN_RE].map(re => ({ re, m: re.exec(n) })).filter((h): h is { re: RegExp; m: RegExpExecArray } => !!h.m).sort((x, y) => x.m.index - y.m.index)
  if (!hits.length) return [sent]
  const { re, m } = hits[0]!
  const clean = (t: string) => t.replace(/^[\s,.:;!?]+|[\s,:;]+$/g, '').trim()
  const before = clean(sent.slice(0, m.index)), cmd = sent.slice(m.index, m.index + m[0].length), after = clean(sent.slice(m.index + m[0].length))
  const out: string[] = before ? [before] : []
  const rest = after ? splitAtCommands(after) : []
  if (re === PERIO_OUT_RE) out.push(cmd, ...rest)
  else out.push(cmd + (rest[0] ? ' ' + rest[0] : ''), ...rest.slice(1))
  return out
}
/** a parancs utáni rész („Parodontális státusz: tizenhat bukkális …” → „tizenhat bukkális …”) */
const afterCmd = (raw: string, re: RegExp) => { const sent = raw.normalize('NFC'), m = re.exec(norm(sent)); return m && norm(sent).length === sent.length ? sent.slice(m.index + m[0].length).replace(/^[\s,.:;!?]+/, '').trim() : '' }

/** a státusz alakú (melléknévi) szó nem kezelés: „tömött”, „gyökérkezelt”, „koronás” */
const STATUS_FORM = /^(tomott|gyokerkezelt|gyokertomott|koronas|koronazott|implantatumos|hidtag)/
/** a főnév a többi lelettel együtt státusz („tizenhat korona, a többi ép”), egyedül kezelés („tizenhat korona”) */
const STATUS_NOUN = /^(korona|implantatum)$/
const isRest = (t: string) => t.startsWith('tobbi') || t.startsWith('maradek')
/** v2.15 1. pont: művelet-ige – az állapotszó („korona”) mellett ez teszi kezeléssé („korona készült”, „koronát rögzítettünk”) */
const OP_VERB = /^(keszul|keszit|keszult|rogzit|cementez|elokeszit|preparal|lenyomat|felhelyez|behelyez|atad|felragaszt|ragaszt|beultet|ultet|csere|cserel|javit|potol|eltavolit|levesz|levett|tervez|kezdunk|kezdtunk|kezdem|kezdtem|csinal)/
/** v2.16 (B-082): „16-os fog korona.”, „46-os fog implantátum.” – fogszám (számjeggyel) + „fog” + állapotfőnév, semmi más */
const BARE_STATUS = /^\d{2}\s*-?\s*(?:as|es|os|s)?\s+foga?\s+(?:korona|implantatum)\s*[.!?]?$/
interface SentInfo { treat: boolean; status: boolean; teeth: number }
function sentInfo(sent: string, c: RouteCtx, statusCtx = false): SentInfo {
  const toks = tokenize(norm(sent)).filter(t => t !== '|')
  const ms = findTeeth(toks, { wisdomAll: true, ctx: { types: c.types, items: c.items } })
  const rest = toks.some(isRest)
  const stPos = new Set<number>(), tyPos = new Set<number>(), matPos = new Set<number>()
  let mat = false
  toks.forEach((_, i) => {
    if (c.statusDict.some(d => d.kw.some(kw => kwMatchAt(toks, i, kw) > 0))) stPos.add(i)
    if (typeHitAt(toks, i, c.types).length) tyPos.add(i)
    if (c.items.some(it => anyKw(toks, i, it.kw))) matPos.add(i)
  })
  // v2.15 1. pont: státusz-nézetben az állapotszóval egyező anyagnév („46-os fog implantátum”) nem anyag-említés
  // v2.16 (B-082): kezelési nézetben is fogállapot a puszta „<fogszám>-as fog korona / implantátum” kijelentés (ige, vessző, más szó nélkül) –
  // kezelés közben pár fog állapotának diktálása nem tétel; a „Tizenhat korona.” (a „fog” szó nélkül) kezelés marad
  const bare = BARE_STATUS.test(norm(sent).trim())
  mat = [...matPos].some(i => !((statusCtx || bare) && stPos.has(i)))
  const pure = [...stPos].filter(i => !tyPos.has(i))
  // v2.15 1. pont (B-076): státusz-nézetben / „státuszfelvétel” után a fogszám melletti állapotszó („46-os fog korona”) fogállapot –
  // kezelés csak művelet-igével („korona készült”); a „fog” szó megléte nem számít
  const op = statusCtx && toks.some(t => OP_VERB.test(t))
  // v2.19b 8. pont 2.: státusz-nézetben a befejezett alak („kihúzva”) és a „tömés” szó nélküli felszín csak állapot / lelet – kezelésben elvégzett tétel (⚠)
  const treatTok = [...tyPos].filter(i => !STATUS_FORM.test(toks[i]!) && !(statusCtx && (PERFECT_TOK.test(toks[i]!) || toks[i] === 'tomesq')) && !(STATUS_NOUN.test(toks[i]!) && (pure.length > 0 || rest || bare || (statusCtx && ms.length > 0 && !op))))
  const treat = treatTok.length > 0 || mat
  const status = !treat && (stPos.size > 0 || (statusCtx && tyPos.size > 0)) && (ms.length > 0 || rest)
  return { treat, status, teeth: ms.length }
}

/** egy mondat fajtája; perio: a parodontális mód aktív-e (ott minden mérés-jellegű mondat a diagramra megy) */
export function classifySentence(sent: string, c: RouteCtx, perio = false, o: { status?: boolean } = {}): SentKind {
  // v2.16 (B-081): a kötőjeles alak („Paro-státusz.”) is jelzés
  const n = norm(sent).replace(/-/g, ' ')
  if (PERIO_OUT_RE.test(n)) return 'perioOut'
  if (PERIO_IN_RE.test(n)) return 'perioIn'
  // v2.15 1. pont: a státusz / kezelés szóbeli jelzése (önálló mondat)
  const ck = cmdKey(sent)
  if (!perio && STATUS_IN_RE.test(ck)) return 'statusIn'
  if (TREAT_IN_RE.test(ck) || STATUS_OUT_RE.test(ck)) return 'treatIn'
  const sh = perioShape(sent)
  const info = sentInfo(sent, c, !perio && !!o.status)
  const perioWords = sh.side || sh.tasak || sh.bleed || sh.mob || sh.back || sh.redo || sh.missing
  if (perio) {
    if (info.treat) return 'treat'
    return sh.teeth.length || sh.values || perioWords ? 'perio' : 'other'
  }
  if (sh.tasak && sh.values >= 3) return 'perio'
  const three = sh.values === 3 || sh.values === 6
  if (!info.treat && sh.teeth.length === 1 && three && sh.side) return 'perio'
  if (!info.treat && !info.status && sh.teeth.length === 1 && three && !sh.words.length) return 'perioAmb'
  if (info.status) return 'status'
  if (info.treat) return 'treat'
  return 'other'
}

export interface RouteSeg { text: string; kind: SentKind; to: 'treat' | 'perio' | 'ask' | 'none' }
export interface RouteResult {
  segs: RouteSeg[]
  /** a kezelési diktálásba kerülő szöveg (kezelés, státusz, egyéb) */
  treat: string
  /** a parodontális felvételbe kerülő szöveg */
  perio: string
  /** kétértelmű (lehet parodontális mérés) mondatok – egy koppintásos megerősítés */
  ask: string[]
  /** a felvétel végén a parodontális mód aktív-e */
  endPerio: boolean
  entered: boolean
  exited: boolean
}
/**
 * Egy diktálás szétosztása: a kezdő mód (perio) szerint mondatonként a kezelési diktálásba, a parodontális felvételbe, vagy kérdésként.
 * Kikapcsolt parodontális funkciónál (perioOn: false) minden a kezelési diktálásba kerül, módváltás nincs.
 */
export function routeDictation(text: string, c: RouteCtx, o: { perio?: boolean; perioOn?: boolean; /** v2.15 1. pont: a nézet a diktálás elején státusz */ status?: boolean } = {}): RouteResult {
  const on = o.perioOn !== false
  let mode: 'treat' | 'perio' = on && o.perio ? 'perio' : 'treat'
  let st = !!o.status && mode === 'treat'
  const segs: RouteSeg[] = []
  let entered = false, exited = false
  const push = (t: string, kind: SentKind, to: RouteSeg['to']) => { if (t.trim()) segs.push({ text: t.trim(), kind, to }) }
  for (const sent of splitSentences(text).flatMap(splitAtCommands)) {
    const k = classifySentence(sent, c, mode === 'perio', { status: st })
    st = nextStatusCtx(k, st)
    if (!on) { push(sent, k, 'treat'); continue }
    if (k === 'perioOut') { if (mode === 'perio') { mode = 'treat'; exited = true } push(sent, k, 'none'); continue }
    if (k === 'perioIn') {
      if (mode === 'treat') { mode = 'perio'; entered = true }
      const rest = afterCmd(sent, PERIO_IN_RE)
      push(rest ? sent.normalize('NFC').slice(0, sent.normalize('NFC').lastIndexOf(rest)) : sent, k, 'none')
      if (rest) push(rest, 'perio', 'perio')
      continue
    }
    if (mode === 'perio') {
      if (k === 'treat') { mode = 'treat'; exited = true; push(sent, k, 'treat') }
      else push(sent, k, k === 'other' ? 'treat' : 'perio')
      continue
    }
    if (k === 'perio') { mode = 'perio'; entered = true; push(sent, k, 'perio'); continue }
    if (k === 'perioAmb') { push(sent, k, 'ask'); continue }
    push(sent, k, 'treat')
  }
  const join = (to: RouteSeg['to']) => segs.filter(s => s.to === to).map(s => (/[.!?]$/.test(s.text) ? s.text : s.text + '.')).join(' ')
  return { segs, treat: join('treat'), perio: join('perio'), ask: segs.filter(s => s.to === 'ask').map(s => s.text), endPerio: mode === 'perio', entered, exited }
}

/** a kezelési szövegből a státusz-mondatok külön: a státusz-mondat nem jelöl ki kezelést és nem von le anyagot (a meglévő státusz-mód szabálya).
 * v2.15 1. pont (B-076): mondatonként, a nézet szerint (o.status: a kiinduló nézet státusz); a szóbeli jelzés („Státuszfelvétel.”, „Most a kezelés.”)
 * nem kerül a kezelési szövegbe (cmds: a jelzések fajtája) */
export function splitStatus(text: string, c: RouteCtx, o: { status?: boolean } = {}): { treat: string; status: string[]; cmds: SentKind[]; endStatus: boolean } {
  const status: string[] = [], treat: string[] = [], cmds: SentKind[] = []
  let st = !!o.status
  splitSentences(text).forEach(s => {
    const k = classifySentence(s, c, false, { status: st })
    st = nextStatusCtx(k, st)
    if (k === 'statusIn' || k === 'treatIn') cmds.push(k)
    else (k === 'status' ? status : treat).push(s)
  })
  return { treat: treat.join(' '), status, cmds, endStatus: st }
}
/** a státusz-mondatok fogállapotai: a kimondott fogak (tartomány is), és a „többi” állapota (vázlatként, a hívó dönti el, mely fogakra) */
export function statusOfSentences(sents: string[], dict: StatusDef[], dentition: Dentition = 'permanent'): { teeth: Record<string, string[]>; rest: string[] | null } {
  const teeth: Record<string, string[]> = {}
  let rest: string[] | null = null
  const add = (n: number | string, l: string[]) => { teeth[n] = [...new Set([...(teeth[n] || []), ...l])] }
  sents.forEach(s => {
    // a mondatrész foga a következő, fog nélküli mondatrész állapotára is vonatkozik („fog huszonegy, törött”)
    let cur: number[] = [], listed = false
    s.split(/[,:]+/).forEach(seg => {
      const toks = tokenize(norm(seg)).filter(t => t !== '|')
      const ms = findTeeth(toks, { wisdomAll: true })
      const states = dict.filter(d => toks.some((_, i) => d.kw.some(kw => kwMatchAt(toks, i, kw) > 0))).map(d => d.id)
      if (toks.some(isRest) && !ms.length) {
        if (states.length) rest = [...new Set([...(rest || []), ...states])]
        cur = []; listed = false
        return
      }
      const ex = analyzeStatus(seg, dict, dentition, { explicitOnly: true }).teeth
      // v2.19b 5. pont: „A tizennyolc, huszonnyolc, harmincnyolc, negyvennyolc hiányzik.” – a felsorolt (csak fogszámos) mondatrészek fogai is
      if (Object.keys(ex).length) { const st = [...new Set(Object.values(ex).flat())]; if (listed) cur.forEach(n => add(n, st)); Object.entries(ex).forEach(([n, l]) => add(n, l)); cur = Object.keys(ex).map(Number); listed = false; return }
      if (ms.length) { cur = listed ? [...cur, ...ms.map(m => m.n)] : ms.map(m => m.n); listed = !states.length; return }
      if (states.length) cur.forEach(n => add(n, states))
      listed = false
    })
  })
  return { teeth, rest }
}
/** a „többi” fogai: a fogazat minden foga, kivéve a kimondottakat és a ma kezelteket; ⚠, ha a korábbi státusz ellentmond (pl. korábban korona) */
export function restTeeth(all: number[], exclude: Iterable<number>, rest: string[], prev: Record<string, string[]>): { tooth: number; from: string[]; to: string[]; warn: boolean }[] {
  const ex = new Set(exclude)
  return all.filter(n => !ex.has(n)).map(n => {
    const from = prev[n] || []
    return { tooth: n, from, to: [...rest], warn: from.length > 0 && from.some(s => !rest.includes(s)) }
  })
}
/** 5. alpont: a rögzítés fajtájának kis jelvénye (magyarázó szöveg nélkül) */
export function recBadge(kind: SentKind | null, perio: { tooth: number; side: 0 | 1 } | null): string {
  if (perio) return `Paro ▸ ${perio.tooth} ${perio.side ? 'lingvális' : 'bukkális'}`
  if (kind === 'status' || kind === 'statusIn') return '🦷 Státusz'
  if (kind === 'perio' || kind === 'perioIn') return 'Paro'
  if (kind === 'perioAmb') return 'Paro?'
  // v2.15 2. pont (B-077): a kezelési mondat után a jelvény „Kezelés” (felvétel közben is, nem a korábbi nézet marad)
  if (kind === 'treat' || kind === 'treatIn') return 'Kezelés'
  return ''
}

/* =====================================================================
 * 7. pont: tétel törlése – a törölt tétel csomagjából a diktált / kézzel átírt mennyiségű anyagsorok ⚠ jelet kapnak
 * ===================================================================== */
export function rmWarnIds(types: { id: string; mats: { item: string }[] }[], typeId: string, rows: { id: string; dq?: number; manual?: boolean }[], overrides: Record<string, number>): string[] {
  const mats = matsOfType(types, typeId)
  return rows.filter(r => mats.includes(r.id) && (r.dq !== undefined || overrides[r.id] !== undefined)).map(r => r.id)
}
