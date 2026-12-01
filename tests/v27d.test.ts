// v2.7d: gyűjtő v2.7 6. pont – kezelés indításakor előtöltés, tervezett állapotban (felülírja a v2.4 8. pont 5. alpontját)
import { describe, expect, it } from 'vitest'
import { seed } from '../app/utils/seed'
import { ensureV24, mergePlan } from '../app/utils/v24'
import { itemFee } from '../app/utils/logic'
import { analyzeItems } from '../app/utils/parser'
import { consumeStock } from '../app/utils/stock'
import type { Appointment, DB, PlannedItem, SurfaceMap } from '../app/utils/types'
import { acceptPkgUpdate, applyChoice, assembleItems, countPkgMods, deductible, ensureV27d, pkgModCandidates, planMaterials, prefillPlan, saveQuestion, taskMarks, unconfirmed, type AssembleIn, type SItem } from '../app/utils/v27d'

const fresh = (): DB => { const db = ensureV24(seed()); db.appointments = []; return db }
const appt = (o: Partial<Appointment>): Appointment => ({ id: 'a1', patientId: 'p', doctorId: 'csempesz', date: '2026-12-01', start: '10:00', dur: 60, buffer: 0, typeIds: [], status: 'booked', ...o } as Appointment)

/** a kezelési képernyő állapota (a store ugyanígy hívja): előtöltés → tételek */
function session(db: DB, plan: PlannedItem[], o: Partial<AssembleIn> = {}) {
  const pf = prefillPlan(plan, null)
  const surfaces: SurfaceMap = {}
  pf.teeth.forEach(n => { surfaces[n] = [...(pf.planned?.surfaces[n] || [])] })
  const x: AssembleIn = { planItems: plan, dictDone: [], assign: {}, teeth: [...pf.teeth], types: [], rmPairs: [], itemState: {}, notDone: {}, hasPlan: true, isBound: id => !!db.types.find(t => t.id === id)?.toothBound, surfaces, fee: (t, sf) => itemFee(db, t, sf), ...o }
  return { x, pf, items: () => assembleItems(x) }
}
/** a diktálás: a parser elvégzett tételei, a fogak és műveletek a store szerint bekerülnek */
function dictate(db: DB, x: AssembleIn, text: string) {
  const ip = analyzeItems(text, db)
  x.dictDone = ip.done
  ip.done.forEach(d => { if (d.tooth && !x.teeth.includes(d.tooth)) x.teeth.push(d.tooth); if (!x.types.includes(d.typeId)) x.types.push(d.typeId) })
}
const rowsOf = (db: DB, items: SItem[], qty: Record<string, number> = {}) => {
  const pm = planMaterials(db, items)
  return Object.entries(pm.all).map(([id, pk]) => ({ id, pk, qty: qty[id] ?? pk, checked: true, planned: pm.plannedOnly.includes(id) && qty[id] === undefined }))
}

describe('v2.7 6. pont 1–2.: előtöltés tervezett állapotban', () => {
  it('időpontból: minden tervezett tétel bekerül (művelet, fog, felszín, ár), a fogak bejelölve, „tervezett” állapotban', () => {
    const db = fresh()
    const a = appt({ typeIds: ['huzas', 'tomes'], items: [{ tooth: 46, typeId: 'huzas', surfaces: [] }, { tooth: 36, typeId: 'tomes', surfaces: ['M', 'O'] }] })
    const { pf, items } = session(db, a.items!)
    expect(pf.teeth).toEqual([36, 46])
    expect(pf.planned?.surfaces[36]).toEqual(['M', 'O'])
    const it = items()
    expect(it.map(i => [i.tooth, i.typeId, i.origin, i.state])).toEqual([[36, 'tomes', 'planned', 'planned'], [46, 'huzas', 'planned', 'planned']])
    expect(it[0]!.surfaces).toEqual(['M', 'O'])
    expect(it[0]!.fee).toBe(itemFee(db, 'tomes', ['M', 'O']))
    expect(it.filter(i => i.state === 'done')).toHaveLength(0)
  })
  it('összevont időpontból mindkét kezelés tételei előtöltődnek', () => {
    const db = fresh()
    const a = appt({ typeIds: ['tomes'], items: [{ tooth: 36, typeId: 'tomes', surfaces: ['M'] }] })
    const m = mergePlan(db, a, { items: [{ tooth: 46, typeId: 'gyoker', surfaces: [] }], typeIds: ['gyoker'], buffer: 30 }, 'csempesz')
    const { pf, items } = session(db, m.items)
    expect(pf.teeth).toEqual([36, 46])
    expect(items().map(i => `${i.tooth}:${i.typeId}:${i.state}`)).toEqual(['36:tomes:planned', '46:gyoker:planned'])
  })
  it('8.: nincs terv (nem időpontból / üres időpont) → nincs előtöltés, a Mai feladat üres (a „nincs terv” szöveg marad)', () => {
    const db = fresh()
    const pf = prefillPlan([], null)
    expect(pf).toEqual({ teeth: [], planned: null })
    const { x, items } = session(db, [], { hasPlan: false })
    expect(items()).toEqual([])
    expect(taskMarks(db, x.planItems, items(), x.notDone)).toEqual([])
  })
})

