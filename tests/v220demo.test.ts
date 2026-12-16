// Demó v2.20 – gyűjtő v2.20 1. pont: „Üres indulás” és „Feltöltés véletlenszerű kezelésekkel”; 4. pont 5–8. és B-101, B-102, B-104 a kezelés tárolójában.
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { addDays, toMin, today } from '../app/utils/dates'
import { emptyDemo, fillRandom, RANDOM_DAYS } from '../app/utils/demoData'
import { isWorking } from '../app/utils/schedule'
import { buildTasks } from '../app/utils/v22'
import { conflictGroups } from '../app/utils/conflicts'
import { closingPick } from '../app/utils/v212'
import { validTooth } from '../app/utils/teeth'
import { ensureV24 } from '../app/utils/v24'
import { ensureV212b } from '../app/utils/v212b'
import { ensureV213 } from '../app/utils/v213b'
import { seed } from '../app/utils/seed'
import type { DB } from '../app/utils/types'

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8') as string
const full = () => ensureV213(ensureV212b(ensureV24(seed())))
/** egyszerű, ismételhető véletlen */
const rng = (s: number) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 }
async function load() {
  vi.resetModules()
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore(); await data.load()
  return { data, t: useTreatmentStore(), useDataStore }
}

describe('1. pont A): Üres indulás', () => {
  it('minden időpont, kezelés és hozzájuk kötődő adat törlődik; a páciensek, a beosztás, a figyelmeztetések és a beállítások maradnak; a raktár a mintakészleten', () => {
    const db = full(), fresh = seed()
    const own = { ...db.patients[0]!, id: 'sajat', name: 'Próba Páciens' }; db.patients.push(own)
    const warn = db.patients.map(p => p.healthWarning), sch = JSON.stringify({ ...db.schedule, overrideLog: [] }), n = db.patients.length
    db.settings.clinic = 'Saját név'; db.items.find(i => i.id === 'amp')!.stock = 3; db.items.find(i => i.id === 'amp')!.kw.push('sajat*')
    db.items.push({ ...db.items[0]!, id: 'own1', name: 'Saját anyag', stock: 5 }); db.movements.push({ id: 'm1', item: 'own1', date: today(), qty: -2, kind: 'use', recordId: 'r1' } as never)
    db.drafts.push({ id: 'd1' } as never); db.attachments.push({ id: 'a1' } as never)
    emptyDemo(db, fresh)
    for (const k of ['appointments', 'records', 'deleted', 'drafts', 'suggestions', 'recallSnoozes', 'recallInvites', 'informs', 'consents', 'invoices', 'events', 'attachments', 'phoneTasks', 'perio'] as const) expect(db[k], k).toEqual([])
    expect(buildTasks(db)).toEqual([])
    expect(db.patients).toHaveLength(n); expect(db.patients.some(p => p.id === 'sajat')).toBe(true); expect(db.patients.map(p => p.healthWarning)).toEqual(warn); expect(db.patients.every(p => !p.statuses.length)).toBe(true)
    expect(JSON.stringify(db.schedule)).toBe(sch); expect(db.settings.clinic).toBe('Saját név')
    fresh.items.forEach(f => expect(db.items.find(i => i.id === f.id)!.stock, f.id).toBe(f.stock))
    expect(db.items.find(i => i.id === 'amp')!.kw).toContain('sajat*'); expect(db.items.find(i => i.id === 'own1')!.stock).toBe(7)
    // a mozgásnapló és a gyártási tételek a készletre jönnek ki; törölt kezelésre nem hivatkozik semmi
    fresh.items.forEach(f => expect(db.movements.filter(m => m.item === f.id).reduce((s, m) => s + m.qty, 0), f.id).toBe(f.stock))
    expect(db.movements.some(m => m.recordId || m.patientId)).toBe(false)
  })
  it('az üres állapot újratöltés után is megmarad; a tanult javítások tárolóját nem érinti', async () => {
    const a = await load()
    const n = a.data.db.patients.length
    expect(a.data.db.appointments.length).toBeGreaterThan(0)
    await a.data.demo('empty')
    expect(a.data.db.appointments).toEqual([])
    for (let k = 0; k < 2; k++) {
      await a.data.load()
      expect(a.data.db.appointments).toEqual([]); expect(a.data.db.records).toEqual([]); expect(a.data.db.suggestions).toEqual([]); expect(a.data.db.perio).toEqual([]); expect(a.data.db.patients).toHaveLength(n); expect(a.data.db.demoState?.kind).toBe('empty')
    }
    expect(src('../app/stores/data.ts')).toContain('if (keep?.length) { loaded.patients = keep; emptyDemo(loaded, seed()) }')
    expect(src('../app/utils/demoData.ts')).not.toMatch(/localStorage|useDictStore/)
  })
})

