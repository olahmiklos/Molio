// B-054 – gyorsút, regressziós teszt: az átírt / törölt diktálásból eltűnt fogak és tételek nem maradnak bent.
import { beforeAll, describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'

type Loaded = Awaited<ReturnType<typeof load>>
type Store = Loaded['t']

async function load() {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore()
  await data.load()
  ;['pA', 'pB', 'pC', 'pD', 'pE'].forEach(id => data.db.patients.push({ id, name: 'Teszt ' + id, birth: '1980-01-01', taj: '', phone: '', email: '', address: '', healthWarning: '', internalNote: '', needsBuffer: false, dentition: 'permanent' as const, dentitionHistory: [], statuses: [], created: '2026-01-01', remind: 'none' as never, doctorId: data.db.doctors[0]!.id }))
  return { t: useTreatmentStore(), data }
}
const OLD = 'Fog negyvenhat, kompozit tömés. Fog negyvenhét, kompozit tömés.'
const NEW = 'Fog harminchat, kompozit tömés. Fog harminchét, kompozit tömés.'
const sorted = (a: number[]) => [...a].sort((p, q) => p - q)
const tomes = (t: Store) => t.items.filter(i => i.typeId === 'tomes' && i.state === 'done').map(i => i.tooth)

describe('B-054: a diktálásból jött fogak és tételek a szöveg aktuális állapotát követik', () => {
  let L: Loaded, t: Store
  beforeAll(async () => { L = await load(); t = L.t })

  it('szövegcsere után csak az új szöveg fogai, tételei és anyagai', () => {
    t.startNew('pA'); t.setText(OLD, 0); t.applyParse()
    expect(sorted(t.s!.teeth)).toEqual([46, 47])
    t.setText(NEW, 0); t.applyParse()
    expect(sorted(t.s!.teeth)).toEqual([36, 37])
    expect(sorted(tomes(t) as number[])).toEqual([36, 37])
    expect(t.rows.find(r => r.id === 'komp')?.qty).toBe(2)
    t.cancel(); L.t.dropDraft('pA', null)
  })

  it('a kézi fog-kijelölés és a kézzel hozzáadott tétel megmarad', () => {
    t.startNew('pB'); t.setText(OLD, 0); t.applyParse()
    t.toggleTooth(11)
    t.addItem(21, 'tomes')
    t.setText(NEW, 0); t.applyParse()
    expect(t.s!.teeth).toContain(11)
    expect(t.s!.teeth).toContain(21)
    expect(t.s!.teeth).not.toContain(46)
    expect(t.s!.teeth).not.toContain(47)
    expect(tomes(t)).toContain(21)
    expect(tomes(t)).not.toContain(46)
    // teljes törlés után a kézi fog és tétel megmarad, a diktált nem
    t.setText('', 0); t.applyParse()
    expect(t.s!.teeth).not.toContain(36)
    expect(t.s!.teeth).not.toContain(37)
    expect(t.s!.teeth).toContain(21)
    expect(tomes(t)).toContain(21)
    t.cancel(); L.t.dropDraft('pB', null)
  })

  it('teljes törlés után nincs diktált fog, tétel, anyag', () => {
    t.startNew('pC'); t.setText(NEW, 0); t.applyParse()
    expect(tomes(t).length).toBe(2)
    t.setText('', 0); t.applyParse()
    expect(t.s!.teeth).toEqual([])
    expect(t.items.length).toBe(0)
    expect(t.rows.some(r => r.id === 'komp' && r.checked && r.qty > 0)).toBe(false)
    t.cancel(); L.t.dropDraft('pC', null)
  })

  it('visszatöltött piszkozatnál is: a szöveg cseréje / törlése után a régi fogak kikerülnek', () => {
    t.startNew('pD'); t.setText(OLD, 0); t.applyParse(); t.saveDraft()
    t.cancel()
    t.startNew('pD')
    expect(t.restored).toBe(true)
    expect(sorted(t.s!.teeth)).toEqual([46, 47])
    t.setText(NEW, 0); t.applyParse()
    expect(sorted(t.s!.teeth)).toEqual([36, 37])
    t.setText('', 0); t.applyParse()
    expect(t.s!.teeth).toEqual([])
    expect(t.items.length).toBe(0)
    t.cancel(); L.t.dropDraft('pD', null)
  })

  it('több diktálás összefűzése és pontosítás továbbra is működik', () => {
    t.startNew('pE'); t.setText('Fog harminchat, kompozit tömés.', 0); t.applyParse()
    t.setText('Fog harminchat, kompozit tömés. Fog negyvenhat, kompozit tömés.', 0); t.applyParse()
    expect(sorted(t.s!.teeth)).toEqual([36, 46])
    t.setText('Fog harminchat, kompozit tömés. Fog negyvenhat, kompozit tömés. Nem, a negyvenhetes.', 0); t.applyParse()
    expect(t.s!.teeth).not.toContain(46)
    t.cancel(); L.t.dropDraft('pE', null)
  })

  it('az elhalasztott diktált tétel állapota a szöveg bővítése után megmarad', () => {
    t.startNew('pE'); t.setText('Fog harminchat, kompozit tömés.', 0); t.applyParse()
    const k = t.items.find(i => i.tooth === 36)!.key
    t.setItemState(k, 'postponed')
    t.setText('Fog harminchat, kompozit tömés. Fog negyvenhat, kompozit tömés.', 0); t.applyParse()
    expect(t.items.find(i => i.tooth === 36)?.state).toBe('postponed')
    expect(t.items.find(i => i.tooth === 46)?.state).toBe('done')
    t.cancel(); L.t.dropDraft('pE', null)
  })
})