describe('v2.7 6. pont 4.: diktálás és előtöltés együtt', () => {
  it('a diktált tervezett tétel megerősít (elvégzett), nem keletkezik új sor', () => {
    const db = fresh()
    const { x, items } = session(db, [{ tooth: 46, typeId: 'huzas', surfaces: [] }])
    dictate(db, x, '46-os fog húzása')
    const it = items()
    expect(it).toHaveLength(1)
    expect(it[0]).toMatchObject({ tooth: 46, typeId: 'huzas', origin: 'planned', state: 'done' })
  })
  it('ugyanarra a fogra más művelet → új (hozzáadott) tétel, a tervezett megerősítésre vár', () => {
    const db = fresh()
    const { x, items } = session(db, [{ tooth: 46, typeId: 'huzas', surfaces: [] }])
    dictate(db, x, '46-os fog tömése mezialisan')
    const it = items()
    expect(it.map(i => `${i.tooth}:${i.typeId}:${i.origin}:${i.state}`).sort()).toEqual(['46:huzas:planned:planned', '46:tomes:added:done'])
  })
  it('terven kívüli diktált tétel → „kezelés közben hozzáadott” (borostyán)', () => {
    const db = fresh()
    const { x, items } = session(db, [{ tooth: 36, typeId: 'tomes', surfaces: ['O'] }])
    dictate(db, x, '37-es fog húzása')
    const added = items().find(i => i.tooth === 37)!
    expect(added).toMatchObject({ typeId: 'huzas', origin: 'added', state: 'done' })
    expect(items().find(i => i.tooth === 36)!.state).toBe('planned')
  })
  it('5.: kézi „Elvégezve” és „Nem történt meg”; a fog módosítható', () => {
    const db = fresh()
    const { x, items } = session(db, [{ tooth: 36, typeId: 'tomes', surfaces: ['O'] }, { tooth: null, typeId: 'kontroll', surfaces: [] }])
    x.itemState['36:tomes'] = 'done'; x.notDone['0:kontroll'] = 'jövő héten'
    expect(items().map(i => i.state).sort()).toEqual(['done', 'notdone'])
    expect(unconfirmed(items())).toHaveLength(0)
  })
})

describe('v2.7 6. pont 3.: várható anyagok és készlet', () => {
  it('a tervezett tétel csomag-anyagai tervezettként jelennek meg, a készlet csak mentéskor és csak az elvégzett tételekre csökken', () => {
    const db = fresh()
    const { x, items } = session(db, [{ tooth: 46, typeId: 'huzas', surfaces: [] }, { tooth: 36, typeId: 'tomes', surfaces: ['O'] }])
    const huzas = db.types.find(t => t.id === 'huzas')!, tomes = db.types.find(t => t.id === 'tomes')!
    const stock0 = Object.fromEntries(db.items.map(i => [i.id, i.stock]))
    // előtöltéskor: minden anyag tervezett, levonandó nincs, a készlet nem változik
    let rows = rowsOf(db, items())
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every(r => r.planned)).toBe(true)
    expect(deductible(rows)).toEqual([])
    expect(Object.fromEntries(db.items.map(i => [i.id, i.stock]))).toEqual(stock0)
    // a húzás megerősítve, a tömés „Nem történt meg” → csak a húzás csomagja vonódik le (mentéskor)
    x.itemState['46:huzas'] = 'done'; x.notDone['36:tomes'] = ''
    rows = rowsOf(db, items())
    const ded = deductible(rows)
    const onlyTomes = tomes.mats.map(m => m.item).filter(id => !huzas.mats.some(m => m.item === id))
    expect(ded.map(d => d.item).sort()).toEqual(huzas.mats.map(m => m.item).sort())
    onlyTomes.forEach(id => expect(ded.some(d => d.item === id)).toBe(false))
    ded.forEach(d => consumeStock(db, db.items.find(i => i.id === d.item)!, d.qty))
    huzas.mats.forEach(m => expect(db.items.find(i => i.id === m.item)!.stock).toBe(stock0[m.item]! - m.qty))
    onlyTomes.forEach(id => expect(db.items.find(i => i.id === id)!.stock).toBe(stock0[id]))
  })
})

