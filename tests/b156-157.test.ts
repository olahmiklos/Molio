// B-156: lezárt kezelés szerkesztése után a tényrész azonnal, az AI-összefoglaló újragenerálással frissül (az elavult szöveg nem látszik), a jóváhagyási naplóba kerül.
// B-157: a szerkesztés mentésekor a fogstátusz-javaslat csak a mentett tételekből készül (a törölt gyökérkezelés nem kerül bele, más fogra sem). Kitalált adatok.
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { closingPick } from '../app/utils/v212'
import { regenRecordPro } from '../app/utils/v226'
import { recordContentSig, statusOfferOf, summaryAfterEdit } from '../app/utils/v227'
async function load() {
  vi.resetModules()
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore(); await data.load()
  const db = data.db
  db.patients.push({ ...db.patients[2]!, id: 'p227', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
  const t = useTreatmentStore()
  t.startNew('p227'); t.setText('A 37-es okkluzális kompozit tömés. A 46-os gyökérkezelés.', 0); t.applyParse()
  const r0 = t.approve('done', closingPick(t.closing()!.rows, {})) as { recordId: string }
  const rec = db.records.find(x => x.id === r0.recordId)!
  // a mentett AI-összefoglaló (a demóban AI nélkül nem készül – itt kézzel, mintha a Worker írta volna)
  const old = 'A 37-es fogon okkluzális kompozit tömést készítettem. Emellett a 46-os fogon gyökérkezelést végeztem.'
  rec.summary!.pro = { text: old, ai: old, edited: false }
  rec.summary!.approval = { by: 'dr. Próba', at: '2026-12-23T14:44:00Z', items: [] }
  const key = (tooth: number, typeId: string) => t.items.find(i => i.tooth === tooth && i.typeId === typeId)!.key
  /** a B-156 / B-157 lépései: szerkesztés, a 46 gyökérkezelés törlése, hozzáfűzött diktálás a 24-esről, Mentés */
  const editSave = () => {
    t.editRecord(rec.id)
    t.removeItem(key(46, 'gyoker'))
    t.setText(`${t.s!.text} A 24-es okkluzális kompozit tömés.`, 0); t.applyParse()
    return t.approve('done', closingPick(t.closing()!.rows, {})) as { statusOffer: Record<string, string[]>; proRegen: boolean; recordId: string }
  }
  return { db, t, rec, old, editSave }
}
afterEach(() => { vi.unstubAllGlobals() })

describe('B-156 – szerkesztés után az összefoglaló frissül', () => {
  it('a tényrész azonnal a mentett tételekből: a 24 benne, a 46 gyökérkezelés nincs; az AI-szöveg elavult (rejtve, újragenerálásra vár), a napló kap egy sort', async () => {
    const { rec, editSave } = await load()
    expect(rec.summary!.text).toMatch(/Gyökérkezelés/)
    const res = editSave()
    expect(rec.items!.filter(i => i.state === 'done').map(i => `${i.tooth}:${i.typeId}`).sort()).toEqual(['24:tomes', '37:tomes'])
    expect(rec.summary!.text).not.toMatch(/Gyökérkezelés/)
    expect(rec.summary!.text).toMatch(/24/)
    expect(rec.summary!.text).toMatch(/37/)
    expect(res.proRegen).toBe(true)
    expect(rec.summary!.proRegen).toBe('run')
    expect(rec.summary!.approval!.later).toHaveLength(1)
    expect(rec.summary!.approval!.later![0]!.final).toBe(rec.summary!.text)
  })
  it('az újragenerálás után az új AI-szöveg a kartonon, a jóváhagyási naplóban újabb sor; hiba / AI nélkül a régi szöveg rejtve marad', async () => {
    const { db, rec, old, editSave } = await load()
    editSave()
    const neu = 'A 24-es és a 37-es fogon okkluzális kompozit tömést készítettem.'
    const fetcher = (async () => ({ ok: true, json: async () => ({ ok: true, text: neu }) })) as unknown as typeof fetch
    expect(await regenRecordPro(db, rec.id, { ai: true, device: 'teszt', by: 'dr. Próba', input: s => s, fetcher })).toBe('done')
    expect(rec.summary!.pro!.text).toBe(neu)
    expect(rec.summary!.proRegen).toBeUndefined()
    expect(rec.summary!.approval!.later!.map(l => l.prev)).toContain(old)
    const b = await load()
    b.editSave()
    expect(await regenRecordPro(b.db, b.rec.id, { ai: false, device: 'teszt', by: 'x', input: s => s })).toBe('err')
    expect(b.rec.summary!.proRegen).toBe('err')
  })
  it('változatlan tételeknél (csak megnyitás és mentés) az összefoglaló érintetlen; az orvos által átírt szöveg nem generálódik újra', () => {
    const r = { items: [{ id: 'a', tooth: 37, typeId: 'tomes', surfaces: ['O'], state: 'done' }], materials: [{ item: 'amp', qty: 1 }], summary: { text: 'régi', aiLines: 0, layDev: false, pro: { text: 'P', ai: 'P', edited: false } } } as never
    expect(summaryAfterEdit(r, { changed: false, text: 'új', by: 'x', at: 'y', proKept: false })).toBe(false)
    expect((r as { summary: { text: string } }).summary.text).toBe('régi')
    expect(summaryAfterEdit(r, { changed: true, text: 'új', by: 'x', at: 'y', proKept: true })).toBe(false)
    expect((r as { summary: { text: string; proRegen?: string } }).summary).toMatchObject({ text: 'új' })
    expect((r as { summary: { proRegen?: string } }).summary.proRegen).toBeUndefined()
    expect(recordContentSig({ items: [{ id: 'a', tooth: 37, typeId: 'tomes', surfaces: ['O'], state: 'done' }], materials: [] } as never)).not.toBe(recordContentSig({ items: [], materials: [] } as never))
  })
})

describe('B-157 – a fogstátusz-javaslat a mentett tételekből', () => {
  it('a 46 gyökérkezelés törlése és a 24 tömés hozzáfűzése után: 24 és 37 → tömött, gyökérkezelt sehol', async () => {
    const { editSave } = await load()
    const res = editSave()
    expect(res.statusOffer).toEqual({ 24: ['tomott'], 37: ['tomott'] })
  })
  it('fogonként a saját tétel állapota (nincs fog × művelet keresztszorzat), a hídtag kimarad', () => {
    const types = [{ id: 'tomes', statusAfter: 'tomott' }, { id: 'gyoker', statusAfter: 'gyokerkezelt' }, { id: 'hid', statusAfter: 'korona' }]
    expect(statusOfferOf([{ tooth: 24, typeId: 'tomes', state: 'done' }, { tooth: 46, typeId: 'gyoker', state: 'done' }, { tooth: 36, typeId: 'tomes', state: 'postponed' }], types)).toEqual({ 24: ['tomott'], 46: ['gyokerkezelt'] })
    expect(statusOfferOf([{ tooth: 34, typeId: 'hid', state: 'done' }, { tooth: 35, typeId: 'hid', state: 'done' }, { tooth: 36, typeId: 'hid', state: 'done' }], types, new Set([35]))).toEqual({ 34: ['korona'], 36: ['korona'] })
  })
})
