// B-155: a tétel törlése nem hoz létre fantomtételt (a kijelölt fogak × műveletek kitöltése), lezárt kezelés szerkesztésekor
// és folyamatban lévő kezelésben sem; a törölt tétel újraértelmezés (hozzáfűzött diktálás) után sem jön vissza. Kitalált adatok.
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { closingPick } from '../app/utils/v212'
import { assembleItems } from '../app/utils/v27d'
async function load() {
  vi.resetModules()
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore(); await data.load()
  const db = data.db
  db.patients.push({ ...db.patients[2]!, id: 'p225', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
  const t = useTreatmentStore()
  const dictate = (text: string) => { t.startNew('p225'); t.setText(text, 0); t.applyParse() }
  const append = (more: string) => { t.setText(`${t.s!.text} ${more}`, 0); t.applyParse() }
  const view = () => t.items.map(i => `${i.tooth}:${i.typeId}:${i.surfaces.join('')}:${i.state}:${i.fee}`)
  const list = () => t.doneItems.map(i => `${i.tooth}:${i.typeId}`).sort()
  const save = () => { const r = t.approve('done', closingPick(t.closing()!.rows, {})) as { recordId: string }; return db.records.find(x => x.id === r.recordId)! }
  const key = (tooth: number, typeId: string) => t.items.find(i => i.tooth === tooth && i.typeId === typeId)!.key
  return { db, t, dictate, append, view, list, save, key }
}
afterEach(() => { vi.unstubAllGlobals() })
const TXT = 'A 37-es okkluzális kompozit tömés. A 46-os gyökérkezelés.'

describe('B-155', () => {
  it('lezárt kezelés szerkesztése: a 46 gyökérkezelés törlése után csak a 37 O tömés marad, díja és felszíne változatlan', async () => {
    const { db, t, dictate, append, view, list, save, key } = await load()
    dictate(TXT)
    expect(list()).toEqual(['37:tomes', '46:gyoker'])
    const r = save()
    const before = r.items!.map(i => `${i.tooth}:${i.typeId}:${i.fee}`)
    const fee37 = r.items!.find(i => i.tooth === 37)!.fee
    t.editRecord(r.id)
    expect(list()).toEqual(['37:tomes', '46:gyoker'])
    const v37 = view().find(v => v.startsWith('37:'))!
    expect(t.removeItem(key(46, 'gyoker'))).toBe(true)
    expect(list()).toEqual(['37:tomes'])
    expect(view()).toEqual([v37])
    expect(t.itemTotal).toBe(fee37)
    // a diktálás újraértelmezése (hozzáfűzött mondat) sem hozza vissza a törölt tételt, és nem csúsztatja el a többit
    append('A 24-es okkluzális kompozit tömés.')
    expect(list()).toEqual(['24:tomes', '37:tomes'])
    expect(view()).toContain(v37)
    // mentés: a tételek, a díj és a Jelentés a helyes tételekből
    t.approve('done', closingPick(t.closing()!.rows, {}))
    const n = db.records.find(x => x.id === r.id)!
    expect(n.items!.map(i => `${i.tooth}:${i.typeId}`).sort()).toEqual(['24:tomes', '37:tomes'])
    expect(n.items!.find(i => i.tooth === 37)!.fee).toBe(fee37)
    expect(before).toContain(`37:tomes:${fee37}`)
    expect(n.report!.rows.map(x => x.tooth).sort()).toEqual([24, 37])
    expect(n.report!.rows.map(x => x.itemId).sort()).toEqual(n.items!.map(i => i.id).sort())
  })
  it('lezárt kezelés szerkesztése: a 37 tömés törlése sem hoz létre fantomtételt', async () => {
    const { t, dictate, list, save, key } = await load()
    dictate(TXT)
    const r = save()
    t.editRecord(r.id)
    t.removeItem(key(37, 'tomes'))
    expect(list()).toEqual(['46:gyoker'])
    t.undoRemove()
    expect(list()).toEqual(['37:tomes', '46:gyoker'])
  })
  it('folyamatban lévő kezelés: törlés, majd hozzáfűzött diktálás – a törölt tétel nem jön vissza, a többi nem csúszik el', async () => {
    const { t, dictate, append, view, list, save, key } = await load()
    dictate(TXT)
    const v37 = view().find(v => v.startsWith('37:'))!
    t.removeItem(key(46, 'gyoker'))
    expect(list()).toEqual(['37:tomes'])
    expect(view()).toEqual([v37])
    append('A 24-es okkluzális kompozit tömés.')
    expect(list()).toEqual(['24:tomes', '37:tomes'])
    expect(view()).toContain(v37)
    const r = save()
    expect(r.items!.map(i => `${i.tooth}:${i.typeId}`).sort()).toEqual(['24:tomes', '37:tomes'])
    expect(r.report!.rows.map(x => x.tooth).sort()).toEqual([24, 37])
  })
  it('kézi kijelölés (fog + művelet, hozzárendelés nélkül) továbbra is tételt ad; törlés után új művelet a fogra kerül', () => {
    const base = { planItems: [], dictDone: [], assign: {}, itemState: {}, notDone: {}, hasPlan: false, isBound: () => true, surfaces: {}, fee: () => 1 }
    const keys = (o: Partial<Parameters<typeof assembleItems>[0]>) => assembleItems({ ...base, teeth: [36], types: ['tomes'], rmPairs: [], ...o }).map(i => i.key)
    expect(keys({})).toEqual(['36:tomes'])
    expect(keys({ rmPairs: ['36:tomes'] })).toEqual([])
    expect(keys({ rmPairs: ['36:tomes'], types: ['tomes', 'gyoker'] })).toEqual(['36:gyoker'])
    expect(keys({ rmPairs: ['36:tomes'], teeth: [36, 37] })).toEqual(['37:tomes'])
  })
})