describe('v2.7 6. pont 6.: mentéskori összesítő kérdés', () => {
  it('„2 tervezett tétel nincs megerősítve” – Mind elvégezve / Egyenként / Nem történtek meg, az „Egyenként” az alapértelmezett', () => {
    const q = saveQuestion(2)!
    expect(q.text).toBe('2 tervezett tétel nincs megerősítve')
    expect(q.buttons.map(b => b.label)).toEqual(['Mind elvégezve', 'Egyenként', 'Nem történtek meg'])
    expect(q.def).toBe('one')
    expect(q.text).not.toMatch(/⚠/)
    expect(saveQuestion(0)).toBeNull()
  })
  it('a választás alkalmazása: Mind elvégezve → elvégzett; Nem történtek meg → nem történt meg; Egyenként → nem változik', () => {
    const db = fresh()
    const plan = [{ tooth: 46, typeId: 'huzas', surfaces: [] }, { tooth: 36, typeId: 'tomes', surfaces: ['O'] }] as PlannedItem[]
    const a = session(db, plan)
    expect(applyChoice(a.items(), 'one', a.x)).toBe(0); expect(unconfirmed(a.items())).toHaveLength(2)
    expect(applyChoice(a.items(), 'done', a.x)).toBe(2); expect(a.items().every(i => i.state === 'done')).toBe(true)
    const b = session(db, plan)
    applyChoice(b.items(), 'notdone', b.x)
    expect(b.items().every(i => i.state === 'notdone')).toBe(true)
    expect(Object.keys(b.x.notDone).sort()).toEqual(['36:tomes', '46:huzas'])
  })
})

describe('v2.7 6. pont 7.: a „Mai feladat” sáv a tételek állapotából', () => {
  it('✓ elvégezve / még nincs rögzítve / nem történt meg – egyezik a tétellistával', () => {
    const db = fresh()
    const plan = [{ tooth: 46, typeId: 'huzas', surfaces: [] }, { tooth: 36, typeId: 'tomes', surfaces: ['O'] }, { tooth: null, typeId: 'kontroll', surfaces: [] }] as PlannedItem[]
    const { x, items } = session(db, plan)
    dictate(db, x, '46-os fog húzása')
    x.notDone['0:kontroll'] = 'következő alkalommal'
    const m = taskMarks(db, plan, items(), x.notDone)
    expect(m.map(v => v.state)).toEqual(['done', 'missing', 'notdone'])
    const st = Object.fromEntries(items().map(i => [i.key, i.state]))
    expect(st).toEqual({ '46:huzas': 'done', '36:tomes': 'planned', '0:kontroll': 'notdone' })
    // a tervezett tétel „Elvégezve” → a sáv is ✓
    x.itemState['36:tomes'] = 'done'
    expect(taskMarks(db, plan, items(), x.notDone).map(v => v.state)).toEqual(['done', 'done', 'notdone'])
  })
})

describe('v2.7 6. pont 9.: a csomag alapértékének frissítési javaslata', () => {
  it('3 azonos módosítás után javaslat, egy koppintással elfogadható', () => {
    const db = fresh()
    const huzas = db.types.find(t => t.id === 'huzas')!
    const line = huzas.mats.find(m => m.per === 'visit')!
    const visit = () => {
      const { x, items } = session(db, [{ tooth: 46, typeId: 'huzas', surfaces: [] }])
      x.itemState['46:huzas'] = 'done'
      const rows = rowsOf(db, items(), { [line.item]: line.qty + 2 })
      return countPkgMods(db, pkgModCandidates(db, items(), rows))
    }
    expect(visit()).toEqual([])
    expect(visit()).toEqual([])
    const notes = visit()
    expect(notes).toHaveLength(1)
    expect(notes[0]!.text).toMatch(/3× ugyanígy módosítottad/)
    expect(notes[0]!.data).toMatchObject({ typeId: 'huzas', item: line.item, qty: line.qty + 2 })
    const before = line.qty
    expect(acceptPkgUpdate(db, notes[0]!.data)).toBe(true)
    expect(line.qty).toBe(before + 2)
    expect(Object.keys(huzas.matMods || {}).filter(k => k.startsWith(line.item + ':'))).toEqual([])
  })
  it('változatlan mennyiség vagy még tervezett tétel nem számít módosításnak', () => {
    const db = fresh()
    const { x, items } = session(db, [{ tooth: 46, typeId: 'huzas', surfaces: [] }])
    expect(pkgModCandidates(db, items(), rowsOf(db, items()))).toEqual([])
    x.itemState['46:huzas'] = 'done'
    expect(pkgModCandidates(db, items(), rowsOf(db, items()))).toEqual([])
  })
})

describe('v2.7d adatmegőrzés', () => {
  it('a régi, állapot nélküli mentett tételek elvégzettnek számítanak', () => {
    const db = fresh()
    const r = db.records.find(v => v.items?.length)
    if (r) { delete (r.items![0] as { state?: string }).state; ensureV27d(db); expect(r.items![0]!.state).toBe('done') }
    expect(() => ensureV27d(db)).not.toThrow()
  })
})
