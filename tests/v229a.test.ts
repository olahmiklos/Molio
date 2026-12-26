// Demó v2.29 – gyűjtő v2.29 1. pont: „Mire figyelj ma” a Teendőkben. Minden beteg- és kezelési adat kitalált.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { addDays, today } from '../app/utils/dates'
import { seed } from '../app/utils/seed'
import type { Appointment, DB, TreatmentRecord } from '../app/utils/types'
import { markSeen, readSeen, shortName, WATCH_MAX, WATCH_ORDER, WATCH_ROLES, WATCH_SEEN_KEY, watchAll, watchRows } from '../app/utils/v229'

const d = today()
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
function memStore() { const data: Record<string, string> = {}; return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v } } }

/** üres rendelő: nincs időpont, kezelés, készlet, tisztázandó, recall */
function empty(): DB {
  const db = seed()
  Object.assign(db, { appointments: [], records: [], items: [], lots: [], orders: [], movements: [], consents: [], recallInvites: [], recallSnoozes: [], suggestions: [] })
  return db
}
function addPatient(db: DB, id: string, name: string, healthWarning = '') {
  db.patients.push({ ...db.patients[0]!, id, name, healthWarning, internalNote: 'adminisztrátori megjegyzés' })
}
function addAppt(db: DB, id: string, pid: string, start: string, typeIds: string[], date = d) {
  const a = { id, patientId: pid, doctorId: db.doctors[0]!.id, roomId: 'r1', date, start, dur: 30, buffer: 0, typeIds, note: '', remind: 'none', created: addDays(d, -3) } as unknown as Appointment
  db.appointments.push(a); return a
}
function addRecord(db: DB, id: string, pid: string, date: string, typeIds: string[], extra: Partial<TreatmentRecord> = {}) {
  const r = { id, patientId: pid, appointmentId: null, doctorId: db.doctors[0]!.id, date, time: '09:00', typeIds, teeth: [], surfaces: {}, text: '', materials: [], ...extra } as unknown as TreatmentRecord
  db.records.push(r); return r
}
/** a teljes készlet: mind a hat sortípus fennáll */
function full(): DB {
  const db = empty()
  addPatient(db, 'p1', 'Kiss Anna', 'penicillin-érzékenység')
  addPatient(db, 'p2', 'Nagy Béla')
  addPatient(db, 'p3', 'Tóth Csilla')
  // lejárt artikain-tétel: a mai kezeléshez nincs érvényes, és a Raktár is jelzi
  db.items.push({ id: 'art', name: 'Artikain (Ubistesin)', unit: 'ampulla', stock: 10, target: 10, lead: 5, price: 300, lotTracked: true, supplier: '', group: '', siteId: 's1' } as unknown as DB['items'][number])
  db.lots.push({ id: 'l1', item: 'art', lot: 'AR-1', expiry: addDays(d, -2), qty: 10, received: addDays(d, -200), unitPrice: 300 })
  db.types.push({ ...db.types.find(t => t.id === 'huzas')!, id: 'huzas229', mats: [{ item: 'art', qty: 1, per: 'visit' }] })
  addAppt(db, 'a1', 'p1', '10:00', ['kontroll'])
  addAppt(db, 'a2', 'p2', '08:30', ['huzas229'])
  // tisztázandó tétel
  addRecord(db, 'r1', 'p3', addDays(d, -1), [], { clarify: [{ id: 'c1', kind: 'fog', title: 'Gyökérkezelés', heard: 'jobb gyökérkezelés', typeIds: ['gyoker'], tooth: null, at: new Date().toISOString() }] } as Partial<TreatmentRecord>)
  // recall: 3 nap múlva esedékes, nincs kiküldve (a kontroll 6 havonta)
  const months = db.types.find(t => t.id === 'kontroll')!.recallMonths!
  const last = new Date(); last.setMonth(last.getMonth() - months); last.setDate(last.getDate() + 3)
  addRecord(db, 'r2', 'p3', `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`, ['kontroll'])
  return db
}

