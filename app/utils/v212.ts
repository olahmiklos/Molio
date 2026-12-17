// Demó v2.12a – gyűjtő v2.12 1. pont: a kezelés lezárása egy mozdulattal – záró összesítő a Mentéskor.
// Tiszta, tesztelhető függvények: a záró összesítő sorainak összeállítása (karton, készletlevonás, következő időpont,
// recall, páciens-tájékoztató), soronként egy ikon + egy rövid adat; ami nem releváns, az a sor nem jelenik meg.
// Számla nem része (a demó nem készít számlát); a tájékoztató kiküldése a demóban csak szemléltetés (valós SMS / e-mail nincs).
import { addDays, addMonths, MON_S, fromYmd } from './dates'
import { surfaceStr } from './teeth'
import { shortType } from './v211c'
import type { Surface } from './types'

export type ClosingKind = 'chart' | 'visit' | 'status' | 'perio' | 'stock' | 'next' | 'recall' | 'info' | /** v2.25 5. pont 1a. */ 'clarify'
export interface ClosingRow {
  /** egyedi azonosító: „chart”, „stock”, „next:<javaslatkulcs>”, „recall:<típus>”, „info” */
  id: string
  kind: ClosingKind
  icon: string
  /** egy rövid adat (pl. „36 MO tömés”, „kompozit 2 kapszula”, „dec. 23. 10:00”) */
  text: string
  /** alapból bepipálva */
  checked: boolean
  /** a pipa nem vehető ki (a kartonbejegyzés a lezárás maga) */
  locked?: boolean
  /** a jelzett, el nem fogadott mennyiség (v2.11 5. pont) – külön jelölve, nem vonódik le */
  held?: string
  /** v2.12c 11. pont: ellentmondó korábbi státusz – ⚠ (a sor jóváhagyható, de ellenőrizendő) */
  warn?: number
  /** v2.14 8. pont: a vizit fajtája eltér a tervezettől – jelzés */
  note?: string
  /** B-056: a páciensnek már van megfelelő jövőbeli időpontja – azt tartjuk meg, új foglalás nem történik (nem pipálható) */
  kept?: boolean
}
export interface ClosingInput {
  /** az elvégzett tételek */
  done: { tooth: number | null; surfaces?: Surface[]; typeName: string; typeId?: string }[]
  /** van-e kezelési összefoglaló (a kartonra kerül) */
  summary?: boolean
  /** a levonandó anyagok */
  mats: { name: string; label?: string; qty: number; unit: string }[]
  /** a jelzett (el nem fogadott) mennyiség – nem vonódik le */
  held?: { name: string; label?: string; qty: number; unit: string }[]
  /** a diktált következő teendő(k) időpont-javaslata – csak ha a diktálásban elhangzott az időtáv */
  next: { key: string; date: string; time: string; typeName: string; due: string | null; kept?: { date: string; time: string } | null }[]
  /** a ma elvégzett, kontrollos kezeléstípusok (recallMonths) */
  recall: { typeId: string; typeName: string; months: number }[]
  /** a kezelés napja (a recall esedékességéhez) */
  date: string
  /** a tájékoztató kiküldésének csatornái (üres: nincs elérhetőség – a sor nem jelenik meg) */
  infoChannels: string[]
  /** v2.12c 11. pont 4.: a diktálásból felismert fogállapot-változások (fogszám, ebből ellentmondó) – egy sor, a lezárással a kartonra */
  status?: { teeth: number; warn: number }
  /** v2.12c 11. pont 4.: a parodontális felvétel (mért fogak száma) – egy sor, a lezárással a kartonra */
  perio?: { teeth: number }
  /** v2.25 5. pont 1a.: a megválaszolatlan kérdések tételei (díj és készletlevonás nélkül mentődnek) */
  clarify?: number
  /** a tájékoztató a mentéskor már az orvosi jóváhagyási sorba kerülne / már elküldött – ilyenkor is megjelenik */
  editing?: boolean
  /** v2.14 8. pont: a vizit fajtája egy sorban („Ez a vizit: Státuszfelvétel + Kezelés”), eltérésnél jelzéssel */
  visit?: { text: string; warn?: string }
}

