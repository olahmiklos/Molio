// Demó v2.25 – gyűjtő v2.25 5. pont 1., 1a. alpont: a diktálás utáni kérdések egy helyen, és a „Tisztázandó” tétel.
// A megválaszolatlan kérdés nem akadályozza a mentést: a tétel díj és készletlevonás nélkül, az elhangzott szöveggel a kartonon marad. A pótlást bárki
// (az asszisztens is) elvégezheti; a díjba és a készletbe csak az orvos külön jóváhagyása után, pontosan egyszer kerül. (Végleges változat: jogosultsághoz kötve.)
import { today, uid } from './dates'
import { itemFee, pkgForItems } from './logic'
import { consumeStock } from './stock'
import { toothLabel } from './teeth'
import { resolveForTooth } from './v219'
import { refreshRecordReport, summaryAfterClarify } from './v226'
import type { DB, Surface, TreatmentRecord } from './types'

export type AskGroup = 'fog' | 'kezeles' | 'anyag'
/** egy kérdés egy sor: kész válaszgombok; a valószínű válasz előre kijelölve (bizonytalan fogszámnál soha) */
export interface AskQ {
  key: string
  group: AskGroup
  title: string
  /** az elhangzott szövegrész */
  heard: string
  choices: { id: string; label: string }[]
  suggested?: string
  /** szabad választás is: bármely fog / meglévő anyag; új anyagnál a név javítható */
  pick?: 'tooth' | 'item'
  /** v2.30 1. pont (B-169): a „Fog…” legördülő kínálata (a díjlista érvényességi adata szerint); nincs: a páciens fogazata */
  teeth?: number[]
  /** v2.30 1. pont 2.: életszerűségi jelzés a kérdésnél (csak jelzés, a választás megmarad) */
  warn?: string
  /** v2.26b 5. pont 4.: AI-javaslat (AI-jelölés; csak koppintásra kerül be) */
  ai?: boolean
  name?: string
  /** ha megválaszolatlan marad: ezekből lesz a „Tisztázandó” tétel (nincs: a válasz nem érinti a díjat és a készletet) */
  hold?: { typeIds?: string[]; pairs?: string[]; tooth?: number | null; item?: string; qty?: number; name?: string; next?: boolean; surfaces?: Surface[] }
}
export const ASK_MAX = 3
const RANK: Record<AskGroup, number> = { fog: 0, kezeles: 1, anyag: 2 }
/** fontossági sorrend (fog, kezelés, anyag); diktálásonként legfeljebb 3 kérdés, a többi „később tisztázandó” */
export function rankAsks(all: AskQ[], answered: number, later: Record<string, boolean> = {}): { ask: AskQ[]; rest: AskQ[] } {
  const l = all.map((q, i) => ({ q, i })).sort((a, b) => RANK[a.q.group] - RANK[b.q.group] || a.i - b.i).map(x => x.q)
  const room = Math.max(0, ASK_MAX - answered), ask = l.filter(q => !later[q.key]).slice(0, room)
  return { ask, rest: l.filter(q => !ask.includes(q)) }
}

