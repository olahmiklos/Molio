// Raktári könyvelés (spec v2.0, 2.3.3–2.3.5): gördülő súlyozott átlagár, gyártási tételek (LOT) lejárat szerinti
// kiadása, lejáró tételek, rendelési javaslat, LOT-keresés (visszahívás). Tiszta függvények, a store-ok és a seed is ezt használja.
import { addDays, dayDiff, today, uid } from './dates'
import type { DB, Item, Lot, LotUse, Movement } from './types'
import { expiredQty, forecastItem, futureAppts, isExpired, orderInfo, pkgFor, reserveQty, surfacesFor, usableStock, weeklyUse } from './logic'

const r2 = (n: number) => Math.round(n * 100) / 100

/**
 * gördülő súlyozott átlagár: (meglévő készlet × régi átlagár + új mennyiség × új ár) ÷ teljes mennyiség.
 * Negatív (eltérésben lévő) készletnél a meglévő mennyiség 0-nak számít.
 */
export function weightedAvg(stock: number, avg: number, qty: number, unitPrice: number) {
  const s = Math.max(0, stock)
  if (s + qty <= 0) return r2(unitPrice)
  return r2((s * (avg || 0) + qty * unitPrice) / (s + qty))
}

export interface ReceiveInput { qty: number; unitPrice: number; date?: string; lot?: string; expiry?: string; note?: string }

/** bevételezés: készlet, átlagár, LOT és mozgásnapló */
export function receiveStock(db: DB, it: Item, inp: ReceiveInput): Movement {
  const date = inp.date || today()
  const price = Math.max(0, Number(inp.unitPrice) || 0)
  it.price = weightedAvg(it.stock, it.price, inp.qty, price)
  it.lastPrice = price
  it.stock += inp.qty
  const lot = (inp.lot || '').trim()
  if (lot) {
    const ex = db.lots.find(l => l.item === it.id && l.lot === lot && l.expiry === (inp.expiry || ''))
    if (ex) ex.qty += inp.qty
    else db.lots.push({ id: uid(), item: it.id, lot, expiry: inp.expiry || '', qty: inp.qty, received: date, unitPrice: price })
  }
  const m: Movement = { id: uid(), item: it.id, date, qty: inp.qty, kind: 'in', note: inp.note || 'Bevételezés', unitPrice: price, avgAfter: it.price, lot: lot || undefined, expiry: inp.expiry || undefined }
  db.movements.push(m)
  return m
}

/** a tétel tételei kiadási sorrendben: ami előbb jár le, az fogy előbb (FEFO) */
export const lotsOf = (db: Pick<DB, 'lots'>, itemId: string) =>
  db.lots.filter(l => l.item === itemId && l.qty > 0).sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999') || a.received.localeCompare(b.received))

const takeLots = (lots: Lot[], qty: number, expired = false): LotUse[] => {
  const out: LotUse[] = []
  let left = qty
  for (const l of lots) {
    if (left <= 0) break
    const q = Math.min(l.qty, left)
    out.push({ lot: l.lot, expiry: l.expiry, qty: q, ...(expired ? { expired: true } : {}) }); left -= q
  }
  return out
}
const sumQty = (l: { qty: number }[]) => l.reduce((s, x) => s + x.qty, 0)
/**
 * v2.24 3. pont: miből fogyna a mennyiség – a legkorábban lejáró érvényes tételekből (a lejárat napján még érvényes), utána a LOT nélküli
 * (nem lejárt) maradékból; `missing`: ami ezekből nem telik ki, `expired`: a lejárt tételek, amelyekből csak megerősítéssel fogyhat.
 */
export interface LotPlan { lots: LotUse[]; missing: number; expired: LotUse[] }
export function planLots(db: Pick<DB, 'lots' | 'items'>, itemId: string, qty: number, day = today()): LotPlan {
  const all = lotsOf(db, itemId), it = db.items.find(i => i.id === itemId)
  const lots = takeLots(all.filter(l => !isExpired(l, day)), qty)
  const missing = Math.max(0, r2(qty - sumQty(lots) - (it ? untrackedQty(db, it) : 0)))
  return { lots, missing, expired: missing > 0 ? takeLots(all.filter(l => isExpired(l, day)), missing, true) : [] }
}
/** melyik tételekből fogyna a mennyiség (előnézet, nem módosít); lejártból csak `useExpired` mellett */
export function previewLots(db: Pick<DB, 'lots' | 'items'>, itemId: string, qty: number, day = today(), useExpired = false): LotUse[] {
  const p = planLots(db, itemId, qty, day)
  return useExpired ? [...p.lots, ...p.expired] : p.lots
}