/** „dec. 23.” (a felületen rövid dátum) */
export const shortDate = (s: string) => { const d = fromYmd(s); return `${MON_S[d.getMonth()]} ${d.getDate()}.` }
/** az anyag rövid neve: az első szó kisbetűvel („Kompozit tömőanyag, univerzális (A2)” → „kompozit”) */
export const shortMat = (name: string) => (String(name || '').trim().split(/[\s,(]+/)[0] || '').toLowerCase()
/** a kezeléstípus rövid neve a záró összesítőben (a tömés: „tömés”) */
export const closingType = (name: string, typeId?: string) => (typeId === 'tomes' ? 'tömés' : shortType(name))
/** a recall-idő rövid alakja: „6 hó” / „1 év” */
export const monthsText = (m: number) => (m % 12 === 0 ? `${m / 12} év` : `${m} hó`)

/** a kartonbejegyzés rövid adata: „36 MO tömés, 37 O tömés” (fog nélküli tételnél csak a típus) */
export function chartText(done: ClosingInput['done']): string {
  const parts = done.map(d => `${d.tooth ? surfaceStr(d.tooth, d.surfaces) + ' ' : ''}${closingType(d.typeName, d.typeId)}`)
  return [...new Set(parts)].join(', ')
}
const matText = (m: { name: string; label?: string; qty: number; unit: string }) => `${m.label ?? shortMat(m.name)} ${m.qty} ${m.unit}`

/**
 * A záró összesítő sorai – soronként egy ikon + egy rövid adat, magyarázó szöveg nélkül.
 * Ami nem releváns, az a sor nem jelenik meg: nincs levonandó anyag → nincs készletsor; nincs diktált időtáv → nincs időpont-sor;
 * nincs kontrollos kezeléstípus → nincs recall-sor; nincs elérhetőség (vagy utólagos szerkesztés) → nincs tájékoztató-sor.
 */
export function closingRows(i: ClosingInput): ClosingRow[] {
  const out: ClosingRow[] = []
  const ct = chartText(i.done)
  out.push({ id: 'chart', kind: 'chart', icon: '🦷', text: ct || (i.summary ? 'kezelési bejegyzés' : 'bejegyzés'), checked: true, locked: true })
  if (i.clarify) out.push({ id: 'clarify', kind: 'clarify', icon: '❔', text: `${i.clarify} tisztázandó tétel · díj és készlet nélkül`, checked: true, locked: true })
  // v2.14 8. pont: a vizit fajtája (a karton bejegyzésének fajtája) – a sor a lezárással rögzül, a záró összesítőben javítható
  if (i.visit) out.push({ id: 'visit', kind: 'visit', icon: '🩺', text: i.visit.text, checked: true, locked: true, ...(i.visit.warn ? { note: i.visit.warn } : {}) })
  // v2.12c 11. pont 4.: a felismert státusz és parodontális adat egy-egy sorként – külön „Státusz jóváhagyása” lépés nélkül
  if (i.status && i.status.teeth > 0) out.push({ id: 'status', kind: 'status', icon: '🦷', text: `Státusz: ${i.status.teeth} fog`, checked: true, ...(i.status.warn ? { warn: i.status.warn } : {}) })
  if (i.perio && i.perio.teeth > 0) out.push({ id: 'perio', kind: 'perio', icon: '📏', text: `Paro: ${i.perio.teeth} fog`, checked: true })
  const held = (i.held || []).filter(m => m.qty > 0)
  const mats = i.mats.filter(m => m.qty > 0)
  if (mats.length || held.length) {
    out.push({ id: 'stock', kind: 'stock', icon: '📦', text: mats.length ? mats.map(matText).join(', ') : '–', checked: mats.length > 0, ...(held.length ? { held: held.map(matText).join(', ') } : {}) })
  }
  // B-056: a meglévő (azonos típusú / a diktált időtávhoz közeli) jövőbeli időpont – „már foglalt”, új foglalás nincs
  i.next.filter(n => n.kept || (n.due && n.date && n.time)).forEach(n => out.push(n.kept
    ? { id: 'next:' + n.key, kind: 'next', icon: '📅', text: `${shortDate(n.kept.date)} ${n.kept.time} · már foglalt`, checked: false, kept: true }
    : { id: 'next:' + n.key, kind: 'next', icon: '📅', text: `${shortDate(n.date)} ${n.time} · ${closingType(n.typeName)}`, checked: true }))
  const seen = new Set<string>()
  i.recall.filter(r => r.months > 0).forEach(r => {
    if (seen.has(r.typeId)) return; seen.add(r.typeId)
    out.push({ id: 'recall:' + r.typeId, kind: 'recall', icon: '🔔', text: `${closingType(r.typeName, r.typeId)} · ${monthsText(r.months)} (${shortDate(addMonths(i.date, r.months))})`, checked: true })
  })
  if (!i.editing && i.infoChannels.length) out.push({ id: 'info', kind: 'info', icon: '✉', text: `tájékoztató · ${i.infoChannels.join(', ')}`, checked: true })
  return out
}

/** a lezárás választásai a pipákból: mit kell lefuttatni */
export interface ClosingPick { stock: boolean; book: Record<string, boolean>; recall: Record<string, boolean>; info: boolean; /** v2.12c 11. pont: csak ha a sor megjelent */ status?: boolean; perio?: boolean }
export function closingPick(rows: ClosingRow[], checked: Record<string, boolean>): ClosingPick {
  const on = (r: ClosingRow) => (r.locked ? true : r.kept ? false : checked[r.id] ?? r.checked)
  const p: ClosingPick = { stock: true, book: {}, recall: {}, info: false }
  rows.forEach(r => {
    if (r.kind === 'stock') p.stock = on(r)
    else if (r.kind === 'next') p.book[r.id.slice(5)] = on(r)
    else if (r.kind === 'recall') p.recall[r.id.slice(7)] = on(r)
    else if (r.kind === 'info') p.info = on(r)
    else if (r.kind === 'status') p.status = on(r)
    else if (r.kind === 'perio') p.perio = on(r)
  })
  return p
}
/**
 * B-056: a páciens meglévő jövőbeli időpontja, amely a diktált következő teendőt már lefedi:
 * azonos kezeléstípus legfeljebb a határnap + 7 napig, vagy bármely időpont a határnap ±7 napján belül. A legkorábbi számít.
 */
export const KEEP_DAYS = 7
export function keptAppt<A extends { date: string; start: string; typeIds: string[] }>(appts: A[], typeId: string, due: string | null): A | null {
  if (!due) return null
  const lo = addDays(due, -KEEP_DAYS), hi = addDays(due, KEEP_DAYS)
  return appts.filter(a => a.date <= hi && (a.typeIds.includes(typeId) || a.date >= lo)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0] || null
}
/**
 * A tájékoztató (laikus kezelési összefoglaló) csatornái. v2.13 10. pont C: csak e-mailben megy, és csak ha a páciens e-mail-értesítést kér és van e-mail-címe
 * (SMS-ben nem – az SMS kizárólag időpont-emlékeztető). Üres: a záró összesítőben nincs tájékoztató-sor.
 */
export function infoChannels(p?: { phone?: string; email?: string; remind?: { sms?: boolean; email?: boolean } } | null): string[] {
  if (!p) return []
  return p.remind?.email && p.email?.trim() ? ['e-mail'] : []
}
