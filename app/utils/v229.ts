// Demó v2.29 – gyűjtő v2.29 1. pont: „Mire figyelj ma” csoport a Teendők tetején.
// A meglévő jelzések számításait használja (nem számol újra): egészségügyi figyelmeztetés, beleegyező nyilatkozat,
// a v2.24 4. pont 5. alpontjának kezelés előtti anyagjelzése (expiredOnly), a Raktár lejárat- és rendelési jelzése
// (expiryRows, orderSuggestions), a Tisztázandó tételek (clarifyTasks) és a recall (recallRows).
// Semmi nem indul magától: a sorok csak mutatnak és odavisznek.
import { clarifyTasks } from './clarify'
import { today } from './dates'
import { pkgFor, pkgForItems, recordForAppt, surfacesFor } from './logic'
import { recallRows } from './office'
import { expiredOnly, expiryRows, expiryText, orderSuggestions } from './stock'
import type { Appointment, DB } from './types'

export type WatchKind = 'health' | 'consent' | 'supply' | 'stock' | 'clarify' | 'recall'
/** fontossági sorrend */
export const WATCH_ORDER: WatchKind[] = ['health', 'consent', 'supply', 'stock', 'clarify', 'recall']
export const WATCH_ICON: Record<WatchKind, string> = { health: '⚠', consent: '✍', supply: '📦', stock: '📦', clarify: '❓', recall: '🔁' }
export const WATCH_MAX = 5
/** a következő ennyi napban esedékes, még nem értesített kontroll */
export const WATCH_RECALL_DAYS = 7

/**
 * 6. alpont: szerepkör-hozzárendelés adatként – a demóban nincs szűrés (mindenki mindent lát),
 * a végleges változat ez alapján szűr. A kulcsok a „Mire figyelj ma” sortípusai és a Teendők típusai (TASK_KINDS).
 * A beleegyező nyilatkozatot a pont nem sorolja be; ideiglenesen az orvoshoz és az asszisztenshez rendelve.
 */
export type WatchRole = 'orvos' | 'asszisztens' | 'pult'
export const WATCH_ROLES: Record<WatchRole, string[]> = {
  orvos: ['health', 'clarify', 'approve', 'report', 'consent'],
  asszisztens: ['supply', 'stock', 'material', 'health', 'consent'],
  pult: ['schedule', 'cancel', 'reply', 'phone', 'recall', 'conflict'],
}

export interface WatchRow {
  /** a „Láttam” kulcsa: a sor tartalmával együtt – ha a tartalom változik, a sor aznap is újra megjelenik */
  key: string
  kind: WatchKind
  icon: string
  text: string
  /** hová visz a kattintás */
  to: string
  /** az egészségügyi figyelmeztetés nem rejthető el */
  hideable: boolean
}