/** kiadás (felhasználás): a készlet csökken, az érvényes LOT-ok lejárat szerint fogynak; lejártból csak megerősítéssel (v2.24 3. pont) */
export function consumeStock(db: DB, it: Item, qty: number, day = today(), useExpired = false): LotUse[] {
  const used = previewLots(db, it.id, qty, day, useExpired)
  used.forEach(u => { const l = db.lots.find(x => x.item === it.id && x.lot === u.lot && x.expiry === u.expiry && x.qty >= u.qty); if (l) l.qty -= u.qty })
  db.lots = db.lots.filter(l => l.qty > 0)
  it.stock -= qty
  return used
}
/** v2.24 4. pont 6.: a lejárt tétel selejtezése – a mennyiség lekerül a készletről, a mozgásnaplóban nyoma marad */
export function scrapLot(db: DB, lotId: string, by = ''): Movement | null {
  const l = db.lots.find(x => x.id === lotId), it = l && db.items.find(i => i.id === l.item)
  if (!l || !it || !isExpired(l)) return null
  db.lots = db.lots.filter(x => x.id !== lotId)
  it.stock -= l.qty
  const m: Movement = { id: uid(), item: it.id, date: today(), qty: -l.qty, kind: 'scrap', note: 'Selejtezés – lejárt tétel' + (by ? ` (${by})` : ''), lot: l.lot, expiry: l.expiry }
  db.movements.push(m)
  return m
}

/** visszavét (utólagos módosításkor csökkent a felhasznált mennyiség): a legkorábban lejáró tételhez kerül vissza */
export function returnStock(db: DB, it: Item, qty: number, lots?: LotUse[]) {
  it.stock += qty
  let left = qty
  for (const u of (lots || []).slice().reverse()) {
    if (left <= 0) break
    const q = Math.min(u.qty, left)
    const l = db.lots.find(x => x.item === it.id && x.lot === u.lot && x.expiry === u.expiry)
    if (l) l.qty += q
    else db.lots.push({ id: uid(), item: it.id, lot: u.lot, expiry: u.expiry, qty: q, received: today(), unitPrice: it.price })
    left -= q
  }
}

/** a LOT nélküli maradék (a régi, tétel nélkül bevételezett készlet) */
export const untrackedQty = (db: Pick<DB, 'lots'>, it: Item) => Math.max(0, it.stock - lotsOf(db, it.id).reduce((s, l) => s + l.qty, 0))