/* ---------- a kartonon maradó „Tisztázandó” tétel ---------- */
export interface ClarifyItem {
  id: string
  kind: AskGroup
  title: string
  /** az eredeti elhangzott szöveg */
  heard: string
  typeIds: string[]
  tooth: number | null
  surfaces?: Surface[]
  item?: string
  qty?: number
  name?: string
  /** a következő alkalomra mondott tétel: díja, készlete nincs – a javasolt kezelés fogát adja meg */
  next?: boolean
  /** a felajánlott fogak */
  teeth?: number[]
  at: string
  /** pótolva (az asszisztens is megteheti) – díj és készlet még nincs */
  filled?: { by: string; at: string }
  /** „Orvos jóváhagyta” – ekkor kerül a díjba és a készletbe, egyszer */
  approved?: { by: string; at: string; fee: number }
  /** „Nem kell” */
  dropped?: { by: string; at: string }
}
export const clarifyOpen = (c: ClarifyItem) => !c.approved && !c.dropped
export const openClarify = (r: Pick<TreatmentRecord, 'clarify'>) => (r.clarify || []).filter(clarifyOpen)
/** kérdés → megmaradó tétel (null: nincs mit tisztázni) */
export function toClarify(q: AskQ): ClarifyItem | null {
  const h = q.hold; if (!h) return null
  return { id: uid(), kind: q.group, title: q.title, heard: q.heard, typeIds: h.typeIds || [], tooth: h.tooth ?? null, at: new Date().toISOString(),
    ...(h.surfaces?.length ? { surfaces: [...h.surfaces] } : {}), ...(h.item ? { item: h.item } : {}), ...(h.qty !== undefined ? { qty: h.qty } : {}), ...(h.name ? { name: h.name } : {}), ...(h.next ? { next: true } : {}),
    ...(q.pick === 'tooth' ? { teeth: q.choices.map(c => Number(c.id)).filter(n => n > 10 && n < 90) } : {}) }
}
const find = (db: DB, rid: string, cid: string) => { const r = db.records.find(x => x.id === rid); return { r, c: r?.clarify?.find(x => x.id === cid) } }
const log = (r: TreatmentRecord, by: string, note: string) => { r.editLog = [...(r.editLog || []), { at: new Date().toISOString(), by, note }] }
/** mi hiányzik még a jóváhagyáshoz */
export function missingOf(db: Pick<DB, 'types'>, c: ClarifyItem): 'fog' | 'kezelés' | 'anyag' | null {
  if (c.kind === 'anyag') return c.item && (c.qty || 0) > 0 ? null : 'anyag'
  if (!c.typeIds.length) return 'kezelés'
  return c.tooth === null && c.typeIds.some(id => db.types.find(t => t.id === id)?.toothBound) ? 'fog' : null
}
/** pótlás: fog, kezelés, anyag – díj és készletlevonás ekkor sincs */
export function fillClarify(db: DB, rid: string, cid: string, p: { tooth?: number | null; typeIds?: string[]; item?: string; qty?: number }, by: string): boolean {
  const { r, c } = find(db, rid, cid); if (!r || !c || !clarifyOpen(c)) return false
  if (p.tooth !== undefined) c.tooth = p.tooth
  if (p.typeIds) c.typeIds = [...p.typeIds]
  if (p.item !== undefined) c.item = p.item
  if (p.qty !== undefined) c.qty = p.qty
  if (missingOf(db, c)) { delete c.filled; return false }
  c.filled = { by, at: new Date().toISOString() }
  return true
}
/** amit a jóváhagyás a díjba és a készletbe tesz (előnézet is): a tétel csomagja a kartonon már szereplő, vizitenként egyszer járó anyagok nélkül */
export function clarifyEffect(db: DB, r: TreatmentRecord, c: ClarifyItem): { fee: number; mats: { item: string; qty: number }[] } {
  if (c.next || missingOf(db, c)) return { fee: 0, mats: [] }
  if (c.kind === 'anyag') return { fee: 0, mats: [{ item: c.item!, qty: c.qty! }] }
  const its = c.typeIds.map(id => { const bound = !!db.types.find(t => t.id === id)?.toothBound, tooth = bound ? c.tooth : null; return { tooth, typeId: resolveForTooth(db.types, id, tooth), surfaces: c.surfaces || [] } })
  const visit = new Set(its.flatMap(i => (db.types.find(t => t.id === i.typeId)?.mats || []).filter(m => m.per === 'visit').map(m => m.item)))
  const pkg = pkgForItems(db, its)
  return { fee: its.reduce((s, i) => s + itemFee(db, i.typeId, i.surfaces, i.tooth), 0), mats: Object.entries(pkg).filter(([id, q]) => q > 0 && !(visit.has(id) && r.materials.some(m => m.item === id))).map(([item, qty]) => ({ item, qty })) }
}
/** az orvos jóváhagyása: a tétel a kezelés tételei közé, a díj és a készletlevonás pontosan egyszer; visszaadja a felajánlott fogállapotot */
export function approveClarify(db: DB, rid: string, cid: string, by: string): { fee: number; statusOffer: Record<string, string[]> } | null {
  const { r, c } = find(db, rid, cid); if (!r || !c || !clarifyOpen(c) || !c.filled || missingOf(db, c)) return null
  const eff = clarifyEffect(db, r, c), statusOffer: Record<string, string[]> = {}
  const n0 = r.items?.length || 0
  c.approved = { by, at: new Date().toISOString(), fee: eff.fee }
  if (c.next) db.suggestions.filter(s => s.recordId === rid && s.tooth === null && c.typeIds.includes(s.typeId) && !['done', 'declined', 'dropped'].includes(s.status)).forEach(s => { s.tooth = c.tooth })
  else if (c.kind !== 'anyag') {
    r.items = r.items || []
    c.typeIds.forEach(id => {
      const t0 = db.types.find(t => t.id === id), tooth = t0?.toothBound ? c.tooth : null, typeId = resolveForTooth(db.types, id, tooth), t = db.types.find(x => x.id === typeId)
      r.items!.push({ id: uid(), tooth, typeId, surfaces: [...(c.surfaces || [])], origin: 'added', state: 'done', fee: itemFee(db, typeId, c.surfaces || [], tooth), note: `tisztázva: „${c.heard}”` })
      if (!r.typeIds.includes(typeId)) r.typeIds = [...r.typeIds, typeId]
      if (tooth && !r.teeth.includes(tooth)) r.teeth = [...r.teeth, tooth].sort((a, b) => a - b)
      if (tooth && c.surfaces?.length) r.surfaces = { ...r.surfaces, [tooth]: [...new Set([...(r.surfaces[tooth] || []), ...c.surfaces])] }
      if (tooth && t?.statusAfter) statusOffer[tooth] = [...new Set([...(statusOffer[tooth] || []), t.statusAfter])]
    })
    r.fee = (r.fee || 0) + eff.fee
  }
  eff.mats.forEach(m => {
    const it = db.items.find(i => i.id === m.item); if (!it) return
    const cost = m.qty * (it.price || 0), ex = r.materials.find(x => x.item === m.item)
    // a hiányos adatú új anyagnál – mint a mentéskor – nincs készletlevonás
    const lots = it.incomplete ? [] : consumeStock(db, it, m.qty, r.date)
    if (!it.incomplete) db.movements.push({ id: uid(), item: m.item, date: today(), qty: -m.qty, kind: 'use', recordId: r.id, patientId: r.patientId, note: `Tisztázott tétel: ${c.title}`, lots: lots.length ? lots : undefined })
    if (ex) { ex.qty += m.qty; ex.cost = (ex.cost || 0) + cost; if (lots.length) ex.lots = [...(ex.lots || []), ...lots] } else r.materials.push({ item: m.item, qty: m.qty, cost, ...(lots.length ? { lots } : {}), ...(it.incomplete ? { noStock: true } : {}) })
  })
  log(r, by, `Orvos jóváhagyta (tisztázott tétel): ${c.title}${c.tooth ? ' → ' + toothLabel(c.tooth) : ''}`)
  // B-150: az összefoglaló tényrésze magától frissül (az új tétellel és a kezelés összes anyagával); a régi AI-összefoglaló elavult – nem látszik, újragenerálódik
  if (!c.next) summaryAfterClarify(db, r, (r.items || []).slice(n0))
  // B-153: a rögzített Jelentés az új tétellel
  if (!c.next && c.kind !== 'anyag') refreshRecordReport(db, r)
  return { fee: eff.fee, statusOffer }
}
/** „Nem kell”: a tétel lezárul, díj és készlet nélkül */
export function dropClarify(db: DB, rid: string, cid: string, by: string): boolean {
  const { r, c } = find(db, rid, cid); if (!r || !c || !clarifyOpen(c)) return false
  c.dropped = { by, at: new Date().toISOString() }; log(r, by, `Tisztázandó tétel elvetve: ${c.title}`); return true
}
/** a Teendők sorai */
export const clarifyTasks = (db: DB) => db.records.flatMap(r => openClarify(r).map(c => ({ r, c })))