describe('1. pont B): Feltöltés véletlenszerű kezelésekkel', () => {
  const check = (db: DB) => {
    const t0 = today()
    db.patients.forEach(p => { const n = db.appointments.filter(a => a.patientId === p.id).length; expect(n, p.name).toBeGreaterThanOrEqual(2); expect(n, p.name).toBeLessThanOrEqual(4) })
    db.doctors.filter(d => d.active !== false).forEach(d => expect(db.appointments.some(a => a.doctorId === d.id), d.name).toBe(true))
    db.appointments.forEach(a => {
      expect(a.date > t0).toBe(true); expect(isWorking(db, a.doctorId, a.date, a.start, a.dur + a.buffer)).toBe(true); expect(db.patients.some(p => p.id === a.patientId)).toBe(true)
      a.items!.forEach(i => { const t = db.types.find(x => x.id === i.typeId)!; expect(t).toBeTruthy(); expect(a.dur).toBeGreaterThanOrEqual(t.dur); expect(!!i.tooth).toBe(!!t.toothBound); if (i.tooth) { expect(validTooth(i.tooth)).toBe(true); expect(i.tooth >= 51).toBe(db.patients.find(p => p.id === a.patientId)!.dentition === 'primary') } if (t.needsSurface) expect(i.surfaces.length).toBeGreaterThan(0) })
    })
    const L = db.appointments
    L.forEach((a, i) => L.slice(i + 1).forEach(b => { if (a.date !== b.date || (a.doctorId !== b.doctorId && a.patientId !== b.patientId && a.roomId !== b.roomId)) return; const free = toMin(a.start) + a.dur + a.buffer <= toMin(b.start) || toMin(b.start) + b.dur + b.buffer <= toMin(a.start); expect(free, `${a.date} ${a.start} / ${b.start}`).toBe(true) }))
    expect(conflictGroups(db, { isDone: () => false })).toEqual([])
    expect(db.records).toEqual([])
  }
  it('páciensenként 2–4 jövőbeli időpont 4 héten belül, beosztás szerint, ütközés nélkül, minden orvosnak; ismételve sem halmozódik (20 futás)', () => {
    const db = full()
    for (let k = 1; k <= 20; k++) {
      const r = fillRandom(db, seed(), rng(k * 7919))
      expect(r.count).toBe(db.appointments.length); expect(r.later).toBe(0); expect(r.skipped).toBe(0)
      expect(db.appointments.every(a => a.date <= addDays(today(), RANDOM_DAYS))).toBe(true)
      check(db)
    }
  })
  it('7.: ha nem fér el 4 hétben, későbbi szabad napra kerül, ütközés nélkül', () => {
    const db = full()
    db.doctors.forEach(d => { db.schedule!.doctor[d.id] = { 1: [], 2: [['10:00', '12:00']], 3: [], 4: [], 5: [], 6: [], 7: [] } })
    const r = fillRandom(db, seed(), rng(5))
    expect(r.later).toBeGreaterThan(0); expect(r.skipped).toBe(0); check(db)
  })
  it('a nem rendelő orvoshoz nem kerül időpont; a saját beosztás érvényes', () => {
    const db = full(), [x, y] = db.doctors
    db.schedule!.doctor[x!.id] = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] }
    fillRandom(db, seed(), rng(9))
    expect(db.appointments.every(a => a.doctorId === y!.id)).toBe(true)
  })
  it('C): csak a teszt ágon, a „Main-nézet előnézetében” sem; megerősítés, visszajelzés, ⓘ', () => {
    const b = src('../app/pages/beallitasok.vue'), v = src('../app/components/dev/DemoData.vue')
    expect(b).toContain("const DemoData = __MOLIO_DEV__ ?"); expect(b).toContain('v-if="DemoData && ui.devView"')
    expect(v).toContain('ui.confirm('); expect(v).toContain('Kész: ${r.count} időpont'); expect(v).toContain('<InfoTip>'); expect(v.match(/min-height:44px/g)).toHaveLength(2)
  })
})