/* ---------- lejárat ---------- */
export interface ExpiryRow { lot: Lot; item: Item; days: number; level: 'red' | 'yellow' | 'green'; /** v2.24 4. pont: a lejáratig várhatóan el nem fogyó mennyiség */ left: number }
/** v2.24 4. pont 1.: a sárga és a piros jelzés napjai; hosszú beszerzési időnél a piros legalább a beszerzési idő + 14 nap */
export const EXP_WARN = 60, EXP_RED = 30
const daysOr = (v: number | null | undefined, d: number) => (v === null || v === undefined || !(Number(v) >= 0) ? d : Number(v))
export function expiryLimits(it: Pick<Item, 'expWarn' | 'expRed' | 'lead'>): { warn: number; red: number } {
  const own = daysOr(it.expRed, EXP_RED), byLead = (it.lead || 0) + 14
  const red = byLead > EXP_RED ? Math.max(own, byLead) : own
  return { red, warn: Math.max(red, daysOr(it.expWarn, EXP_WARN)) }
}
/** tételenként a lejáratig várhatóan megmaradó mennyiség (a korábban lejáró fogy előbb; a lefoglalt kezelések és a heti fogyás közül a nagyobb) */
export function lotLeftovers(db: DB, it: Item): Map<string, number> {
  const t0 = today(), out = new Map<string, number>(), perDay = weeklyUse(db, it) / 7
  const plan = futureAppts(db).map(a => ({ date: a.date, q: pkgFor(db, a.typeIds, a.planned?.teeth.length || 1, surfacesFor(a.planned?.teeth || [], a.planned?.surfaces))[it.id] || 0 })).filter(x => x.q)
  let used = 0
  lotsOf(db, it.id).forEach(l => {
    if (!l.expiry || isExpired(l, t0)) { out.set(l.id, l.expiry ? l.qty : 0); return }
    const need = Math.max(plan.filter(x => x.date <= l.expiry).reduce((s, x) => s + x.q, 0), perDay * (dayDiff(t0, l.expiry) + 1))
    const take = Math.min(l.qty, Math.max(0, need - used))
    used += take; out.set(l.id, Math.max(0, Math.round(l.qty - take)))
  })
  return out
}
export function expiryRows(db: DB, within = 90): ExpiryRow[] {
  const t0 = today(), left = new Map<string, Map<string, number>>()
  return db.lots.filter(l => l.qty > 0 && l.expiry).flatMap(l => {
    const item = db.items.find(i => i.id === l.item); if (!item) return []
    const days = dayDiff(t0, l.expiry), lim = expiryLimits(item)
    if (days > Math.max(within, lim.warn)) return []
    if (!left.has(item.id)) left.set(item.id, lotLeftovers(db, item))
    const rest = left.get(item.id)!.get(l.id) || 0
    return [{ lot: l, item, days, left: rest, // v2.25 3. pont: a piros és a sárga jelzés is csak akkor, ha a tétel a lejáratig várhatóan nem fogy el; a lejárt tétel mindig piros
      level: (days < 0 || (rest > 0 && days <= lim.red) ? 'red' : days <= lim.warn && rest > 0 ? 'yellow' : 'green') as ExpiryRow['level'] }]
  }).sort((a, b) => a.days - b.days)
}
/** v2.24 4. pont 2.: „Artikain, LOT AR24-0915: 25 nap múlva lejár, kb. 12 ampulla megmarad” */
export const expiryText = (r: ExpiryRow) => `${r.item.name.split(/\s*[,(]/)[0]}, LOT ${r.lot.lot}: ` + (r.days < 0 ? `lejárt, ${r.lot.qty} ${r.item.unit} selejtezendő` : `${r.days ? `${r.days} nap múlva` : 'ma'} lejár${r.left > 0 ? `, kb. ${r.left} ${r.item.unit} megmarad` : ', addig várhatóan elfogy'}`)
/** v2.24 4. pont 5.: a várható anyagok, amelyekből használható (érvényes vagy LOT nélküli) nincs elég, csak lejárt */
export interface LotAsk { item: string; name: string; lots: LotUse[]; missing: number; unit: string }
export function expiredOnly(db: Pick<DB, 'lots' | 'items'>, mats: { item: string; qty: number }[], day = today()): LotAsk[] {
  return mats.flatMap(m => {
    const it = db.items.find(i => i.id === m.item); if (!it || it.incomplete || !(m.qty > 0)) return []
    const p = planLots(db, m.item, m.qty, day)
    return p.expired.length ? [{ item: it.id, name: it.name, lots: p.expired, missing: p.missing, unit: it.unit }] : []
  })
}

/* ---------- rendelési javaslat ---------- */
export interface Suggestion { item: Item; qty: number; reason: string; orderBy: string | null; level: 'red' | 'yellow' | 'green'; onOrder: number }
/**
 * Javasolt rendelés: ami a beszerzési időn belül elfogyhat, 10% alá esett vagy negatív.
 * Mennyiség = célkészlet − (készlet − a beszállításig várható fogyás) − már megrendelt mennyiség.
 */