/** „Kiss Anna” → „Kiss A.” */
export const shortName = (name: string) => { const p = name.replace(/^dr\.?\s+/i, '').trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[1]![0]}.` : p[0] || '' }

const todays = (db: DB, day: string) => db.appointments.filter(a => a.date === day && a.status !== 'noshow').sort((a, b) => a.start.localeCompare(b.start))
/** a beleegyező nyilatkozatot igénylő kezeléstípus (a típushoz saját, nem általános nyilatkozat tartozik – mint a Kezelés képernyő jelzése) */
const needsConsent = (db: DB, a: Appointment) => a.typeIds.some(id => { const c = db.types.find(t => t.id === id)?.consent; return !!c && c !== 'altalanos' })
function hasConsent(db: DB, a: Appointment, day: string) {
  const rec = recordForAppt(db, a.id)
  return db.consents.some(c => c.patientId === a.patientId && ((!!rec && c.recordId === rec.id) || c.signedAt.slice(0, 10) === day))
}
/** az időpont várható anyagai – ugyanúgy, mint a Raktár előrejelzése és a kezelés indítása */
const apptMats = (db: DB, a: Appointment) => Object.entries(a.items?.length ? pkgForItems(db, a.items) : pkgFor(db, a.typeIds, a.planned?.teeth.length || 1, surfacesFor(a.planned?.teeth || [], a.planned?.surfaces))).map(([item, qty]) => ({ item, qty }))
const matName = (n: string) => n.split(/\s*[,(]/)[0]!

/** a csoport összes sora fontossági sorrendben (rejtés és korlát nélkül) */
export function watchAll(db: DB, day = today()): WatchRow[] {
  const out: WatchRow[] = []
  const name = (pid: string) => shortName(db.patients.find(p => p.id === pid)?.name || '?')
  const appts = todays(db, day)
  // 1. aznapi páciens egészségügyi figyelmeztetéssel (az adminisztrátori megjegyzés nem); páciensenként egyszer
  const seenP = new Set<string>()
  appts.forEach(a => {
    const p = db.patients.find(x => x.id === a.patientId), w = p?.healthWarning?.trim()
    if (!p || !w || seenP.has(p.id)) return
    seenP.add(p.id)
    out.push({ key: `health:${a.id}`, kind: 'health', icon: WATCH_ICON.health, text: `${a.start} ${name(p.id)} – ${w}`, to: `/paciensek/${p.id}`, hideable: false })
  })
  const open = appts.filter(a => !recordForAppt(db, a.id))
  // 2. hiányzó aláírt beleegyező nyilatkozat az aznapi kezeléshez
  appts.filter(a => needsConsent(db, a) && !hasConsent(db, a, day)).forEach(a => out.push({ key: `consent:${a.id}`, kind: 'consent', icon: WATCH_ICON.consent, text: `${a.start} ${name(a.patientId)} – nincs aláírt nyilatkozat`, to: `/paciensek/${a.patientId}`, hideable: true }))
  // 3. aznapi kezelés, amelynek várható anyagából csak lejárt tétel van (v2.24 4. pont 5.) – már reggel
  open.forEach(a => {
    const ask = expiredOnly(db, apptMats(db, a), day)
    if (ask.length) out.push({ key: `supply:${a.id}:${ask.map(x => x.item).join(',')}`, kind: 'supply', icon: WATCH_ICON.supply, text: `${a.start} ${name(a.patientId)} – ${ask.map(x => matName(x.name)).join(', ')}: nincs elég érvényes tétel`, to: '/raktar', hideable: true })
  })
  // 4. lejáró és megrendelendő raktári tétel (a Raktár jelzése összesítve; a Raktár menü jelzései megmaradnak)
  const exp = expiryRows(db, 90).filter(r => r.level !== 'green')
  const ord = orderSuggestions(db)
  if (exp.length || ord.length) {
    const t = exp.length && ord.length ? `${exp.length} lejáró, ${ord.length} megrendelendő tétel`
      : exp.length === 1 ? expiryText(exp[0]!).replace(/, LOT [^:]+:/, ':') : exp.length ? `${exp.length} lejáró raktári tétel`
      : ord.length === 1 ? `${matName(ord[0]!.item.name)}: rendelni kell` : `${ord.length} megrendelendő anyag`
    out.push({ key: `stock:${t}`, kind: 'stock', icon: WATCH_ICON.stock, text: t, to: '/raktar', hideable: true })
  }
  // 5. nyitott „Tisztázandó” tétel
  const cl = clarifyTasks(db).length
  if (cl) out.push({ key: `clarify:${cl}`, kind: 'clarify', icon: WATCH_ICON.clarify, text: `${cl} tisztázandó tétel`, to: '/emlekeztetok?kind=clarify', hideable: true })
  // 6. a következő 7 napban esedékes kontroll, amelyről még nem ment értesítés
  const rc = recallRows(db).filter(r => !r.booked && !r.snoozed && !r.invitedAt && r.days >= 0 && r.days <= WATCH_RECALL_DAYS).length
  if (rc) out.push({ key: `recall:${rc}`, kind: 'recall', icon: WATCH_ICON.recall, text: `${rc} esedékes kontroll a héten`, to: '/emlekeztetok?tab=recall', hideable: true })
  return out.sort((a, b) => WATCH_ORDER.indexOf(a.kind) - WATCH_ORDER.indexOf(b.kind))
}

/* ---------- „Láttam”: aznapra elrejtve, a dátummal tárolva ---------- */
export const WATCH_SEEN_KEY = 'molio.watchSeen'
type Store = Pick<Storage, 'getItem' | 'setItem'>
/** kulcs → a nap, amelyen „Láttam” jelölést kapott */
export function readSeen(st: Store | null | undefined): Record<string, string> {
  try { const v = JSON.parse(st?.getItem(WATCH_SEEN_KEY) || '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} }
}
/** „Láttam”: csak aznapra; az egészségügyi sor nem rejthető (false) */
export function markSeen(st: Store | null | undefined, row: Pick<WatchRow, 'key' | 'hideable'>, day = today()): boolean {
  if (!row.hideable || !st) return false
  // a régebbi napok jelölései törlődnek
  const cur = Object.fromEntries(Object.entries(readSeen(st)).filter(([, d]) => d === day))
  cur[row.key] = day
  st.setItem(WATCH_SEEN_KEY, JSON.stringify(cur))
  return true
}

/** a megjelenő sorok: az aznapra elrejtettek nélkül, legfeljebb 5; üres lista = a csoport nem jelenik meg */
export function watchRows(db: DB, seen: Record<string, string> = {}, day = today()): WatchRow[] {
  return watchAll(db, day).filter(r => !r.hideable || seen[r.key] !== day).slice(0, WATCH_MAX)
}