describe('kezelés: ismeretlen anyag, AI-eltérés, híd', () => {
  const dictate = (t: Awaited<ReturnType<typeof load>>['t'], text: string) => { t.setText(text, 0); t.applyParse() }
  it('4. pont 4–8.: jelzés → felvétel → felhasznált anyag és törzsadat; mentéskor nincs készletlevonás; legközelebb kérdés nélkül', async () => {
    const { data, t } = await load(), p = data.db.patients[1]!
    t.startNew(p.id); dictate(t, 'Foghúzás 37, a sebbe két adag PRF.')
    const f = t.pendingFlags.find(x => x.kind === 'material')!
    expect(f.title).toBe('Új anyag: „PRF”'); const n = data.db.items.length
    expect(t.rows.some(r => r.qty === 2 && r.st === 'dict')).toBe(false)
    t.resolveFlag(f, 'new:PRF membrán')
    const it = data.db.items.find(i => i.name === 'PRF membrán')!
    expect(data.db.items).toHaveLength(n + 1); expect(it.incomplete).toBe(true)
    expect(t.rows.find(r => r.id === it.id)).toMatchObject({ qty: 2, checked: true }); expect(t.pendingFlags.some(x => x.kind === 'material')).toBe(false)
    const res = t.approve(undefined, closingPick(t.closing()!.rows, {})) as { recordId: string }
    const rec = data.db.records.find(r => r.id === res.recordId)!
    expect(rec.materials.find(m => m.item === it.id)).toMatchObject({ qty: 2, noStock: true }); expect(it.stock).toBe(0); expect(data.db.movements.some(m => m.item === it.id)).toBe(false)
    t.startNew(p.id); dictate(t, 'Foghúzás 47, a sebbe PRF.')
    expect(t.pendingFlags.some(x => x.kind === 'material')).toBe(false); expect(t.rows.find(r => r.id === it.id)?.qty).toBe(1)
  })
  it('„Nem anyag”: egyikbe sem kerül, nem kérdez újra; félrehallott név: meglévő anyag, megjegyzett szinonima', async () => {
    const { data, t } = await load(), p = data.db.patients[1]!, n = data.db.items.length
    t.startNew(p.id); dictate(t, 'Foghúzás 37, a sebbe Zöldike.')
    t.resolveFlag(t.pendingFlags.find(x => x.kind === 'material')!, 'none')
    expect(data.db.items).toHaveLength(n); expect(t.pendingFlags.some(x => x.kind === 'material')).toBe(false)
    dictate(t, '45-ös okkluzális tömés, alábélelésre Ionosz jövő.')
    t.resolveFlag(t.pendingFlags.find(x => x.kind === 'material')!, 'item:ionoseal')
    expect(data.db.items).toHaveLength(n); expect(data.db.items.find(i => i.id === 'ionoseal')!.kw).toContain('ionosz* jovo*'); expect(t.rows.some(r => r.id === 'ionoseal')).toBe(true)
  })
  it('B-102: azonos fog + rokon művelet eltérése egy kérdés két választással; az AI választása cseréli a tételt', async () => {
    const { data, t } = await load(), p = data.db.patients[1]!
    t.startNew(p.id); dictate(t, '26-os foghúzás.')
    t.s!.ai = { state: 'done', model: 'x', items: [{ tooth: 26, typeId: 'ss03', status: 'done' }], materials: [], error: '' }
    const ai = t.pendingFlags.filter(f => f.kind === 'ai')
    expect(ai).toHaveLength(1); expect(ai[0]!.title).toBe('26-os fog – Foghúzás vagy Nehéz foghúzás?'); expect(ai[0]!.choices.map(c => c.label)).toEqual(['Foghúzás', 'Nehéz foghúzás'])
    t.resolveFlag(ai[0]!, 'ai')
    expect(t.doneItems.map(i => [i.tooth, i.typeId])).toEqual([[26, 'ss03']]); expect(t.pendingFlags.filter(f => f.kind === 'ai')).toEqual([])
  })
  it('B-104: a híd egy tétel, a díj minden tagra; a pótolt fog a fogtérképen hídtag (v2.22); A3-as kompozit a csomagban', async () => {
    const { data, t } = await load(), p = data.db.patients[1]!
    t.startNew(p.id); dictate(t, 'Jobb felső 3-as, 5-ös cirkonkerámia híd.')
    const price = data.db.types.find(x => x.id === 'hid_2')!.price
    expect(t.doneItems.map(i => [i.tooth, i.typeId, i.fee])).toEqual([[13, 'hid_2', 3 * price]]); expect(t.statusSketch).toEqual({ 14: ['hidtag'] })
    t.startNew(p.id); dictate(t, '46-os meziális okkluzális kompozit tömés, A3.')
    expect(t.rows.some(r => r.id === 'komp3')).toBe(true); expect(t.rows.some(r => r.id === 'komp')).toBe(false)
  })
})