export function orderSuggestions(db: DB): Suggestion[] {
  const t0 = today()
  const onOrder = (id: string) => db.orders.filter(o => o.status === 'ordered' || o.status === 'partial').reduce((s, o) => s + o.lines.filter(l => l.item === id).reduce((a, l) => a + Math.max(0, l.qty - (l.received || 0)), 0), 0)
  const out: Suggestion[] = []
  db.items.forEach(it => {
    if (it.incomplete) return
    const f = forecastItem(db, it)
    const oi = orderInfo(db, it)
    // a leadott megrendelés után az anyag kikerül a javaslatból – kivéve, ha a mennyiség nem elég vagy késik a szállítás (11. pont)
    if (oi.state === 'ordered') return
    const need = f.level !== 'green' || f.low || f.neg || oi.state === 'short' || oi.state === 'late'
    if (!need) return
    const until = addDays(t0, it.lead)
    let leadUse = 0
    futureAppts(db).filter(a => a.date <= until).forEach(a => {
      leadUse += pkgFor(db, a.typeIds, a.planned?.teeth.length || 1, surfacesFor(a.planned?.teeth || [], a.planned?.surfaces))[it.id] || 0
    })
    const ord = onOrder(it.id), bad = expiredQty(db, it.id), stock = usableStock(db, it) // v2.24 4. pont 4.: a lejárt készlet nem használható
    let qty = Math.max(0, Math.ceil(it.target - (stock - leadUse) - ord))
    if (!qty && (oi.state === 'short' || oi.state === 'late')) qty = Math.max(1, Math.ceil(reserveQty(db, it) - (stock + ord - leadUse)))
    if (!qty) return
    const reason = oi.state === 'short' ? 'Megrendelve, de a mennyiség nem fedezi a várható fogyást – újabb megrendelés szükséges lehet'
      : oi.state === 'late' ? `Késik a szállítás (várható beérkezés: ${oi.expected})`
      : f.neg ? 'a készlet mínuszban van' : bad > 0 && (f.low || f.runOut === t0) ? `a készletből ${bad} ${it.unit} lejárt` : f.low ? 'a készlet a célkészlet 10%-a alatt van' : `várhatóan elfogy: ${f.runOut}`
    out.push({ item: it, qty, reason, orderBy: f.orderBy, level: f.neg || f.low || oi.state !== 'none' ? 'red' : f.level, onOrder: ord })
  })
  return out.sort((a, b) => (a.item.supplier || '').localeCompare(b.item.supplier || '', 'hu') || (a.orderBy || '9999').localeCompare(b.orderBy || '9999'))
}

/* ---------- LOT-keresés: kiknél használták fel (visszahívás) ---------- */
export interface LotHit { recordId: string; patientId: string; date: string; item: Item; lot: string; expiry: string; qty: number; teeth: number[] }
export function lotSearch(db: DB, q: string): LotHit[] {
  const s = q.trim().toLowerCase()
  if (s.length < 2) return []
  const out: LotHit[] = []
  db.records.forEach(r => r.materials.forEach(m => (m.lots || []).forEach(u => {
    if (!u.lot.toLowerCase().includes(s)) return
    const item = db.items.find(i => i.id === m.item); if (!item) return
    out.push({ recordId: r.id, patientId: r.patientId, date: r.date, item, lot: u.lot, expiry: u.expiry, qty: u.qty, teeth: r.teeth })
  })))
  return out.sort((a, b) => b.date.localeCompare(a.date))
}

/** a páciensbe került implantátumok és nyomon követett anyagok */
export function tracedFor(db: DB, pid: string, implantOnly = false) {
  const out: { date: string; item: Item; lot: string; expiry: string; qty: number; teeth: number[]; recordId: string }[] = []
  db.records.filter(r => r.patientId === pid).forEach(r => r.materials.forEach(m => {
    const item = db.items.find(i => i.id === m.item)
    if (!item || (implantOnly && !item.implant) || !m.lots?.length) return
    m.lots.forEach(u => out.push({ date: r.date, item, lot: u.lot, expiry: u.expiry, qty: u.qty, teeth: r.teeth, recordId: r.id }))
  }))
  return out.sort((a, b) => b.date.localeCompare(a.date))
}

/** a kezelés anyagköltsége átlagáron */
export const materialCost = (db: DB, mats: { item: string; qty: number }[]) =>
  mats.reduce((s, m) => s + m.qty * (db.items.find(i => i.id === m.item)?.price || 0), 0)

/** a bevételezett mennyiség a megrendeléshez rendelhető: teljes beérkezésnél a megrendelés automatikusan lezárul, részlegesnél nyitva marad */
export function applyReceiptToOrder(db: DB, orderId: string, itemId: string, qty: number, date = today()) {
  const o = db.orders.find(x => x.id === orderId); if (!o) return null
  const line = o.lines.find(l => l.item === itemId); if (!line) return null
  line.received = (line.received || 0) + qty
  if (o.lines.every(l => (l.received || 0) >= l.qty)) { o.status = 'received'; o.receivedDate = date } else o.status = 'partial'
  return o
}

/** megrendelés állapotok: címke és jelvény-osztály */
export const ORDER_ST: Record<string, [string, string]> = {
  ordered: ['megrendelve – beérkezésre vár', 'b-blue'], partial: ['részben beérkezett', 'b-yellow'], received: ['beérkezett, lezárva', 'b-green'],
  closed: ['kézzel lezárva', 'b-gray'], cancelled: ['visszavonva', 'b-gray'],
}
