// Demó v2.14 (1/2) – gyűjtő v2.14 1., 2., 5. pont (B-069, B-070, B-073) és a verziójelzés
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve (a tesztek Node-ban futnak)
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { toSecondPerson } from '../app/utils/v214'
import { layCheck } from '../app/utils/v210'
import { SUM_SYSTEM } from '../worker/index'

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')

async function load() {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const { useUiStore } = await import('../app/stores/ui')
  const data = useDataStore()
  await data.load()
  return { t: useTreatmentStore(), ui: useUiStore(), pid: data.db.patients[0]!.id }
}

describe('1. pont (B-069): a törlés utáni „Visszavonás” visszaállítja a tételt', () => {
  let L: Awaited<ReturnType<typeof load>>
  beforeAll(async () => { L = await load() })
  it('a toast gombja a törlés visszavonását hívja: tétel, anyagok és figyelmeztetés visszajön (a delItem útvonalán)', () => {
    const { t, ui, pid } = L
    t.startNew(pid)
    t.addItem(36, 'tomes')
    expect(t.missingSurface).toContain(36)
    const key = t.items.find(i => i.tooth === 36 && i.typeId === 'tomes')!.key
    const matsBefore = t.rows.map(r => r.id).sort()
    // ugyanaz, mint a kezeles.vue delItem(): törlés + toast „Visszavonás” művelettel
    expect(t.removeItem(key)).toBe(true)
    ui.toast('Törölve', { label: 'Visszavonás', fn: () => { t.undoRemove() } })
    expect(t.items.some(i => i.key === key)).toBe(false)
    expect(t.missingSurface).not.toContain(36)
    expect(ui.toastAction?.label).toBe('Visszavonás')
    ui.runToastAction() // a „Visszavonás” gomb kattintása
    expect(ui.toastMsg).toBe(''); expect(ui.toastAction).toBeNull()
    expect(t.items.some(i => i.key === key && i.tooth === 36)).toBe(true)
    expect(t.rows.map(r => r.id).sort()).toEqual(matsBefore)
    expect(t.missingSurface).toContain(36)
    t.cancel(); t.dropDraft(pid, null)
  })
  it('a toast gombja üres állapotban sem hibázik', () => {
    expect(() => L.ui.runToastAction()).not.toThrow()
  })
  it('a sablonban nincs helyi változós („const …;”) kezelő – a Vue `_ctx.` előtagot írna elé, és a gomb hibával elszállna', () => {
    for (const f of ['../app/layouts/default.vue', '../app/pages/kezeles.vue']) expect(src(f), f).not.toMatch(/@[a-z.]+="(const|let) /)
    expect(src('../app/layouts/default.vue')).toContain('@click="ui.runToastAction()"')
  })
  it('mindkét törlési hely (Kezelési tételek, Fog-panel) ugyanazt a delItem-et használja', () => {
    const k = src('../app/pages/kezeles.vue')
    expect(k.match(/data-test="(fog-torol|tetel-torol|terv-torol)"[^>]*@click="delItem\(i\.key\)"/g)?.length).toBe(3)
  })
})

describe('2. pont (B-070): Névjegy – nincs elírás az újdonság-sorokban, van v2.14 sor', () => {
  const n = src('../app/pages/nevjegy.vue')
  const lines = n.split('\n').filter(l => l.includes('<li>'))
  it('nincs dupla vessző, szóköz előtti vessző / pont, dupla szóköz vagy dupla pont', () => {
    lines.forEach(l => { expect(l).not.toMatch(/,,|\s,|\s\.(?!\.)|\.\.|;;|\S {2,}\S/) })
  })
  it('a v2.9 sor egy vesszővel', () => {
    expect(n).toContain('a böngésző felismerője veszi át, és a program közli a hiba okát.')
  })
  it('„Új a v2.14 módosítási gyűjtőben: …” sor, a v2.13 sora után', () => {
    expect(n).toMatch(/<b>Új a v2\.14 módosítási gyűjtőben:<\/b>/)
    expect(n.indexOf('Új a v2.14')).toBeGreaterThan(n.indexOf('Új a v2.13'))
    expect(lines.find(l => l.includes('Új a v2.14'))).toMatch(/nem diagnosztizál/)
  })
})

describe('5. pont (B-073): a páciensnek küldött változat a pácienst szólítja meg', () => {
  it('„A beteg két óráig ne egyen.” → közvetlen megszólítás', () => {
    expect(toSecondPerson('A beteg két óráig ne egyen.')).toBe('Kérjük, két óráig ne egyen.')
    expect(toSecondPerson('A páciens két órán át ne egyen.')).toBe('Kérjük, két órán át ne egyen.')
  })
  it('„Kérjük, hogy a beteg … ne fogyasszon ételt.” → a „beteg” kimarad', () => {
    expect(toSecondPerson('Kérjük, hogy a beteg két órán keresztül ne fogyasszon ételt.')).toBe('Kérjük, hogy két órán keresztül ne fogyasszon ételt.')
  })
  it('ragos alakok és mondat közepi alany; a „betegség” nem sérül; idempotens', () => {
    expect(toSecondPerson('Jelezze az orvosnak, ha a betegnek fájdalma van.')).toBe('Jelezze az orvosnak, ha Önnek fájdalma van.')
    expect(toSecondPerson('Ha fáj, a beteg szedjen fájdalomcsillapítót.')).toBe('Ha fáj, szedjen fájdalomcsillapítót.')
    expect(toSecondPerson('A betegség tünetei enyhülnek.')).toBe('A betegség tünetei enyhülnek.')
    const once = toSecondPerson('A beteg két óráig ne egyen.')
    expect(toSecondPerson(once)).toBe(once)
  })
  it('a laikus szöveg útvonala (layCheck) – az AI laikus mondata és a szakszó-cserés forrásmondat is', () => {
    expect(layCheck('Kérjük, hogy a beteg két órán keresztül ne fogyasszon ételt.').text).not.toMatch(/\bbeteg\b/i)
    expect(layCheck('A beteg két óráig ne egyen.').text).toBe('Kérjük, két óráig ne egyen.')
  })
  it('a Worker-utasítás a közvetlen megszólítást kéri', () => {
    expect(SUM_SYSTEM).toMatch(/pácienst közvetlenül, udvariasan szólítsd meg/)
    expect(SUM_SYSTEM).toMatch(/Kérjük, két órán át ne egyen/)
    expect(SUM_SYSTEM).toMatch(/„beteg” vagy „páciens” szót harmadik személyben ne használd/)
  })
  it('a kiküldött e-mail (patientInfoDraft) tanácsa és megjegyzése is megszólít', async () => {
    const { patientInfoDraft } = await import('../app/utils/office')
    const { useDataStore } = await import('../app/stores/data')
    const db = useDataStore().db
    const rec = { patientId: db.patients[0]!.id, doctorId: db.doctors[0]!.id, date: '2026-12-13', typeIds: ['tomes'], teeth: [36] }
    const txt = patientInfoDraft(db, rec, { advice: ['A beteg két óráig ne egyen.'], notes: ['A beteg jól tűrte.'] })
    expect(txt).toContain('• Kérjük, két óráig ne egyen.')
    expect(txt).not.toMatch(/\bA beteg\b|\ba beteg\b/)
  })
})

describe('verziójelzés (v2.14)', () => {
  it('Demó v2.19b – a v2.19 módosítási gyűjtő alapján készült; egy verzióforrás (meta.ts)', async () => {
    const m = await import('../app/utils/meta')
    expect(m.RELEASE_SHORT).toBe('v2.19b')
    expect(m.VERSION_LINE).toBe('Demó v2.19b – a v2.19 módosítási gyűjtő alapján készült')
    expect(m.APP_VERSION).toBe('2.19.0')
  })
})