describe('v2.29 1. pont: „Mire figyelj ma”', () => {
  it('nem jelenik meg, ha nincs mit mutatni', () => {
    expect(watchAll(empty())).toEqual([])
    expect(watchRows(empty())).toEqual([])
    // az oldal csak nem üres listánál rajzolja ki, és nincs „Nincs teendő” szöveg
    const page = src('../app/pages/emlekeztetok.vue')
    expect(page).toMatch(/v-if="watchList\.length" class="card watch" data-test="mire-figyelj"/)
    expect(page.slice(page.indexOf('data-test="mire-figyelj"'), page.indexOf('<InfoTip>Egységes')).includes('Nincs')).toBe(false)
  })
  it('megjelenik: mind a hat jelzés, fontossági sorrendben', () => {
    const all = watchAll(full())
    expect(all.map(r => r.kind)).toEqual(['health', 'consent', 'supply', 'stock', 'clarify', 'recall'])
    expect(WATCH_ORDER).toEqual(['health', 'consent', 'supply', 'stock', 'clarify', 'recall'])
    const t = all.map(r => r.text)
    expect(t[0]).toBe('10:00 Kiss A. – penicillin-érzékenység')
    expect(t[1]).toBe('08:30 Nagy B. – nincs aláírt nyilatkozat')
    expect(t[2]).toBe('08:30 Nagy B. – Artikain: nincs elég érvényes tétel')
    expect(t[3]).toBe('1 lejáró, 1 megrendelendő tétel')
    expect(t[4]).toBe('1 tisztázandó tétel')
    expect(t[5]).toBe('1 esedékes kontroll a héten')
    // az adminisztrátori megjegyzés nem kerül a csoportba
    expect(JSON.stringify(all)).not.toContain('adminisztrátori')
    // soronként egy kattintás a megfelelő képernyőre
    expect(all.map(r => r.to)).toEqual(['/paciensek/p1', '/paciensek/p2', '/raktar', '/raktar', '/emlekeztetok?kind=clarify', '/emlekeztetok?tab=recall'])
  })
  it('legfeljebb 5 sor; a fontosabb marad', () => {
    const rows = watchRows(full())
    expect(rows).toHaveLength(WATCH_MAX)
    expect(WATCH_MAX).toBe(5)
    expect(rows.map(r => r.kind)).not.toContain('recall')
    const db = empty()
    for (let i = 0; i < 7; i++) { addPatient(db, 'q' + i, `Beteg${i} Teszt`, 'allergia'); addAppt(db, 'b' + i, 'q' + i, `1${i}:00`, ['kontroll']) }
    expect(watchAll(db)).toHaveLength(7)
    expect(watchRows(db)).toHaveLength(5)
  })
  it('az aláírt nyilatkozat után a nyilatkozat-sor eltűnik; általános nyilatkozatú típusnál nincs sor', () => {
    const db = full()
    db.consents.push({ id: 'k1', patientId: 'p2', recordId: null, sessKey: 'x', typeIds: ['huzas229'], teeth: [], title: 'Foghúzás', text: '', doctorId: db.doctors[0]!.id, signedAt: new Date().toISOString(), attachmentId: '' })
    expect(watchAll(db).map(r => r.kind)).not.toContain('consent')
    expect(watchAll(db).find(r => r.text.startsWith('10:00'))!.kind).toBe('health')
  })
  it('„Láttam”: aznapra rejt, a dátummal tárolja, másnap újra megjelenik', () => {
    const db = full(), st = memStore()
    const clar = watchAll(db).find(r => r.kind === 'clarify')!
    expect(markSeen(st, clar, d)).toBe(true)
    expect(JSON.parse(st.data[WATCH_SEEN_KEY]!)[clar.key]).toBe(d)
    expect(watchRows(db, readSeen(st), d).map(r => r.kind)).not.toContain('clarify')
    // a rejtés helyére a következő sor lép
    expect(watchRows(db, readSeen(st), d).map(r => r.kind)).toContain('recall')
    // másnap, ha még fennáll, újra látszik
    const next = addDays(d, 1)
    expect(watchRows(db, readSeen(st), next).map(r => r.kind)).toContain('clarify')
    // másnapi jelölésnél a tegnapiak törlődnek
    markSeen(st, watchAll(db).find(r => r.kind === 'recall')!, next)
    expect(Object.values(readSeen(st))).toEqual([next])
  })
  it('az egészségügyi sor nem rejthető', () => {
    const db = full(), st = memStore()
    const h = watchAll(db).find(r => r.kind === 'health')!
    expect(h.hideable).toBe(false)
    expect(markSeen(st, h, d)).toBe(false)
    expect(st.data[WATCH_SEEN_KEY]).toBeUndefined()
    // még kézzel beírt jelöléssel sem tűnik el
    expect(watchRows(db, { [h.key]: d }, d)[0]!.kind).toBe('health')
    const page = src('../app/pages/emlekeztetok.vue')
    expect(page).toMatch(/<button v-if="r\.hideable"[^\n]*data-test="figyelj-lattam"/)
  })
  it('semmi nem indul magától: nem változtat az adatokon; a szerepkör adatként rögzítve, szűrés nincs', () => {
    const db = full(), before = JSON.stringify(db)
    watchRows(db); watchAll(db)
    expect(JSON.stringify(db)).toBe(before)
    expect(WATCH_ROLES.orvos).toEqual(expect.arrayContaining(['health', 'clarify', 'approve', 'report']))
    expect(WATCH_ROLES.asszisztens).toEqual(expect.arrayContaining(['supply', 'stock', 'material', 'health']))
    expect(WATCH_ROLES.pult).toEqual(expect.arrayContaining(['schedule', 'cancel', 'reply', 'phone', 'recall', 'conflict']))
    expect(src('../app/utils/v229.ts')).not.toMatch(/WATCH_ROLES\[/)
    expect(shortName('Dr. Kovács Péter')).toBe('Kovács P.')
  })
  it('a Névjegy v2.29-sora említi', () => {
    const rows = src('../app/pages/nevjegy.vue').split('\n').filter(l => l.includes('<li><b>Új a '))
    expect(rows.at(-1)).toContain('Mire figyelj ma')
  })
})
